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
  Plus,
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
import { formatCurrency } from "../../features/orders/calculations"
import { hasError, rowsFrom } from "../../features/orders/data"
import {
  formatMoney,
  formatStoredDate,
  groupPaymentsByCurrency,
} from "../../features/orders/payments"
import { OrderStatusBadge } from "../../features/orders/order-status-badge"
import { PaymentDialog } from "../../features/payments/payment-dialog"
import { PaymentList } from "../../features/payments/payment-list"
import type {
  CustomerOption,
  DbOrderItem,
  OrderStatus,
  PaymentRecord,
} from "../../features/orders/types"
import { loadStores, storeDescription } from "../../features/stores/data"
import type { StoreOption } from "../../features/stores/types"
import { CustomerFormDialog } from "./-components/CustomerFormDialog"

type CustomerOrder = {
  order_id: number
  customer_id: number | null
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

const getPaymentInfo = () =>
  neon.from("settings").select("*").eq("setting_key", "payment_info")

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
  const [paymentInfo, setPaymentInfo] = useState<string | null>(null)
  const [loading, setLoading] = useState(validId)
  const [error, setError] = useState(false)
  const [notFound, setNotFound] = useState(!validId)
  const [requestKey, setRequestKey] = useState(0)

  const [editing, setEditing] = useState(false)
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null)
  const [payMode, setPayMode] = useState(false)
  const [paymentEditOpen, setPaymentEditOpen] = useState(false)
  const [editingPayment, setEditingPayment] = useState<{
    payment_id: number
    payment_date: string | null
    currency: string
    payment_method: string
    reference_number: string | null
    total_payment: number
    order_id: number
  } | null>(null)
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

    void Promise.all([
      getCustomer(id),
      getCustomerOrders(id),
      getPaymentInfo(),
      loadStores(),
    ])
      .then(([customerRes, ordersRes, settingsRes, storeRows]) => {
        if (cancelled) return
        if (customerRes.error) throw customerRes.error
        if (ordersRes.error) throw ordersRes.error
        if (settingsRes.error) throw settingsRes.error

        const customerData = customerRes.data
        if (!customerData) {
          setNotFound(true)
          return
        }
        setCustomer(customerData)
        setOrders((ordersRes.data as CustomerOrder[]) ?? [])
        setStores(storeRows)

        const rows = settingsRes.data ?? []
        const paymentValue = rows.find(
          (s) => s.setting_key === "payment_info",
        )?.setting_value
        setPaymentInfo(paymentValue?.trim() ? paymentValue : null)
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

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

  const selectedOrder = useMemo(
    () => orders.find((order) => order.order_id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  )

  const handleOrderPaymentSaved = () => {
    setPayMode(false)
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

  const whatsappMessage = useMemo(() => {
    if (!customer) return ""
    const lines: string[] = []
    lines.push("CrossBorder Hub", "", `Cliente: ${customer.name}`)

    const active = orders.filter(
      (order) =>
        order.status === "pending" || order.status === "partially_paid",
    )

    if (active.length === 0) {
      lines.push("", "Sin pedidos activos.")
    } else {
      for (const order of active) {
        lines.push("", `Pedido #${order.order_id}`)
        for (const item of order.order_items ?? []) {
          const quantity =
            item.quantity > 1 ? ` x${item.quantity}` : ""
          const store = item.store
            ? ` (${storeDescription(stores, item.store)})`
            : ""
          lines.push(`- ${item.description}${store}${quantity}`)
        }
        lines.push(`Total: ${formatCurrency(order.grand_total)}`)
        const byCurrency = groupPaymentsByCurrency(order.payments)
        if (byCurrency.length > 0) {
          lines.push(
            `Abonos: ${byCurrency
              .map(({ currency, amount }) => formatMoney(amount, currency))
              .join(", ")}`,
          )
        }
      }
    }

    if (paymentInfo) {
      lines.push("", "Datos de pago:", paymentInfo)
    }
    return lines.join("\n")
  }, [customer, orders, paymentInfo, stores])

  const whatsappUrl = customer?.phone
    ? `https://wa.me/${customer.phone.replace(/\D/g, "")}?text=${encodeURIComponent(whatsappMessage)}`
    : null

  const copyText = () => {
    navigator.clipboard.writeText(whatsappMessage).catch(() => {})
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
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                buttonVariants({
                  className:
                    "h-10 w-full gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500",
                }),
              )}
            >
              <MessageCircle aria-hidden="true" className="size-4" />
              Enviar estado por WhatsApp
            </a>
          )}
          <Button
            variant="outline"
            className="h-9 w-full gap-2"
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
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold tracking-tight">Pedidos</h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {orders.length}
          </span>
        </div>

        {orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 px-6 py-12 text-center">
            <Package aria-hidden="true" className="size-8 text-muted-foreground/50" />
            <p className="text-sm font-medium text-foreground">
              Sin pedidos registrados
            </p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Este cliente aún no tiene pedidos asociados.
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
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOrderId(order.order_id)
                      setPayMode(false)
                    }}
                    className="flex w-full flex-col gap-3 p-4 text-left transition-colors hover:bg-secondary/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold tabular-nums">
                            Pedido #{order.order_id}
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
                  </button>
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
              {customer.name} tiene pedidos registrados. Elimina primero sus
              pedidos para poder eliminarlo.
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

      <PaymentDialog
        open={paymentEditOpen}
        onOpenChange={setPaymentEditOpen}
        orderId={editingPayment?.order_id ?? 0}
        status={selectedOrder?.status ?? null}
        payment={
          editingPayment
            ? {
                payment_id: editingPayment.payment_id,
                payment_date: editingPayment.payment_date,
                currency: editingPayment.currency,
                payment_method: editingPayment.payment_method,
                reference_number: editingPayment.reference_number,
                total_payment: editingPayment.total_payment,
              }
            : undefined
        }
        onSaved={handleOrderPaymentSaved}
      />

      <Dialog
        open={selectedOrderId != null && !paymentEditOpen}
        onOpenChange={(open) => {
          if (!open && !paymentEditOpen) {
            setSelectedOrderId(null)
            setPayMode(false)
          }
        }}
      >
        {selectedOrder &&
          (payMode ? (
            <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto p-0">
              <DialogHeader className="border-b border-border px-5 py-4 pr-12">
                <DialogTitle>Cargar pago</DialogTitle>
                <DialogDescription>
                  Pedido #{selectedOrder.order_id}
                </DialogDescription>
              </DialogHeader>
              <div className="px-5 py-4">
                <PaymentDialog
                  key={selectedOrder.order_id}
                  open={payMode}
                  onOpenChange={setPayMode}
                  orderId={selectedOrder.order_id}
                  status={selectedOrder.status}
                  onSaved={handleOrderPaymentSaved}
                />
              </div>
            </DialogContent>
          ) : (
            <OrderDialogContent
              order={selectedOrder}
              stores={stores}
              onCharge={() => setPayMode(true)}
              onEditPayment={(payment) => {
                setSelectedOrderId(null)
                setPayMode(false)
                setEditingPayment({ ...payment, order_id: selectedOrder.order_id })
                setPaymentEditOpen(true)
              }}
            />
          ))}
      </Dialog>
    </div>
  )
}

