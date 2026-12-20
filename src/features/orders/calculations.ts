import type { OrderItemDraft, OrderTotals } from "./types"

export const roundMoney = (value: number) => {
  const numeric = Number(value)
  const safeValue = Number.isFinite(numeric) ? numeric : 0
  return Math.round((safeValue + Number.EPSILON) * 100) / 100
}

export const parseDecimal = (value: string) => {
  const normalized = value.trim().replace(",", ".")
  if (!normalized) return Number.NaN
  return Number(normalized)
}

export const isValidPrice = (value: string) => {
  const price = parseDecimal(value)
  return Number.isFinite(price) && price > 0
}

export const itemSubtotal = (
  item: Pick<OrderItemDraft, "quantity" | "unit_price">,
) => {
  const unitPrice = parseDecimal(item.unit_price)
  const safeUnitPrice = Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0
  return roundMoney(item.quantity * safeUnitPrice)
}

export const calculateOrderTotals = (
  items: OrderItemDraft[],
  discountPercent: number,
  shippingPerProduct: number,
): OrderTotals => {
  const productsTotal = items.reduce((sum, item) => sum + item.quantity, 0)
  const merchandiseTotal = roundMoney(
    items.reduce((sum, item) => sum + itemSubtotal(item), 0),
  )
  const totalCommission = roundMoney(productsTotal * shippingPerProduct)
  const discountAmount = roundMoney(
    ((merchandiseTotal + totalCommission) * discountPercent) / 100,
  )
  const grandTotal = roundMoney(
    merchandiseTotal + totalCommission - discountAmount,
  )

  return {
    productsTotal,
    merchandiseTotal,
    totalCommission,
    discountAmount,
    grandTotal,
  }
}

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat("es-VE", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(roundMoney(value))

export const toDateInputValue = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const getDiscountState = (value: string) => {
  const discount = parseDecimal(value)
  const hasValue = value.trim() !== ""
  const valid =
    hasValue && Number.isFinite(discount) && discount >= 0 && discount <= 100
  return { discount, hasValue, valid, safeValue: valid ? discount : 0 }
}
