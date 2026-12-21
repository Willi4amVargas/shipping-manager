import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  Check,
  ChevronLeft,
  Copy,
  Mail,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react"
import { cn } from "cn"
import { neon } from "../../lib/neon"
import { Button, buttonVariants } from "../../components/ui/button"
import { ConfirmDeleteDialog } from "../../components/confirm-delete-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog"
import { Label } from "../../components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select"
import {
  loadStatementSettings,
  loadStatementShippingContexts,
  type StatementSettings,
  type StatementShippingContext,
} from "../../features/customer-statement/data"
import { renderCustomerStatement } from "../../features/customer-statement/message"
import { formatCurrency } from "../../features/orders/calculations"
import { hasError, rowsFrom } from "../../features/orders/data"
import {
  formatMoney,
  formatStoredDate,
  groupPaymentsByCurrency,
} from "../../features/orders/payments"
import { OrderStatusBadge } from "../../features/orders/order-status-badge"
import type {
  CustomerOption,
  DbOrderItem,
  OrderStatus,
  PaymentRecord,
} from "../../features/orders/types"
import { loadStores } from "../../features/stores/data"
import type { StoreOption } from "../../features/stores/types"
import { CustomerFormDialog } from "./-components/CustomerFormDialog"

type CustomerOrder = {
  order_id: number
  customer_id: number | null
  shipping_id: string
  order_date: string | null
  status: OrderStatus | null
  products_total: number
  total_commission: number
  discount: number | null
  grand_total: number
  order_items: DbOrderItem[]
  payments: PaymentRecord[]
}

const getCustomer = (id: number) =>
  neon.from("customers").select("*").eq("customer_id", id).maybeSingle()

const getCustomerOrders = (id: number) =>
  neon
    .from("orders")
    .select("*, order_items(*), payments(*)")
    .eq("customer_id", id)
    .order("order_date", { ascending: false })

const getInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "?"

export const Route = createFileRoute("/clientes/$customerId")({
  component: ClienteFicha,
})

function ClienteFicha() {
  const { customerId } = Route.useParams()
  return <ClienteFichaLoader key={customerId} rawCustomerId={customerId} />
}

