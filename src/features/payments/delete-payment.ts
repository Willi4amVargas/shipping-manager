import { neon } from "../../lib/neon"
import { hasError, rowsFrom } from "../orders/data"
import type { OrderStatus } from "../orders/types"

type OrderStatusResult =
  | { ok: true }
  | { ok: false; message: string }

const synchronizeOrderStatus = async (
  orderId: number,
  remainingPayments: number,
  status: OrderStatus | null,
): Promise<OrderStatusResult> => {
  if (remainingPayments === 0 && status === "partially_paid") {
    const response = await neon
      .from("orders")
      .update({ status: "pending" })
      .eq("order_id", orderId)
      .select("order_id")
    if (hasError(response)) {
      return { ok: false, message: "El abono se eliminó, pero el estado no se pudo actualizar." }
    }
    return { ok: true }
  }

  if (remainingPayments >= 1 && status === "pending") {
    const response = await neon
      .from("orders")
      .update({ status: "partially_paid" })
      .eq("order_id", orderId)
      .select("order_id")
    if (hasError(response)) {
      return { ok: false, message: "El abono se guardó, pero el estado no se pudo actualizar." }
    }
    return { ok: true }
  }

  return { ok: true }
}

export const deletePayment = async ({
  paymentId,
  orderId,
  status,
  remainingPayments,
}: {
  paymentId: number
  orderId: number
  status: OrderStatus | null
  remainingPayments: number
}) => {
  const response = await neon
    .from("payments")
    .delete()
    .eq("payment_id", paymentId)
    .select("payment_id")

  if (hasError(response) || rowsFrom(response).length !== 1) {
    throw new Error("No se pudo eliminar el abono.")
  }

  await synchronizeOrderStatus(orderId, remainingPayments - 1, status)
}
export const updatePayment = async ({
  paymentId,
  orderId,
  status,
  date,
  currency,
  method,
  reference,
  total,
}: {
  paymentId: number
  orderId: number
  status: OrderStatus | null
  date: string
  currency: string
  method: string
  reference: string | null
  total: number
}) => {
  const response = await neon
    .from("payments")
    .update({
      payment_date: date,
      currency,
      payment_method: method.trim(),
      reference_number: reference ?? null,
      total_payment: total,
    })
    .eq("payment_id", paymentId)
    .select("payment_id")

  if (hasError(response) || rowsFrom(response).length !== 1) {
    throw new Error("No se pudo actualizar el abono.")
  }

  if (status === "pending") {
    const statusResult = await synchronizeOrderStatus(orderId, 1, status)
    if (!statusResult.ok) {
      throw new Error(statusResult.message)
    }
  }
}
