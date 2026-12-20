import { useEffect, useState } from "react"
import { Link, createFileRoute } from "@tanstack/react-router"
import {
  ArrowLeft,
  Package,
  RefreshCw,
  ShieldAlert,
  Truck,
} from "lucide-react"
import { cn } from "cn"
import { Button, buttonVariants } from "../../components/ui/button"
import { formatCurrency } from "../../features/orders/calculations"
import { OrderStatusBadge } from "../../features/orders/order-status-badge"
import { formatStoredDate } from "../../features/orders/payments"
import { loadShippingStoreProducts } from "../../features/shipping/data"
import type { ShippingStoreData } from "../../features/shipping/types"

export const Route = createFileRoute(
  "/pedidos/$shippingId_/tiendas/$storeId",
)({
  component: PedidoTienda,
})

function PedidoTienda() {
  const { shippingId, storeId } = Route.useParams()
  return (
    <PedidoTiendaLoader
      key={`${shippingId}-${storeId}`}
      shippingId={shippingId}
      storeId={storeId}
    />
  )
}

function PedidoTiendaLoader({
  shippingId,
  storeId,
}: {
  shippingId: string
  storeId: string
}) {
  const [data, setData] = useState<ShippingStoreData | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState("")
  const [notFound, setNotFound] = useState(false)
  const [requestKey, setRequestKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    void loadShippingStoreProducts(shippingId, storeId).then((result) => {
      if (cancelled) return
      if (result.ok) {
        setData(result.data)
        setNotFound(false)
        setErrorMessage("")
      } else if (result.notFound) {
        setData(null)
        setNotFound(true)
        setErrorMessage("")
      } else {
        setData(null)
        setErrorMessage(result.message)
      }
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [shippingId, storeId, requestKey])

  const retry = () => {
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
            El pedido asociado a esta tienda ya no está disponible.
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
        <p className="text-sm text-muted-foreground">Cargando productos...</p>
      </div>
    )
  }

  if (errorMessage || !data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <ShieldAlert aria-hidden="true" className="size-7 text-destructive" />
        <div>
          <h1 className="text-lg font-semibold">No se pudieron abrir los productos</h1>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {errorMessage || "Los productos no están disponibles."}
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

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4 lg:p-6">
      <header>
        <Link
          to="/pedidos/$shippingId"
          params={{ shippingId }}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground sm:min-h-9"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Volver al pedido
        </Link>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">
          {data.storeDescription}
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {data.products.length}{" "}
          {data.products.length === 1 ? "producto" : "productos"}
        </p>
      </header>

      <section
        aria-labelledby="shipping-store-products-title"
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        <h2
          id="shipping-store-products-title"
          className="border-b border-border px-4 py-3 text-sm font-semibold lg:px-5"
        >
          Productos
        </h2>

        {data.products.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <Package
              aria-hidden="true"
              className="size-7 text-muted-foreground"
            />
            <p className="font-medium">No hay productos de esta tienda</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              La tienda sigue en el pedido, pero sus órdenes ya no incluyen
              productos de ella.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {data.products.map(({ item, order, customer }) => (
              <li key={item.item_id}>
                <Link
                  to="/ordenes/$orderId"
                  params={{ orderId: String(order.order_id) }}
                  className="block px-4 py-3 transition-colors hover:bg-secondary/40 lg:px-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {item.description || "Sin descripción"}
                      </p>
                      <p className="mt-0.5 truncate text-sm text-muted-foreground">
                        {customer?.name ?? "Sin cliente"} · Orden #
                        {order.order_id} · {formatStoredDate(order.order_date)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                          {item.quantity} × {formatCurrency(item.unit_price)}
                        </span>
                        <OrderStatusBadge status={order.status} />
                      </div>
                    </div>
                    <p className="shrink-0 text-right text-sm font-semibold tabular-nums">
                      {formatCurrency(item.subtotal)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
