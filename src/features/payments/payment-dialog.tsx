import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog"
import type { OrderStatus } from "../orders/types"
import { PaymentForm } from "./payment-form"

type PaymentDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  orderId: number
  status: OrderStatus | null
  onSaved: (notice?: string) => void
}

export function PaymentDialog({
  open,
  onOpenChange,
  orderId,
  status,
  onSaved,
}: PaymentDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto p-0">
        <DialogHeader className="border-b border-border px-5 py-4 pr-12">
          <DialogTitle>Cargar pago</DialogTitle>
          <DialogDescription>Pedido #{orderId}</DialogDescription>
        </DialogHeader>
        <div className="px-5 py-4">
          <PaymentForm
            key={orderId}
            orderId={orderId}
            status={status}
            onSaved={(notice) => {
              onSaved(notice)
              onOpenChange(false)
            }}
            onCancel={() => onOpenChange(false)}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
