import { roundMoney } from "./calculations"
import type { PaymentRecord } from "./types"

export type CurrencyTotal = {
  currency: string
  amount: number
}

export const groupPaymentsByCurrency = (
  payments: PaymentRecord[] | null | undefined,
): CurrencyTotal[] => {
  const totals = new Map<string, number>()
  for (const payment of payments ?? []) {
    const currency = (payment.currency ?? "").trim().toUpperCase() || "USD"
    totals.set(
      currency,
      roundMoney((totals.get(currency) ?? 0) + Number(payment.total_payment || 0)),
    )
  }
  return [...totals.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => {
      if (a.currency === "USD") return -1
      if (b.currency === "USD") return 1
      return a.currency.localeCompare(b.currency)
    })
}

export const formatAmount = (value: number) =>
  new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(roundMoney(value))

export const formatMoney = (value: number, currency: string) => {
  const normalized = currency.trim().toUpperCase() || "USD"
  try {
    return new Intl.NumberFormat("es-VE", {
      style: "currency",
      currency: normalized,
      minimumFractionDigits: 2,
    }).format(roundMoney(value))
  } catch {
    return `${normalized} ${roundMoney(value).toFixed(2)}`
  }
}

export const formatStoredDate = (value: string | null) => {
  if (!value) return "Sin fecha"
  const date = new Date(value.slice(0, 10).replace(/-/g, "/"))
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date)
}

export const formatStoredDateTime = (value: string | null) => {
  if (!value) return "Sin fecha"
  const date = new Date(value.replace(" ", "T"))
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  zelle: "Zelle",
  card: "Tarjeta",
  pago_movil: "Pago móvil",
  mobile_payment: "Pago móvil",
}

export const paymentMethodLabel = (value: string) => {
  if (!value.trim()) return "Sin método"
  const normalized = value.trim().toLowerCase()
  return (
    PAYMENT_METHOD_LABELS[normalized] ??
    normalized
      .replaceAll("_", " ")
      .replace(/^\w/, (character) => character.toUpperCase())
  )
}
