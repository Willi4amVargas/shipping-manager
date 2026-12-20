import { Link } from "@tanstack/react-router"
import {
  ArrowLeft,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react"
import { Button } from "../../components/ui/button"
import { Label } from "../../components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select"
import { PaymentList } from "../payments/payment-list"
import { storeDescription } from "../stores/data"
import { formatCurrency, roundMoney } from "./calculations"
import { ORDER_STATUS_OPTIONS } from "./data"
import { OrderStatusBadge } from "./order-status-badge"
import { formatStoredDate } from "./payments"
import type { OrderDetailData, OrderStatus } from "./types"

type OrderDetailViewProps = {
  detail: OrderDetailData
  onEdit: () => void
  preparingEdit: boolean
  editError: string
  notice?: string
  onChargePayment: () => void
  onEditPayment: (payment: NonNullable<OrderDetailData["payments"]>[number]) => void
  onStatusChange: (status: OrderStatus) => void
  statusSaving: boolean
  onDelete: () => void
}

export function OrderDetailView({
  detail,
  onEdit,
  preparingEdit,
  editError,
  notice = "",
  onChargePayment,
  onEditPayment,
  onStatusChange,
  statusSaving,
  onDelete,
}: OrderDetailViewProps) {
  const { order, customer, items, payments, stores, shipping } = detail

  const merchandiseTotal = roundMoney(
    items.reduce((sum, item) => sum + Number(item.subtotal || 0), 0),
  )
  const discountAmount = roundMoney(
    Math.max(
      0,
      merchandiseTotal +
        Number(order.total_commission || 0) -
        Number(order.grand_total || 0),
    ),
  )

  return (
    <div className="min-h-full bg-background">
      <div className="mx-auto w-full max-w-3xl space-y-4 p-4 lg:p-6">
        <header className="space-y-3">
          <div>
            {shipping ? (
              <Link
                to="/pedidos/$shippingId"
                params={{ shippingId: shipping.id }}
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground sm:min-h-9"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
                Volver al pedido
              </Link>
            ) : (
              <Link
                to="/pedidos"
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground sm:min-h-9"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
                Volver a pedidos
              </Link>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">
                Orden #{order.order_id}
              </h1>
              <OrderStatusBadge status={order.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {formatStoredDate(order.order_date)}
              {customer ? ` · ${customer.name}` : ""}
              {shipping ? ` · ${shipping.description}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              className="h-11 gap-2 sm:h-9"
              onClick={onChargePayment}
            >
              <Plus aria-hidden="true" />
              Cargar pago
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-2 sm:h-9"
              onClick={onEdit}
              disabled={preparingEdit}
            >
              {preparingEdit ? (
                <RefreshCw
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Pencil aria-hidden="true" />
              )}
              {preparingEdit ? "Preparando..." : "Editar"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-11 gap-2 sm:h-9"
              onClick={onDelete}
            >
              <Trash2 aria-hidden="true" />
              Eliminar
            </Button>
          </div>

          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="order-status" className="text-xs text-muted-foreground">
              Estado
            </Label>
            <Select
              value={order.status ?? "pending"}
              onValueChange={(value) => {
                const next = ORDER_STATUS_OPTIONS.find(
                  (option) => option.value === value,
                )?.value
                if (next && next !== order.status) onStatusChange(next)
              }}
              disabled={statusSaving}
            >
              <SelectTrigger id="order-status" className="h-11 w-full sm:h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ORDER_STATUS_OPTIONS.map((option) => (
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

        {(notice || editError) && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-card px-3 py-2 text-sm text-destructive"
          >
            <ShieldAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            {notice || editError}
          </p>
        )}

        <section
          aria-labelledby="order-products-title"
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          <h2
            id="order-products-title"
            className="border-b border-border px-4 py-3 text-sm font-semibold lg:px-5"
          >
            Productos
          </h2>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">
              Sin productos registrados.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li
                  key={item.item_id}
                  className="flex items-start justify-between gap-3 px-4 py-3 lg:px-5"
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
          aria-labelledby="order-totals-title"
          className="rounded-xl border border-border bg-card p-4 lg:p-5"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 id="order-totals-title" className="text-sm font-semibold">
              Total
            </h2>
            <p className="text-xl font-semibold tabular-nums">
              {formatCurrency(order.grand_total)}
            </p>
          </div>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Productos</dt>
              <dd className="font-medium tabular-nums">
                {formatCurrency(merchandiseTotal)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Envío</dt>
              <dd className="font-medium tabular-nums">
                {formatCurrency(order.total_commission)}
              </dd>
            </div>
            {Number(order.discount || 0) > 0 && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">
                  Descuento ({Number(order.discount || 0)}%)
                </dt>
                <dd className="font-medium tabular-nums">
                  -{formatCurrency(discountAmount)}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section
          aria-labelledby="order-payments-title"
          className="rounded-xl border border-border bg-card p-4 lg:p-5"
        >
          <h2 id="order-payments-title" className="text-sm font-semibold">
            Abonos
          </h2>
          <div className="mt-3">
            <PaymentList
              payments={payments}
              onEditPayment={onEditPayment}
            />
          </div>
        </section>
      </div>
    </div>
  )
}
