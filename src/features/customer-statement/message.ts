import { formatCurrency } from "../orders/calculations"
import { formatAmount, paymentMethodLabel } from "../orders/payments"
import type {
  DbOrderItem,
  OrderRecord,
  PaymentRecord,
} from "../orders/types"
import type {
  ShippingDetailRecord,
  ShippingRecord,
} from "../shipping/types"
import type { StoreOption } from "../stores/types"

export const DEFAULT_STATEMENT_MESSAGE = `[nombre_tienda]

Hola, [cliente]. Este es el estado de cuenta de tu pedido [nombre_pedido].

Productos:
[productos]

Total del pedido: [total]

Abonos:
[abonos]

Fechas estimadas de entrega:
[fecha_envio]`

export const DEFAULT_SHOP_NAME = "CrossBorder Hub"

export const STATEMENT_PLACEHOLDERS = [
  {
    token: "[cliente]",
    description: "Nombre del cliente.",
    example: "Nombre del cliente",
  },
  {
    token: "[nombre_pedido]",
    description: "Descripción del pedido seleccionado.",
    example: "Pedido de diciembre",
  },
  {
    token: "[productos]",
    description: "Productos del cliente, numerados y con su tienda.",
    example: "1. Camisa (SHEIN)\n2. Pantalón (TEMU)",
  },
  {
    token: "[total]",
    description:
      "Suma de los totales de las órdenes activas del pedido. No descuenta abonos.",
    example: "120,00 US$",
  },
  {
    token: "[abonos]",
    description:
      "Abonos de las órdenes activas, con monto, moneda, método y fecha.",
    example: "- 20,00 USD (Zelle) 12-15-2026",
  },
  {
    token: "[fecha_envio]",
    description:
      "Rango aproximado de entrega por cada tienda usada en el pedido.",
    example: "SHEIN desde 12-15-2026 hasta 12-20-2026",
  },
  {
    token: "[nombre_tienda]",
    description: "Nombre del negocio configurado en Ajustes.",
    example: "Mi tienda",
  },
] as const

export type StatementOrder = Pick<
  OrderRecord,
  "order_id" | "order_date" | "grand_total"
> & {
  order_items?: DbOrderItem[] | null
  payments?: PaymentRecord[] | null
}

export type RenderCustomerStatementInput = {
  template: string
  customerName: string
  shopName: string
  shipping: Pick<ShippingRecord, "id" | "description">
  orders: StatementOrder[]
  details: ShippingDetailRecord[]
  stores: StoreOption[]
}

const numeric = (value: unknown) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export const formatStatementDate = (value: string | null | undefined) => {
  if (!value) return null
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return value
  return `${match[2]}-${match[3]}-${match[1]}`
}

const storeLabel = (stores: StoreOption[], storeId: string | null) => {
  if (!storeId) return ""
  return stores.find((store) => store.id === storeId)?.description ?? storeId
}

const sortOrders = (orders: StatementOrder[]) =>
  [...orders].sort((a, b) => {
    const dateOrder = (a.order_date ?? "").localeCompare(b.order_date ?? "")
    return dateOrder !== 0 ? dateOrder : a.order_id - b.order_id
  })

const buildProducts = (orders: StatementOrder[], stores: StoreOption[]) => {
  const items = sortOrders(orders).flatMap((order) =>
    [...(order.order_items ?? [])].sort((a, b) => a.item_id - b.item_id),
  )

  if (items.length === 0) return "Sin productos registrados."

  return items
    .map((item, index) => {
      const description = item.description?.trim() || "Sin descripción"
      const store = storeLabel(stores, item.store)
      return `${index + 1}. ${description}${store ? ` (${store})` : ""}`
    })
    .join("\n")
}

const buildPayments = (orders: StatementOrder[]) => {
  const payments = orders
    .flatMap((order) => order.payments ?? [])
    .sort((a, b) =>
      (a.payment_date ?? "9999").localeCompare(b.payment_date ?? "9999"),
    )

  if (payments.length === 0) return "Sin abonos registrados."

  return payments
    .map((payment) => {
      const currency = payment.currency?.trim().toUpperCase() || "USD"
      const method = payment.payment_method?.trim()
      const methodText = method ? ` (${paymentMethodLabel(method)})` : ""
      const date = formatStatementDate(payment.payment_date) ?? "sin fecha"
      return `- ${formatAmount(payment.total_payment)} ${currency}${methodText} ${date}`
    })
    .join("\n")
}

const buildDeliveryDates = (
  orders: StatementOrder[],
  details: ShippingDetailRecord[],
  stores: StoreOption[],
) => {
  const storeIds = [
    ...new Set(
      sortOrders(orders).flatMap((order) =>
        (order.order_items ?? []).flatMap((item) =>
          item.store ? [item.store] : [],
        ),
      ),
    ),
  ].sort((a, b) =>
    storeLabel(stores, a).localeCompare(storeLabel(stores, b)),
  )

  if (storeIds.length === 0) return "Sin fechas estimadas."

  return storeIds
    .map((storeId) => {
      const name = storeLabel(stores, storeId)
      const detail = details.find((row) => row.store === storeId)
      const start = formatStatementDate(detail?.delivery_start_date)
      const end = formatStatementDate(detail?.delivery_end_date)

      if (start && end) return `${name} desde ${start} hasta ${end}`
      if (start) return `${name} desde ${start}`
      if (end) return `${name} hasta ${end}`
      return `${name} sin fecha estimada`
    })
    .join("\n")
}

export const renderCustomerStatement = ({
  template,
  customerName,
  shopName,
  shipping,
  orders,
  details,
  stores,
}: RenderCustomerStatementInput) => {
  const total = orders.reduce(
    (sum, order) => sum + numeric(order.grand_total),
    0,
  )

  const replacements: Record<string, string> = {
    "[cliente]": customerName,
    "[nombre_pedido]": shipping.description,
    "[productos]": buildProducts(orders, stores),
    "[total]": formatCurrency(total),
    "[abonos]": buildPayments(orders),
    "[fecha_envio]": buildDeliveryDates(orders, details, stores),
    "[nombre_tienda]": shopName,
  }

  return template
    .replace(
      /\[(cliente|nombre_pedido|productos|total|abonos|fecha_envio|nombre_tienda)\]/g,
      (token) => replacements[token] ?? token,
    )
    .trim()
}
