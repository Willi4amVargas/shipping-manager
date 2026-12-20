import { Pencil } from "lucide-react"
import { Button } from "../../components/ui/button"
import {
  formatMoney,
  formatStoredDateTime,
  groupPaymentsByCurrency,
  paymentMethodLabel,
} from "../orders/payments"
import type { PaymentRecord } from "../orders/types"

type PaymentListProps = {
  payments: PaymentRecord[]
  onEditPayment?: (payment: PaymentRecord) => void
}

export function PaymentList({
  payments,
  onEditPayment,
}: PaymentListProps) {
  if (payments.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">Sin abonos registrados.</p>
    )
  }

  const byCurrency = groupPaymentsByCurrency(payments)

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        {byCurrency.map(({ currency, amount }) => (
          <div
            key={currency}
            className="flex items-center justify-between gap-3 text-sm"
          >
            <span className="text-muted-foreground">{currency}</span>
            <span className="font-medium tabular-nums">
              {formatMoney(amount, currency)}
            </span>
          </div>
        ))}
      </div>

      <ul className="divide-y divide-border border-t border-border">
        {payments.map((payment) => (
          <li
            key={payment.payment_id}
            className="flex items-start justify-between gap-3 py-2"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {paymentMethodLabel(payment.payment_method)}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatStoredDateTime(payment.payment_date)}
              </p>
              {payment.reference_number && (
                <p className="text-xs text-muted-foreground">
                  Ref. {payment.reference_number}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <p className="text-sm font-semibold tabular-nums">
                {formatMoney(payment.total_payment, payment.currency)}
              </p>
              {onEditPayment && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label={`Editar abono de ${formatMoney(payment.total_payment, payment.currency)}`}
                  onClick={() => onEditPayment(payment)}
                >
                  <Pencil aria-hidden="true" />
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
