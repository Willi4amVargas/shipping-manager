import { useMemo, useState, type FormEvent } from "react"
import { Link } from "@tanstack/react-router"
import { ArrowLeft } from "lucide-react"
import { Button } from "../../components/ui/button"
import { Input } from "../../components/ui/input"
import { Label } from "../../components/ui/label"
import {
  calculateOrderTotals,
  getDiscountState,
  isValidPrice,
} from "./calculations"
import { CustomerCombobox } from "./customer-combobox"
import { OrderItemsForm } from "./order-items-form"
import { GrandTotal, TotalsSummary } from "./order-totals"
import { updateOrderWithItems } from "./update-order"
import type {
  CustomerOption,
  OrderDetailData,
  OrderItemDraft,
  OrderSettings,
  OrderStatus,
} from "./types"

type OrderEditFormProps = {
  detail: OrderDetailData
  settings: OrderSettings
  onCancel: () => void
  onSaved: () => void
  onSaveFailed: (message: string) => void
}

export function OrderEditForm({
  detail,
  settings,
  onCancel,
  onSaved,
  onSaveFailed,
}: OrderEditFormProps) {
  const {
    order,
    customer: initialCustomer,
    items: storedItems,
    shipping,
  } = detail

  const [customer, setCustomer] = useState<CustomerOption | null>(
    initialCustomer,
  )
  const [orderDate, setOrderDate] = useState(
    () => order.order_date?.slice(0, 10) ?? "",
  )
  const [status] = useState<OrderStatus>(order.status ?? "pending")
  const [discountInput, setDiscountInput] = useState(
    String(Number(order.discount ?? 0)),
  )
  const [items, setItems] = useState<OrderItemDraft[]>(() =>
    storedItems.map((item) => ({
      draftId: `item-${item.item_id}`,
      item_id: item.item_id,
      store: item.store ?? settings.stores[0]?.id ?? "",
      description: item.description ?? "",
      quantity: item.quantity,
      unit_price: String(item.unit_price),
    })),
  )
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")

  const stores = useMemo(() => {
    const values = new Map(settings.stores.map((store) => [store.id, store]))
    for (const item of storedItems) {
      if (item.store && !values.has(item.store)) {
        values.set(item.store, {
          id: item.store,
          description: item.store,
        })
      }
    }
    return [...values.values()]
  }, [settings.stores, storedItems])

  const discount = getDiscountState(discountInput)
  const totals = useMemo(
    () =>
      calculateOrderTotals(
        items,
        discount.safeValue,
        settings.shippingPerProduct,
      ),
    [items, discount.safeValue, settings.shippingPerProduct],
  )

  const canSave =
    Boolean(customer) &&
    items.length > 0 &&
    items.every((item) => Boolean(item.store)) &&
    discount.valid &&
    !saving

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaveError("")

    if (!customer) {
      setSaveError("Selecciona un cliente antes de guardar.")
      return
    }
    if (items.length === 0) {
      setSaveError("La orden debe conservar al menos un producto.")
      return
    }
    if (!discount.valid) {
      setSaveError("El descuento debe ser un número entre 0 y 100.")
      return
    }
    const invalid = items.find(
      (item) => !item.description.trim() || !isValidPrice(item.unit_price),
    )
    if (invalid) {
      setSaveError("Cada producto necesita descripción y un precio mayor que cero.")
      return
    }
    if (items.some((item) => !item.store)) {
      setSaveError("Cada producto necesita una tienda.")
      return
    }

    setSaving(true)
    const result = await updateOrderWithItems({
      order,
      originalItems: storedItems,
      customer,
      orderDate,
      status,
      discount: discount.safeValue,
      items,
      totals,
    })

    if (result.ok) {
      window.dispatchEvent(new Event("orders:changed"))
      onSaved()
      return
    }

    onSaveFailed(
      result.rollbackFailed
        ? `No se pudieron guardar los cambios y la orden #${order.order_id} pudo quedar parcialmente modificada. Revisa los datos antes de continuar.`
        : "No se pudieron guardar los cambios. La orden original fue restaurada y tus cambios se descartaron.",
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <form onSubmit={handleSubmit} noValidate className="contents">
        <header className="shrink-0 border-b border-border px-4 py-3 lg:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              {shipping ? (
                <Link
                  to="/pedidos/$shippingId"
                  params={{ shippingId: shipping.id }}
                  className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft aria-hidden="true" className="size-3.5" />
                  Volver al pedido
                </Link>
              ) : (
                <Link
                  to="/pedidos"
                  className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft aria-hidden="true" className="size-3.5" />
                  Volver a pedidos
                </Link>
              )}
              <h1 className="mt-1 text-xl font-semibold tracking-tight">
                Editar orden #{order.order_id}
              </h1>
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-11 sm:h-9"
              onClick={onCancel}
              disabled={saving}
            >
              Cancelar
            </Button>
          </div>

          <div className="mt-3 max-w-md space-y-1.5">
            <Label htmlFor="edit-customer">Cliente</Label>
            <CustomerCombobox
              selected={customer}
              onSelect={(selected) => {
                setCustomer(selected)
                setSaveError("")
              }}
              disabled={saving}
            />
          </div>

          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground">
              Opciones
            </summary>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-date">Fecha</Label>
                <Input
                  id="edit-date"
                  type="date"
                  value={orderDate}
                  onChange={(event) => setOrderDate(event.target.value)}
                  className="h-11 sm:h-9"
                  disabled={saving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-discount">Descuento (%)</Label>
                <Input
                  id="edit-discount"
                  inputMode="decimal"
                  value={discountInput}
                  onChange={(event) => setDiscountInput(event.target.value)}
                  aria-invalid={discount.hasValue && !discount.valid}
                  className="h-11 sm:h-9"
                  disabled={saving}
                />
              </div>
            </div>
          </details>
        </header>

        <OrderItemsForm
          items={items}
          onChange={(nextItems) => {
            setItems(nextItems)
            setSaveError("")
          }}
          stores={stores}
          disabled={saving}
        />

        <footer className="shrink-0 border-t border-border bg-card px-4 py-3 lg:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
            <TotalsSummary
              totals={totals}
              discountPercent={discount.safeValue}
            />
            <div className="flex items-end justify-between gap-4 sm:shrink-0">
              <GrandTotal value={totals.grandTotal} />
              <Button
                type="submit"
                className="h-11 min-w-36 px-4"
                disabled={!canSave}
              >
                {saving ? "Guardando..." : "Guardar cambios"}
              </Button>
            </div>
          </div>

          <div className="mt-2 min-h-5 text-xs">
            {saveError ? (
              <p role="alert" className="text-destructive">
                {saveError}
              </p>
            ) : (
              <p className="text-muted-foreground" aria-live="polite">
                {items.length === 0
                  ? "Agrega al menos un producto para guardar."
                  : !customer
                    ? "Selecciona un cliente para guardar."
                    : "Los productos y totales se actualizarán en esta orden."}
              </p>
            )}
          </div>
        </footer>
      </form>
    </div>
  )
}
