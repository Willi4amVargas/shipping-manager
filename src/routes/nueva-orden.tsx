import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Link, createFileRoute } from "@tanstack/react-router"
import { ArrowLeft, RefreshCw, ShieldAlert } from "lucide-react"
import { neon } from "../lib/neon"
import { Button, buttonVariants } from "../components/ui/button"
import { Label } from "../components/ui/label"
import {
  calculateOrderTotals,
  formatCurrency,
  isValidPrice,
  itemSubtotal,
  parseDecimal,
  roundMoney,
  toDateInputValue,
} from "../features/orders/calculations"
import { CustomerCombobox } from "../features/orders/customer-combobox"
import { CustomerFormDialog } from "./clientes/-components/CustomerFormDialog"
import { hasError, loadOrderSettings, rowsFrom } from "../features/orders/data"
import { OrderItemsForm } from "../features/orders/order-items-form"
import { GrandTotal, TotalsSummary } from "../features/orders/order-totals"
import {
  deleteShippingDetailsByIds,
  ensureShippingDetails,
  loadShippingById,
} from "../features/shipping/data"
import type { ShippingRecord } from "../features/shipping/types"
import type {
  CustomerOption,
  OrderItemDraft,
  OrderSettings,
  SavedOrder,
} from "../features/orders/types"

type NuevaOrdenSearch = {
  shippingId?: string
}

export const Route = createFileRoute("/nueva-orden")({
  validateSearch: (search: Record<string, unknown>): NuevaOrdenSearch => ({
    shippingId:
      typeof search.shippingId === "string" && search.shippingId.trim()
        ? search.shippingId
        : undefined,
  }),
  component: NuevaOrden,
})