function OrderDialogContent({
  order,
  stores,
  onCharge,
  onEditPayment,
}: {
  order: CustomerOrder
  stores: StoreOption[]
  onCharge: () => void
  onEditPayment: (payment: {
    payment_id: number
    payment_date: string | null
    currency: string
    payment_method: string
    reference_number: string | null
    total_payment: number
    order_id: number
  }) => void
}) {
  const items = order.order_items ?? []

  return (
    <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-hidden p-0 sm:max-w-xl">
      <DialogHeader className="border-b border-border px-5 py-4 pr-12">
        <DialogTitle className="flex flex-wrap items-center gap-2">
          Pedido #{order.order_id}
          <OrderStatusBadge status={order.status} />
        </DialogTitle>
        <DialogDescription>{formatStoredDate(order.order_date)}</DialogDescription>
      </DialogHeader>

      <div className="max-h-[calc(100dvh-9rem)] overflow-y-auto px-5 py-4">
        <section aria-labelledby="order-products-title">
          <h3 id="order-products-title" className="text-sm font-semibold">
            Productos
          </h3>
          {items.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Sin productos registrados.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {items.map((item) => (
                <li
                  key={item.item_id}
                  className="flex items-start justify-between gap-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {item.description || "Sin descripción"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {item.store
                        ? `${storeDescription(stores, item.store)} · `
                        : ""}
                      {item.quantity} × {formatCurrency(item.unit_price)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-medium tabular-nums">
                    {formatCurrency(item.subtotal)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="order-total-title"
          className="mt-4 border-t border-border pt-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h3
              id="order-total-title"
              className="text-sm font-semibold text-muted-foreground"
            >
              Total
            </h3>
            <p className="text-base font-semibold tabular-nums">
              {formatCurrency(order.grand_total)}
            </p>
          </div>
        </section>

        <section
          aria-labelledby="order-payments-title"
          className="mt-4 border-t border-border pt-4"
        >
          <h3 id="order-payments-title" className="text-sm font-semibold">
            Abonos
          </h3>
          <div className="mt-2">
            <PaymentList
              payments={order.payments ?? []}
              onEditPayment={(payment) =>
                onEditPayment({ ...payment, order_id: order.order_id })
              }
            />
          </div>
        </section>

        <div className="mt-4 border-t border-border pt-4">
          <Button type="button" className="h-11 w-full gap-2 sm:h-9" onClick={onCharge}>
            <Plus aria-hidden="true" />
            Cargar pago
          </Button>
        </div>
      </div>
    </DialogContent>
  )
}
