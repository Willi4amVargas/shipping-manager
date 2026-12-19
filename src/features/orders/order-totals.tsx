import { formatCurrency } from "./calculations"
import type { OrderTotals } from "./types"

export function TotalsSummary({
  totals,
  discountPercent,
}: {
  totals: OrderTotals
  discountPercent: number
}) {
  return (
    <dl className="space-y-1 text-sm">
      <div className="flex items-center justify-between gap-4">
        <dt className="text-muted-foreground">Productos</dt>
        <dd className="font-medium tabular-nums">
          {formatCurrency(totals.merchandiseTotal)}
        </dd>
      </div>
      <div className="flex items-center justify-between gap-4">
        <dt className="text-muted-foreground">Envío</dt>
        <dd className="font-medium tabular-nums">
          {formatCurrency(totals.totalCommission)}
        </dd>
      </div>
      {discountPercent > 0 && (
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">
            Descuento ({discountPercent}%)
          </dt>
          <dd className="font-medium tabular-nums">
            -{formatCurrency(totals.discountAmount)}
          </dd>
        </div>
      )}
    </dl>
  )
}

export function GrandTotal({ value }: { value: number }) {
  return (
    <div className="text-right">
      <p className="text-xs text-muted-foreground">Total</p>
      <p className="text-xl font-semibold tabular-nums">
        {formatCurrency(value)}
      </p>
    </div>
  )
}