function NuevaOrden() {
  const { shippingId } = Route.useSearch()
  const [shipping, setShipping] = useState<ShippingRecord | null>(null)
  const [settings, setSettings] = useState<OrderSettings | null>(null)
  const [settingsLoading, setSettingsLoading] = useState(true)
  const [settingsError, setSettingsError] = useState("")
  const [settingsRequest, setSettingsRequest] = useState(0)

  const [customer, setCustomer] = useState<CustomerOption | null>(null)
  const [customerPickerKey, setCustomerPickerKey] = useState(0)
  const [createCustomerOpen, setCreateCustomerOpen] = useState(false)
  const [items, setItems] = useState<OrderItemDraft[]>([])

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [savedOrder, setSavedOrder] = useState<SavedOrder | null>(null)

  useEffect(() => {
    let cancelled = false

    if (!shippingId) {
      setShipping(null)
      setSettings(null)
      setSettingsError(
        "Abre un pedido y usa Nuevo para registrar una orden dentro de él.",
      )
      setSettingsLoading(false)
      return
    }

    const load = async () => {
      try {
        const [result, shippingRow] = await Promise.all([
          loadOrderSettings(),
          loadShippingById(shippingId),
        ])
        if (cancelled) return

        if (result.ok) {
          setSettings(result.settings)
          setSettingsError("")
        } else {
          setSettings(null)
          setSettingsError(result.message)
        }

        if (shippingRow) {
          setShipping(shippingRow)
        } else {
          setShipping(null)
          setSettingsError(
            result.ok ? "El pedido seleccionado no existe." : result.message,
          )
        }
      } catch {
        if (cancelled) return
        setShipping(null)
        setSettings(null)
        setSettingsError(
          "No se pudieron cargar la configuración y el pedido. Revisa la conexión.",
        )
      } finally {
        if (!cancelled) setSettingsLoading(false)
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [settingsRequest, shippingId])

  const retrySettings = () => {
    setSettingsError("")
    setSettingsLoading(true)
    setSettingsRequest((value) => value + 1)
  }

  const totals = useMemo(
    () => calculateOrderTotals(items, 0, settings?.shippingPerProduct ?? 0),
    [items, settings],
  )

  const canSubmit =
    Boolean(settings) &&
    Boolean(shipping) &&
    Boolean(customer) &&
    items.length > 0 &&
    items.every(
      (item) =>
        Boolean(item.store) &&
        item.description.trim() &&
        isValidPrice(item.unit_price),
    ) &&
    !saving

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaveError("")
    setSavedOrder(null)

    if (!settings) {
      setSaveError("No se pudo cargar la configuración de la tienda.")
      return
    }
    if (!shipping) {
      setSaveError("Selecciona un pedido antes de crear la orden.")
      return
    }
    if (!customer) {
      setSaveError("Selecciona un cliente antes de crear la orden.")
      return
    }
    if (items.length === 0) {
      setSaveError("Agrega al menos un producto antes de crear la orden.")
      return
    }
    if (
      items.some((item) => !item.description.trim() || !isValidPrice(item.unit_price))
    ) {
      setSaveError("Cada producto necesita descripción y un precio mayor que cero.")
      return
    }
    if (items.some((item) => !item.store)) {
      setSaveError("Cada producto necesita una tienda.")
      return
    }

    setSaving(true)
    let createdOrderId: number | null = null
    let createdDetailIds: string[] = []
    let rollbackFailed = false
    let detailCleanupFailed = false

    try {
      const orderResponse = await neon
        .from("orders")
        .insert({
          customer_id: customer.customer_id,
          shipping_id: shipping.id,
          order_date: toDateInputValue(new Date()),
          status: "pending",
          products_total: totals.productsTotal,
          total_commission: totals.totalCommission,
          discount: 0,
          grand_total: totals.grandTotal,
        })
        .select("order_id")

      if (hasError(orderResponse)) throw orderResponse.error

      const orderRows = rowsFrom<{ order_id: number }>(orderResponse)
      const orderId = Number(orderRows[0]?.order_id)
      if (!Number.isInteger(orderId) || orderId <= 0) {
        throw new Error("La orden se insertó sin devolver un identificador.")
      }
      createdOrderId = orderId

      const itemResponse = await neon
        .from("order_items")
        .insert(
          items.map((item) => ({
            order_id: orderId,
            store: item.store,
            description: item.description.trim(),
            quantity: item.quantity,
            unit_price: roundMoney(parseDecimal(item.unit_price)),
            subtotal: itemSubtotal(item),
          })),
        )
        .select("item_id")

      if (hasError(itemResponse)) throw itemResponse.error
      if (rowsFrom(itemResponse).length !== items.length) {
        throw new Error("No se guardaron todos los productos de la orden.")
      }

      const detailsResult = await ensureShippingDetails(
        shipping.id,
        items.map((item) => item.store),
      )
      createdDetailIds = detailsResult.created.map((detail) => detail.id)
      if (!detailsResult.ok) {
        throw new Error("No se pudieron actualizar las tiendas del pedido.")
      }

      setSavedOrder({ orderId, grandTotal: totals.grandTotal })
      window.dispatchEvent(new Event("orders:changed"))
      window.dispatchEvent(new Event("shipping:changed"))
      setCustomer(null)
      setCustomerPickerKey((value) => value + 1)
      setItems([])
    } catch {
      if (createdOrderId !== null) {
        try {
          const rollbackResponse = await neon
            .from("orders")
            .delete()
            .eq("order_id", createdOrderId)
            .select("order_id")
          if (
            hasError(rollbackResponse) ||
            rowsFrom(rollbackResponse).length !== 1
          ) {
            rollbackFailed = true
          }
        } catch {
          rollbackFailed = true
        }
      }

      if (!rollbackFailed && createdDetailIds.length > 0) {
        detailCleanupFailed = !(await deleteShippingDetailsByIds(
          createdDetailIds,
        ))
      }

      setSaveError(
        rollbackFailed && createdOrderId !== null
          ? `No se guardaron los productos. La orden #${createdOrderId} pudo quedar incompleta; revísala antes de continuar.`
          : detailCleanupFailed
            ? "No se pudo crear la orden y quedaron tiendas nuevas vacías en el pedido. Revísalo antes de continuar."
            : "No se pudo crear la orden. Tus datos siguen aquí para intentarlo de nuevo.",
      )
    } finally {
      setSaving(false)
    }
  }

  if (settingsLoading) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <RefreshCw
          aria-hidden="true"
          className="size-6 animate-spin text-primary motion-reduce:animate-none"
        />
        <p className="text-sm text-muted-foreground">
          Cargando configuración y pedido...
        </p>
      </div>
    )
  }

  if (settingsError || !settings || !shipping) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <ShieldAlert aria-hidden="true" className="size-7 text-destructive" />
        <div>
          <h1 className="text-lg font-semibold">No se puede crear una orden</h1>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {settingsError ||
              "La configuración de tiendas y Envío no está disponible."}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Link
            to="/pedidos"
            className={buttonVariants({
              variant: "outline",
              className: "h-11 gap-2 sm:h-9",
            })}
          >
            <ArrowLeft aria-hidden="true" />
            Volver a pedidos
          </Link>
          {shippingId && (
            <Button
              variant="outline"
              className="h-11 sm:h-9"
              onClick={retrySettings}
            >
              Reintentar
            </Button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <form onSubmit={handleSubmit} noValidate className="contents">
        <header className="shrink-0 border-b border-border px-4 py-3 lg:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <Link
                to="/pedidos/$shippingId"
                params={{ shippingId: shipping.id }}
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground sm:min-h-9"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
                Volver al pedido
              </Link>
              <h1 className="mt-1 text-xl font-semibold tracking-tight">
                Nueva orden
              </h1>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Pedido: {shipping.description}
              </p>
            </div>
          </div>

          <div className="mt-3 max-w-md space-y-1.5">
            <Label htmlFor="order-customer">Cliente</Label>
            <CustomerCombobox
              key={customerPickerKey}
              selected={customer}
              onSelect={(selected) => {
                setCustomer(selected)
                setSavedOrder(null)
              }}
              onCreateCustomer={() => setCreateCustomerOpen(true)}
              disabled={saving}
            />
          </div>
        </header>

        <OrderItemsForm
          items={items}
          onChange={(nextItems) => {
            setItems(nextItems)
            setSavedOrder(null)
          }}
          stores={settings.stores}
          disabled={saving}
        />

        <footer className="shrink-0 border-t border-border bg-card px-4 py-3 lg:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
            <TotalsSummary totals={totals} discountPercent={0} />
            <div className="flex items-end justify-between gap-4 sm:shrink-0">
              <GrandTotal value={totals.grandTotal} />
              <Button
                type="submit"
                className="h-11 min-w-36 px-4"
                disabled={!canSubmit}
              >
                {saving ? "Creando..." : "Crear orden"}
              </Button>
            </div>
          </div>

          <div className="mt-2 min-h-5 text-xs">
            {savedOrder ? (
              <p role="status" className="text-primary">
                Orden #{savedOrder.orderId} creada por{" "}
                {formatCurrency(savedOrder.grandTotal)}.
              </p>
            ) : saveError ? (
              <p role="alert" className="text-destructive">
                {saveError}
              </p>
            ) : (
              <p className="text-muted-foreground" aria-live="polite">
                {items.length === 0
                  ? "Agrega al menos un producto para continuar."
                  : !customer
                    ? "Selecciona un cliente para continuar."
                    : "Los totales se guardarán junto con la orden."}
              </p>
            )}
          </div>
        </footer>
      </form>

      <CustomerFormDialog
        open={createCustomerOpen}
        onOpenChange={setCreateCustomerOpen}
        onSaved={(created) => {
          setCustomer(created)
          setSavedOrder(null)
        }}
      />
    </div>
  )
}
