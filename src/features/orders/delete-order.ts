import { neon } from "../../lib/neon"
import { hasError, rowsFrom } from "./data"
import type { PaymentRecord } from "./types"

export const deleteOrder = async (orderId: number) => {
  const paymentsResponse = await neon
    .from("payments")
    .select("*")
    .eq("order_id", orderId)
  if (hasError(paymentsResponse)) {
    throw new Error("No se pudieron leer los abonos del pedido.")
  }
  const payments = rowsFrom<PaymentRecord>(paymentsResponse)

  const deletePaymentsResponse = await neon
    .from("payments")
    .delete()
    .eq("order_id", orderId)
    .select("payment_id")
  if (
    hasError(deletePaymentsResponse) ||
    rowsFrom(deletePaymentsResponse).length !== payments.length
  ) {
    throw new Error("No se pudieron eliminar todos los abonos del pedido.")
  }

  const deleteOrderResponse = await neon
    .from("orders")
    .delete()
    .eq("order_id", orderId)
    .select("order_id")
  if (
    hasError(deleteOrderResponse) ||
    rowsFrom(deleteOrderResponse).length !== 1
  ) {
    if (payments.length > 0) {
      const restoreResponse = await neon
        .from("payments")
        .insert(
          payments.map((payment) => ({
            order_id: payment.order_id,
            payment_date: payment.payment_date,
            currency: payment.currency,
            payment_method: payment.payment_method,
            reference_number: payment.reference_number,
            total_payment: payment.total_payment,
          })),
        )
        .select("payment_id")
      if (
        hasError(restoreResponse) ||
        rowsFrom(restoreResponse).length !== payments.length
      ) {
        throw new Error(
          "No se pudo eliminar el pedido y tampoco restaurar sus abonos. Revisa el historial antes de continuar.",
        )
      }
      throw new Error(
        "No se pudo eliminar el pedido. Sus abonos fueron restaurados.",
      )
    }
    throw new Error("No se pudo eliminar el pedido.")
  }
}
