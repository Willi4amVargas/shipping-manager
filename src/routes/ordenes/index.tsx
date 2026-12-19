import { useEffect, useMemo, useState } from "react"
import { Link, createFileRoute } from "@tanstack/react-router"
import { Package, Plus, RefreshCw, ShieldAlert } from "lucide-react"
import { cn } from "cn"
import { Button, buttonVariants } from "../../components/ui/button"
import { Label } from "../../components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select"
import { formatCurrency } from "../../features/orders/calculations"
import {
  loadOrderList,
  ORDER_STATUS_OPTIONS,
} from "../../features/orders/data"
import { OrderStatusBadge } from "../../features/orders/order-status-badge"
import {
  formatMoney,
  formatStoredDate,
  groupPaymentsByCurrency,
} from "../../features/orders/payments"
import type {
  OrderListItem,
  OrderStatus,
} from "../../features/orders/types"

type StatusFilter = "all" | OrderStatus

const FILTER_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Todos" },
  ...ORDER_STATUS_OPTIONS,
]

export const Route = createFileRoute("/ordenes/")({
  component: Ordenes,
})

const matchesFilter = (order: OrderListItem, filter: StatusFilter) =>
  filter === "all" || order.status === filter

function Ordenes() {
  const [orders, setOrders] = useState<OrderListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [requestKey, setRequestKey] = useState(0)
  const [filter, setFilter] = useState<StatusFilter>("all")

  useEffect(() => {
    let cancelled = false

    void loadOrderList()
      .then((result) => {
        if (cancelled) return
        setOrders(result)
        setError(false)
      })
      .catch(() => {
        if (cancelled) return
        setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [requestKey])

  const retry = () => {
    setLoading(true)
    setError(false)
    setRequestKey((value) => value + 1)
  }

  const filteredOrders = useMemo(
    () => orders.filter((order) => matchesFilter(order, filter)),
    [orders, filter],
  )

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <header className="shrink-0 border-b border-border px-4 py-3 lg:px-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Pedidos</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {loading ? "Cargando..." : `${filteredOrders.length} ${filteredOrders.length === 1 ? "pedido" : "pedidos"}`}
            </p>
          </div>
          <Link
            to="/nueva-orden"
            className={cn(buttonVariants({ className: "h-11 gap-2 sm:h-9" }))}
          >
            <Plus aria-hidden="true" />
            Nuevo
          </Link>
        </div>

        <div className="mt-3 max-w-xs space-y-1.5">
          <Label htmlFor="orders-status-filter" className="text-xs text-muted-foreground">
            Estado
          </Label>
          <Select
            value={filter}
            onValueChange={(value) => {
              const next = FILTER_OPTIONS.find(
                (option) => option.value === value,
              )?.value
              if (next) setFilter(next)
            }}
            disabled={loading}
          >
            <SelectTrigger id="orders-status-filter" className="h-11 w-full sm:h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTER_OPTIONS.map((option) => (
                <SelectItem
                  key={option.value}
                  value={option.value}
                  className="min-h-11 sm:min-h-0"
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <RefreshCw
              aria-hidden="true"
              className="size-6 animate-spin text-primary motion-reduce:animate-none"
            />
            <p className="text-sm text-muted-foreground">Cargando pedidos...</p>
          </div>
        ) : error ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <ShieldAlert aria-hidden="true" className="size-7 text-destructive" />
            <div>
              <p className="font-medium">No se pudieron cargar los pedidos</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Revisa la conexión e inténtalo de nuevo.
              </p>
            </div>
            <Button variant="outline" className="h-11 sm:h-9" onClick={retry}>
              Reintentar
            </Button>
          </div>
        ) : orders.length === 0 ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <Package aria-hidden="true" className="size-7 text-muted-foreground" />
            <div>
              <p className="font-medium">Todavía no hay pedidos</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Crea el primero para ver aquí su estado de cobro.
              </p>
            </div>
            <Link
              to="/nueva-orden"
              className={cn(
                buttonVariants({
                  variant: "outline",
                  className: "h-11 sm:h-9",
                }),
              )}
            >
              Crear el primer pedido
            </Link>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <Package aria-hidden="true" className="size-7 text-muted-foreground" />
            <div>
              <p className="font-medium">No hay pedidos con ese estado</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Cambia el filtro para ver otros pedidos.
              </p>
            </div>
            <Button
              variant="outline"
              className="h-11 sm:h-9"
              onClick={() => setFilter("all")}
            >
              Ver todos
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filteredOrders.map((order) => {
              const byCurrency = groupPaymentsByCurrency(order.payments)

              return (
                <li key={order.order_id}>
                  <Link
                    to="/ordenes/$orderId"
                    params={{ orderId: String(order.order_id) }}
                    className="block px-4 py-3 transition-colors hover:bg-secondary/40 lg:px-6"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold tabular-nums">
                            #{order.order_id}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatStoredDate(order.order_date)}
                          </span>
                          <OrderStatusBadge status={order.status} />
                        </p>
                        <p className="mt-0.5 truncate text-sm text-muted-foreground">
                          {order.customer?.name ?? "Sin cliente"}
                        </p>
                      </div>
                      <p className="shrink-0 text-right text-sm font-semibold tabular-nums">
                        {formatCurrency(order.grand_total)}
                      </p>
                    </div>

                    <div className="mt-1.5 text-xs text-muted-foreground">
                      {byCurrency.length === 0 ? (
                        <span>Sin abonos</span>
                      ) : (
                        <span>
                          Abonos:{" "}
                          {byCurrency
                            .map(
                              ({ currency, amount }) =>
                                `${formatMoney(amount, currency)}`,
                            )
                            .join(" · ")}
                        </span>
                      )}
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