function ClienteFichaLoader({ rawCustomerId }: { rawCustomerId: string }) {
  const id = Number(rawCustomerId)
  const validId = Number.isInteger(id) && id > 0
  const navigate = useNavigate()

  const [customer, setCustomer] = useState<CustomerOption | null>(null)
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [stores, setStores] = useState<StoreOption[]>([])
  const [statementSettings, setStatementSettings] =
    useState<StatementSettings | null>(null)
  const [shippingContexts, setShippingContexts] = useState<
    StatementShippingContext[]
  >([])
  const [selectedShippingId, setSelectedShippingId] = useState("")
  const [loading, setLoading] = useState(validId)
  const [error, setError] = useState(false)
  const [notFound, setNotFound] = useState(!validId)
  const [requestKey, setRequestKey] = useState(0)

  const [editing, setEditing] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [blockedOpen, setBlockedOpen] = useState(false)

  const [copied, setCopied] = useState(false)

  const copiedTimer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current)
    },
    [],
  )

  useEffect(() => {
    if (!validId) return
    let cancelled = false

    const load = async () => {
      try {
        const [customerRes, ordersRes, settings, storeRows] = await Promise.all([
          getCustomer(id),
          getCustomerOrders(id),
          loadStatementSettings(),
          loadStores(),
        ])

        if (cancelled) return
        if (customerRes.error) throw customerRes.error
        if (ordersRes.error) throw ordersRes.error

        const customerData = customerRes.data
        if (!customerData) {
          setNotFound(true)
          return
        }

        const orderRows = (ordersRes.data as CustomerOrder[]) ?? []
        const activeShippingIds = [
          ...new Set(
            orderRows
              .filter(
                (order) =>
                  order.status === "pending" ||
                  order.status === "partially_paid",
              )
              .map((order) => order.shipping_id),
          ),
        ]
        const contexts =
          await loadStatementShippingContexts(activeShippingIds)
        if (cancelled) return

        setCustomer(customerData)
        setOrders(orderRows)
        setStores(storeRows)
        setStatementSettings(settings)
        setShippingContexts(contexts)
        setSelectedShippingId((current) =>
          activeShippingIds.includes(current)
            ? current
            : (activeShippingIds[0] ?? ""),
        )
      } catch {
        if (!cancelled) setError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [id, validId, requestKey])

  const retry = () => {
    setLoading(true)
    setError(false)
    setNotFound(false)
    setRequestKey((value) => value + 1)
  }

  const handleDeleteCustomer = async () => {
    const response = await neon
      .from("customers")
      .delete()
      .eq("customer_id", id)
      .select("customer_id")
    if (hasError(response) || rowsFrom(response).length !== 1) {
      throw new Error("No se pudo eliminar el cliente.")
    }
    navigate({ to: "/clientes" })
  }

  const statementGroups = useMemo(() => {
    const active = orders.filter(
      (order) =>
        order.status === "pending" || order.status === "partially_paid",
    )

    return shippingContexts
      .map((context) => ({
        ...context,
        orders: active.filter(
          (order) => order.shipping_id === context.shipping.id,
        ),
      }))
      .filter((group) => group.orders.length > 0)
  }, [orders, shippingContexts])

  const selectedStatementGroup =
    statementGroups.find(
      (group) => group.shipping.id === selectedShippingId,
    ) ??
    statementGroups[0] ??
    null

  const statementMessage = useMemo(() => {
    if (!customer || !statementSettings || !selectedStatementGroup) return ""

    return renderCustomerStatement({
      template: statementSettings.message,
      customerName: customer.name,
      shopName: statementSettings.shopName,
      shipping: selectedStatementGroup.shipping,
      orders: selectedStatementGroup.orders,
      details: selectedStatementGroup.details,
      stores,
    })
  }, [customer, statementSettings, selectedStatementGroup, stores])

  const whatsappUrl =
    customer?.phone && statementMessage
      ? `https://wa.me/${customer.phone.replace(/\D/g, "")}?text=${encodeURIComponent(statementMessage)}`
      : null

  const copyText = () => {
    if (!statementMessage) return
    navigator.clipboard.writeText(statementMessage).catch(() => {})
    setCopied(true)
    if (copiedTimer.current) window.clearTimeout(copiedTimer.current)
    copiedTimer.current = window.setTimeout(() => setCopied(false), 2000)
  }

  if (loading) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <RefreshCw
          aria-hidden="true"
          className="size-6 animate-spin text-primary motion-reduce:animate-none"
        />
        <p className="text-sm text-muted-foreground">Cargando cliente...</p>
      </div>
    )
  }

  if (error || notFound || !customer) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <ShieldAlert aria-hidden="true" className="size-8 text-destructive" />
        <h1 className="text-lg font-semibold">
          {notFound ? "Cliente no encontrado" : "No se pudo cargar la ficha"}
        </h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          {notFound
            ? `El cliente #${rawCustomerId} no existe o fue eliminado.`
            : "Verifica tu conexión e inténtalo otra vez."}
        </p>
        <div className="mt-3 flex gap-2">
          {error && (
            <Button variant="outline" onClick={retry}>
              Reintentar
            </Button>
          )}
          <Link
            to="/clientes"
            className={cn(
              buttonVariants({ variant: "outline", className: "h-11 sm:h-9" }),
            )}
          >
            <ChevronLeft aria-hidden="true" /> Volver
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4 lg:p-6">
      <header className="flex items-center justify-between gap-3">
        <Link
          to="/clientes"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground sm:min-h-9"
        >
          <ChevronLeft aria-hidden="true" className="size-4" /> Clientes
        </Link>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="h-11 gap-1.5 sm:h-9"
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden="true" className="size-3.5" /> Editar
          </Button>
          <Button
            variant="destructive"
            className="h-11 gap-1.5 sm:h-9"
            onClick={() => {
              if (orders.length > 0) setBlockedOpen(true)
              else setDeleteOpen(true)
            }}
          >
            <Trash2 aria-hidden="true" className="size-3.5" /> Eliminar
          </Button>
        </div>
      </header>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-start gap-3.5 p-5">
          <div
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground"
          >
            {getInitials(customer.name)}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold tracking-tight text-foreground">
              {customer.name}
            </h1>
            <div className="mt-2 space-y-1 text-xs text-muted-foreground">
              {customer.phone && (
                <p className="flex items-center gap-2">
                  <Phone aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">{customer.phone}</span>
                </p>
              )}
              {customer.email && (
                <p className="flex items-center gap-2">
                  <Mail aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">{customer.email}</span>
                </p>
              )}
              {!customer.phone && !customer.email && (
                <p>Sin datos de contacto</p>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-border p-4">
          {statementGroups.length > 0 ? (
            <>
              {statementGroups.length > 1 && (
                <div className="space-y-1.5 pb-1">
                  <Label
                    htmlFor="statement-shipping"
                    className="text-xs text-muted-foreground"
                  >
                    Pedido para el estado de cuenta
                  </Label>
                  <Select
                    items={statementGroups.map((group) => ({
                      label: group.shipping.description,
                      value: group.shipping.id,
                    }))}
                    value={selectedStatementGroup?.shipping.id ?? ""}
                    onValueChange={(value) => {
                      if (!value) return
                      setSelectedShippingId(value)
                      setCopied(false)
                    }}
                  >
                    <SelectTrigger
                      id="statement-shipping"
                      className="h-11 w-full sm:h-9"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statementGroups.map((group) => (
                        <SelectItem
                          key={group.shipping.id}
                          value={group.shipping.id}
                          className="min-h-11 sm:min-h-0"
                        >
                          {group.shipping.description}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({
                      className:
                        "h-11 w-full gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500",
                    }),
                  )}
                >
                  <MessageCircle aria-hidden="true" className="size-4" />
                  Enviar estado por WhatsApp
                </a>
              )}
              <Button
                variant="outline"
                disabled={!statementMessage}
                className="h-11 w-full gap-2 sm:h-9"
                onClick={copyText}
              >
                {copied ? (
                  <>
                    <Check aria-hidden="true" className="size-3.5 text-emerald-600" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy aria-hidden="true" className="size-3.5" />
                    Copiar estado de cuenta
                  </>
                )}
              </Button>
            </>
          ) : (
            <p className="py-1 text-center text-xs text-muted-foreground">
              No hay órdenes activas para generar un estado de cuenta.
            </p>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold tracking-tight">Órdenes</h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {orders.length}
          </span>
        </div>

        {orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 px-6 py-12 text-center">
            <Package aria-hidden="true" className="size-8 text-muted-foreground/50" />
            <p className="text-sm font-medium text-foreground">
              Sin órdenes registradas
            </p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Este cliente aún no tiene órdenes asociadas.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {orders.map((order) => {
              const items = order.order_items ?? []
              const firstItem = items[0]
              const extraItemsCount = Math.max(0, items.length - 1)
              const byCurrency = groupPaymentsByCurrency(order.payments)

              return (
                <li key={order.order_id}>
                  <Link
                    to="/ordenes/$orderId"
                    params={{ orderId: String(order.order_id) }}
                    className="flex w-full flex-col gap-3 p-4 text-left transition-colors hover:bg-secondary/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold tabular-nums">
                            Orden #{order.order_id}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatStoredDate(order.order_date)}
                          </span>
                          <OrderStatusBadge status={order.status} />
                        </div>
                        {firstItem ? (
                          <p className="truncate text-xs text-muted-foreground">
                            {firstItem.description || "Sin descripción"}
                            {extraItemsCount > 0
                              ? ` (+${extraItemsCount} ${extraItemsCount === 1 ? "más" : "más"})`
                              : ""}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Sin artículos
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums">
                          {formatCurrency(order.grand_total)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {byCurrency.length === 0
                            ? "Sin abonos"
                            : byCurrency
                                .map(({ currency, amount }) =>
                                  formatMoney(amount, currency),
                                )
                                .join(" · ")}
                        </p>
                      </div>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <CustomerFormDialog
        open={editing}
        onOpenChange={setEditing}
        customer={customer}
        onSaved={setCustomer}
      />

      <Dialog open={blockedOpen} onOpenChange={setBlockedOpen}>
        <DialogContent className="max-w-md p-0">
          <DialogHeader className="px-5 pt-5">
            <DialogTitle>No se puede eliminar</DialogTitle>
            <DialogDescription>
              {customer.name} tiene órdenes registradas. Elimina primero sus
              órdenes para poder eliminarlo.
            </DialogDescription>
          </DialogHeader>
          <div className="p-5 pt-2">
            <Button
              className="h-11 w-full sm:h-9"
              onClick={() => setBlockedOpen(false)}
            >
              Entendido
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar cliente"
        description={`Se eliminará a ${customer.name}. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar cliente"
        onConfirm={handleDeleteCustomer}
      />
    </div>
  )
}
