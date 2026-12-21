import { useEffect, useState } from "react"
import { Link, createFileRoute } from "@tanstack/react-router"
import {
  ArrowLeft,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Truck,
} from "lucide-react"
import { cn } from "cn"
import { Button, buttonVariants } from "../../components/ui/button"
import { loadShippingDetail } from "../../features/shipping/data"
import { EditShippingDialog } from "../../features/shipping/edit-shipping-dialog"
import { ShippingOverallStatusBadge } from "../../features/shipping/shipping-status-badge"
import type {
  ShippingDetailData,
  ShippingListItem,
} from "../../features/shipping/types"
import { OrderStatusBadge } from "../../features/orders/order-status-badge"
import { formatStoredDate } from "../../features/orders/payments"

export const Route = createFileRoute("/pedidos/$shippingId")({
  component: PedidoDetalle,
})

function PedidoDetalle() {
  const { shippingId } = Route.useParams()
  return <PedidoDetalleLoader key={shippingId} shippingId={shippingId} />
}

function PedidoDetalleLoader({ shippingId }: { shippingId: string }) {
  const [detail, setDetail] = useState<ShippingDetailData | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState("")
  const [notFound, setNotFound] = useState(false)
  const [requestKey, setRequestKey] = useState(0)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    let cancelled = false

    void loadShippingDetail(shippingId).then((result) => {
      if (cancelled) return
      if (result.ok) {
        setDetail(result.detail)
        setNotFound(false)
        setErrorMessage("")
      } else if (result.notFound) {
        setDetail(null)
        setNotFound(true)
        setErrorMessage("")
      } else {
        setDetail(null)
        setErrorMessage(result.message)
      }
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [shippingId, requestKey])

  const retry = () => {
    setLoading(true)
    setErrorMessage("")
    setRequestKey((value) => value + 1)
  }

  const reload = () => {
    setLoading(true)
    setErrorMessage("")
    setRequestKey((value) => value + 1)
  }

  if (notFound) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <Truck aria-hidden="true" className="size-8 text-muted-foreground" />
        <div>
          <h1 className="text-lg font-semibold">Pedido no encontrado</h1>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            El identificador no corresponde a un pedido disponible.
          </p>
        </div>
        <Link
          to="/pedidos"
          className={cn(
            buttonVariants({
              variant: "outline",
              className: "h-11 gap-2 sm:h-9",
            }),
          )}
        >
          <ArrowLeft aria-hidden="true" />
          Volver a pedidos
        </Link>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <RefreshCw
          aria-hidden="true"
          className="size-6 animate-spin text-primary motion-reduce:animate-none"
        />
        <p className="text-sm text-muted-foreground">Cargando pedido...</p>
      </div>
    )
  }

  if (errorMessage || !detail) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <ShieldAlert aria-hidden="true" className="size-7 text-destructive" />
        <div>
          <h1 className="text-lg font-semibold">No se pudo abrir el pedido</h1>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {errorMessage || "El pedido no está disponible."}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Link
            to="/pedidos"
            className={cn(
              buttonVariants({
                variant: "outline",
                className: "h-11 gap-2 sm:h-9",
              }),
            )}
          >
            <ArrowLeft aria-hidden="true" />
            Volver a pedidos
          </Link>
          <Button variant="outline" className="h-11 sm:h-9" onClick={retry}>
            Reintentar
          </Button>
        </div>
      </div>
    )
  }

  const editable: ShippingListItem = {
    ...detail.shipping,
    details: detail.details,
    orderCount: detail.orderCount,
    overallStatus: detail.overallStatus,
  }

  const customerCount = new Set(
    detail.orders.map(({ order }) => order.customer_id ?? `order-${order.order_id}`),
  ).size

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4 lg:p-6">
      <header className="space-y-3">
        <div>
          <Link
            to="/pedidos"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground sm:min-h-9"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Volver a pedidos
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">
              {detail.shipping.description}
            </h1>
            <ShippingOverallStatusBadge status={detail.overallStatus} />
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {customerCount}{" "}
            {customerCount === 1 ? "cliente" : "clientes"} ·{" "}
            {detail.orderCount}{" "}
            {detail.orderCount === 1 ? "orden" : "órdenes"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/nueva-orden"
            search={{ shippingId: detail.shipping.id }}
            className={cn(buttonVariants({ className: "h-11 gap-2 sm:h-9" }))}
          >
            <Plus aria-hidden="true" />
            Nuevo
          </Link>
          <Button
            type="button"
            variant="outline"
            className="h-11 gap-2 sm:h-9"
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden="true" />
            Editar
          </Button>
        </div>
      </header>

      <section
        aria-labelledby="shipping-customers-title"
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        <h2
          id="shipping-customers-title"
          className="border-b border-border px-4 py-3 text-sm font-semibold lg:px-5"
        >
          Clientes
        </h2>

        {detail.orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <Truck
              aria-hidden="true"
              className="size-7 text-muted-foreground"
            />
            <p className="font-medium">Todavía no hay clientes en este pedido</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Crea una orden para que su cliente aparezca aquí.
            </p>
            <Link
              to="/nueva-orden"
              search={{ shippingId: detail.shipping.id }}
              className={cn(
                buttonVariants({
                  variant: "outline",
                  className: "mt-1 h-11 gap-2 sm:h-9",
                }),
              )}
            >
              <Plus aria-hidden="true" />
              Nuevo
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {detail.orders.map(({ order, customer }) => (
              <li key={order.order_id}>
                <Link
                  to="/ordenes/$orderId"
                  params={{ orderId: String(order.order_id) }}
                  className="block px-4 py-3 transition-colors hover:bg-secondary/40 lg:px-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {customer?.name ?? "Sin cliente"}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatStoredDate(order.order_date)}
                      </p>
                    </div>
                    <OrderStatusBadge status={order.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && (
        <EditShippingDialog
          key={`${detail.shipping.id}-${requestKey}`}
          open
          onOpenChange={(open) => {
            if (!open) setEditing(false)
          }}
          shipping={editable}
          stores={detail.stores}
          units={detail.units}
          onSaved={() => {
            setEditing(false)
            reload()
          }}
        />
      )}
    </div>
  )
}
