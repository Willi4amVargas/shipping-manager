import { hasError, rowsFrom } from "../../lib/data-api"
import { neon } from "../../lib/neon"
import { loadStores } from "../stores/data"
import type { StoreOption } from "../stores/types"
import type {
  CustomerOption,
  DbOrderItem,
  OrderRecord,
} from "../orders/types"
import type {
  ShippingDetailData,
  ShippingDetailRecord,
  ShippingListData,
  ShippingListItem,
  ShippingOverallStatus,
  ShippingRecord,
  ShippingStatus,
  ShippingStoreData,
  ShippingStoreProduct,
} from "./types"

export const SHIPPING_DETAIL_STATUS_OPTIONS: Array<{
  value: ShippingStatus
  label: string
}> = [
  { value: "pending", label: "Pendiente" },
  { value: "shipped", label: "Enviado" },
  { value: "delivered", label: "Entregado" },
]

export const SHIPPING_DETAIL_STATUS_LABELS: Record<ShippingStatus, string> = {
  pending: "Pendiente",
  shipped: "Enviado",
  delivered: "Entregado",
}

export const SHIPPING_OVERALL_STATUS_LABELS: Record<
  ShippingOverallStatus,
  string
> = {
  pending: "Pendiente",
  delivered: "Entregada",
}

const numeric = (value: unknown) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

const normalizeDetail = (
  detail: ShippingDetailRecord,
): ShippingDetailRecord => ({
  ...detail,
  weight: detail.weight == null ? null : numeric(detail.weight),
})

export const getShippingOverallStatus = (
  details: Array<Pick<ShippingDetailRecord, "status">>,
): ShippingOverallStatus =>
  details.length > 0 && details.every((detail) => detail.status === "delivered")
    ? "delivered"
    : "pending"

const parseSettingList = (value: string | undefined) =>
  value
    ?.split(",")
    .map((entry) => entry.trim().toUpperCase())
    .filter(Boolean)
    .filter((entry, index, all) => all.indexOf(entry) === index) ?? []

export const loadWeightUnits = async (): Promise<string[]> => {
  const response = await neon
    .from("settings")
    .select("setting_value")
    .eq("setting_key", "units")
  if (hasError(response)) throw response.error
  const rows = rowsFrom<{ setting_value: string }>(response)
  return parseSettingList(rows[0]?.setting_value)
}

export const loadShippingList = async (): Promise<ShippingListData> => {
  const [shippingResponse, detailsResponse, ordersResponse, stores, units] =
    await Promise.all([
      neon.from("shipping").select("*").order("description", { ascending: true }),
      neon.from("shipping_details").select("*"),
      neon.from("orders").select("shipping_id"),
      loadStores(),
      loadWeightUnits(),
    ])

  if (
    hasError(shippingResponse) ||
    hasError(detailsResponse) ||
    hasError(ordersResponse)
  ) {
    throw new Error("No se pudieron cargar los pedidos.")
  }

  const detailsByShipping = new Map<string, ShippingDetailRecord[]>()
  for (const rawDetail of rowsFrom<ShippingDetailRecord>(detailsResponse)) {
    const detail = normalizeDetail(rawDetail)
    const current = detailsByShipping.get(detail.shipping_id) ?? []
    current.push(detail)
    detailsByShipping.set(detail.shipping_id, current)
  }

  const orderCountByShipping = new Map<string, number>()
  for (const order of rowsFrom<{ shipping_id: string }>(ordersResponse)) {
    orderCountByShipping.set(
      order.shipping_id,
      (orderCountByShipping.get(order.shipping_id) ?? 0) + 1,
    )
  }

  const shippings: ShippingListItem[] = rowsFrom<ShippingRecord>(
    shippingResponse,
  )
    .map((shipping) => {
      const details = detailsByShipping.get(shipping.id) ?? []
      return {
        ...shipping,
        details,
        orderCount: orderCountByShipping.get(shipping.id) ?? 0,
        overallStatus: getShippingOverallStatus(details),
      }
    })
    .sort((a, b) => a.description.localeCompare(b.description))

  return { shippings, stores, units }
}

export const loadShippingById = async (
  shippingId: string,
): Promise<ShippingRecord | null> => {
  const response = await neon
    .from("shipping")
    .select("*")
    .eq("id", shippingId)
  if (hasError(response)) throw response.error
  return rowsFrom<ShippingRecord>(response)[0] ?? null
}

export type ShippingDetailResult =
  | { ok: true; detail: ShippingDetailData }
  | { ok: false; notFound: boolean; message: string }

export const loadShippingDetail = async (
  shippingId: string,
): Promise<ShippingDetailResult> => {
  try {
    const [
      shippingResponse,
      detailsResponse,
      ordersResponse,
      stores,
      units,
    ] = await Promise.all([
      neon.from("shipping").select("*").eq("id", shippingId),
      neon
        .from("shipping_details")
        .select("*")
        .eq("shipping_id", shippingId),
      neon
        .from("orders")
        .select("order_id")
        .eq("shipping_id", shippingId),
      loadStores(),
      loadWeightUnits(),
    ])

    if (
      hasError(shippingResponse) ||
      hasError(detailsResponse) ||
      hasError(ordersResponse)
    ) {
      throw new Error("No se pudo leer el pedido.")
    }

    const shipping = rowsFrom<ShippingRecord>(shippingResponse)[0]
    if (!shipping) {
      return {
        ok: false,
        notFound: true,
        message: "El pedido no existe.",
      }
    }

    const storeNames = new Map(
      stores.map((store) => [store.id, store.description]),
    )
    const details = rowsFrom<ShippingDetailRecord>(detailsResponse)
      .map(normalizeDetail)
      .sort((a, b) =>
        (storeNames.get(a.store) ?? a.store).localeCompare(
          storeNames.get(b.store) ?? b.store,
        ),
      )

    return {
      ok: true,
      detail: {
        shipping,
        details,
        stores,
        units,
        orderCount: rowsFrom<{ order_id: number }>(ordersResponse).length,
        overallStatus: getShippingOverallStatus(details),
      },
    }
  } catch {
    return {
      ok: false,
      notFound: false,
      message: "No se pudo cargar el pedido. Revisa la conexión.",
    }
  }
}

export type ShippingStoreResult =
  | { ok: true; data: ShippingStoreData }
  | { ok: false; notFound: boolean; message: string }

export const loadShippingStoreProducts = async (
  shippingId: string,
  storeId: string,
): Promise<ShippingStoreResult> => {
  try {
    const [shippingResponse, ordersResponse, stores] = await Promise.all([
      neon.from("shipping").select("*").eq("id", shippingId),
      neon
        .from("orders")
        .select("*")
        .eq("shipping_id", shippingId)
        .order("order_date", { ascending: false }),
      loadStores(),
    ])

    if (hasError(shippingResponse) || hasError(ordersResponse)) {
      throw new Error("No se pudieron leer los productos.")
    }

    const shipping = rowsFrom<ShippingRecord>(shippingResponse)[0]
    if (!shipping) {
      return {
        ok: false,
        notFound: true,
        message: "El pedido no existe.",
      }
    }

    const orders = rowsFrom<OrderRecord>(ordersResponse)
    const ordersById = new Map(orders.map((order) => [order.order_id, order]))
    const orderIds = orders.map((order) => order.order_id)

    let rawItems: DbOrderItem[] = []
    if (orderIds.length > 0) {
      const itemsResponse = await neon
        .from("order_items")
        .select("*")
        .eq("store", storeId)
        .in("order_id", orderIds)
      if (hasError(itemsResponse)) throw itemsResponse.error
      rawItems = rowsFrom<DbOrderItem>(itemsResponse)
    }

    const customerIds = [
      ...new Set(
        orders
          .map((order) => order.customer_id)
          .filter((id): id is number => id != null),
      ),
    ]
    let customers: CustomerOption[] = []
    if (customerIds.length > 0) {
      const customersResponse = await neon
        .from("customers")
        .select("customer_id, name, email, phone")
        .in("customer_id", customerIds)
      if (hasError(customersResponse)) throw customersResponse.error
      customers = rowsFrom<CustomerOption>(customersResponse)
    }
    const customersById = new Map(
      customers.map((customer) => [customer.customer_id, customer]),
    )

    const products: ShippingStoreProduct[] = rawItems
      .flatMap((item) => {
        if (item.order_id == null) return []
        const order = ordersById.get(item.order_id)
        if (!order) return []
        return [
          {
            item: {
              ...item,
              quantity: numeric(item.quantity),
              unit_price: numeric(item.unit_price),
              subtotal: numeric(item.subtotal),
            },
            order,
            customer:
              order.customer_id == null
                ? null
                : (customersById.get(order.customer_id) ?? null),
          },
        ]
      })
      .sort((a, b) => {
        const dateOrder = (b.order.order_date ?? "").localeCompare(
          a.order.order_date ?? "",
        )
        return dateOrder !== 0
          ? dateOrder
          : b.order.order_id - a.order.order_id ||
              b.item.item_id - a.item.item_id
      })

    const store = stores.find((entry) => entry.id === storeId)
    return {
      ok: true,
      data: {
        shipping,
        storeId,
        storeDescription: store?.description ?? storeId,
        products,
      },
    }
  } catch {
    return {
      ok: false,
      notFound: false,
      message: "No se pudieron cargar los productos. Revisa la conexión.",
    }
  }
}

export const createShipping = async (
  description: string,
): Promise<ShippingRecord> => {
  const trimmed = description.trim()
  if (!trimmed) {
    throw new Error("Escribe una descripción para el pedido.")
  }

  const response = await neon
    .from("shipping")
    .insert({ description: trimmed })
    .select("id, description")
  if (hasError(response)) throw response.error
  const rows = rowsFrom<ShippingRecord>(response)
  if (rows.length !== 1) {
    throw new Error("El pedido se creó sin devolver su identificador.")
  }
  return rows[0]
}

export const loadStoreIdsWithProducts = async (
  shippingId: string,
): Promise<Set<string>> => {
  const ordersResponse = await neon
    .from("orders")
    .select("order_id")
    .eq("shipping_id", shippingId)
  if (hasError(ordersResponse)) {
    throw new Error("No se pudieron leer las órdenes del pedido.")
  }
  const orderIds = rowsFrom<{ order_id: number }>(ordersResponse).map(
    (order) => order.order_id,
  )
  if (orderIds.length === 0) return new Set()

  const itemsResponse = await neon
    .from("order_items")
    .select("store")
    .in("order_id", orderIds)
  if (hasError(itemsResponse)) {
    throw new Error("No se pudieron leer los productos del pedido.")
  }
  return new Set(
    rowsFrom<{ store: string | null }>(itemsResponse).flatMap((item) =>
      item.store ? [item.store] : [],
    ),
  )
}

export type ShippingDetailUpdate = {
  id: string
  status: ShippingStatus
  delivery_start_date: string | null
  delivery_end_date: string | null
  weight: number | null
  unit: string | null
}

export type UpdateShippingInput = {
  shippingId: string
  description: string
  details: ShippingDetailUpdate[]
  deleteDetailIds?: string[]
}

export type UpdateShippingResult =
  | { ok: true }
  | {
      ok: false
      reason: "invalid" | "load-failed" | "products-assigned" | "write-failed"
      blockedStoreIds?: string[]
      rollbackFailed?: boolean
    }

const restoreShippingSnapshot = async (
  shipping: ShippingRecord,
  changedDetailIds: Set<string>,
  originalDetails: ShippingDetailRecord[],
  deletedDetails: ShippingDetailRecord[],
) => {
  let restored = true

  for (const detail of originalDetails) {
    if (!changedDetailIds.has(detail.id)) continue
    try {
      const response = await neon
        .from("shipping_details")
        .update({
          status: detail.status,
          delivery_start_date: detail.delivery_start_date,
          delivery_end_date: detail.delivery_end_date,
          weight: detail.weight,
          unit: detail.unit,
        })
        .eq("id", detail.id)
        .eq("shipping_id", shipping.id)
        .select("id")
      if (hasError(response) || rowsFrom(response).length !== 1) {
        restored = false
      }
    } catch {
      restored = false
    }
  }

  for (const detail of deletedDetails) {
    try {
      const response = await neon
        .from("shipping_details")
        .insert({
          id: detail.id,
          shipping_id: detail.shipping_id,
          store: detail.store,
          status: detail.status,
          delivery_start_date: detail.delivery_start_date,
          delivery_end_date: detail.delivery_end_date,
          weight: detail.weight,
          unit: detail.unit,
        })
        .select("id")
      if (hasError(response) || rowsFrom(response).length !== 1) {
        restored = false
      }
    } catch {
      restored = false
    }
  }

  try {
    const response = await neon
      .from("shipping")
      .update({ description: shipping.description })
      .eq("id", shipping.id)
      .select("id")
    if (hasError(response) || rowsFrom(response).length !== 1) {
      restored = false
    }
  } catch {
    restored = false
  }

  return restored
}

export const updateShippingWithDetails = async ({
  shippingId,
  description,
  details,
  deleteDetailIds = [],
}: UpdateShippingInput): Promise<UpdateShippingResult> => {
  const trimmedDescription = description.trim()
  if (!trimmedDescription) {
    return { ok: false, reason: "invalid" }
  }

  const [shippingResponse, detailsResponse] = await Promise.all([
    neon.from("shipping").select("*").eq("id", shippingId),
    neon
      .from("shipping_details")
      .select("*")
      .eq("shipping_id", shippingId),
  ])

  if (hasError(shippingResponse) || hasError(detailsResponse)) {
    return { ok: false, reason: "load-failed" }
  }

  const originalShipping = rowsFrom<ShippingRecord>(shippingResponse)[0]
  const originalDetails = rowsFrom<ShippingDetailRecord>(detailsResponse)
  if (!originalShipping) {
    return { ok: false, reason: "invalid" }
  }

  const deleteIdSet = new Set(deleteDetailIds)
  const detailsToDelete = originalDetails.filter((detail) =>
    deleteIdSet.has(detail.id),
  )

  if (detailsToDelete.length > 0) {
    let storeIdsWithProducts: Set<string>
    try {
      storeIdsWithProducts = await loadStoreIdsWithProducts(shippingId)
    } catch {
      return { ok: false, reason: "load-failed" }
    }
    const blockedStoreIds = [
      ...new Set(
        detailsToDelete
          .map((detail) => detail.store)
          .filter((store) => storeIdsWithProducts.has(store)),
      ),
    ]
    if (blockedStoreIds.length > 0) {
      return { ok: false, reason: "products-assigned", blockedStoreIds }
    }
  }

  const changedDetailIds = new Set<string>()
  const deletedDetails: ShippingDetailRecord[] = []

  try {
    if (originalShipping.description !== trimmedDescription) {
      const response = await neon
        .from("shipping")
        .update({ description: trimmedDescription })
        .eq("id", shippingId)
        .select("id")
      if (hasError(response) || rowsFrom(response).length !== 1) {
        throw new Error("No se pudo actualizar el pedido.")
      }
    }

    for (const detail of details) {
      const response = await neon
        .from("shipping_details")
        .update({
          status: detail.status,
          delivery_start_date: detail.delivery_start_date,
          delivery_end_date: detail.delivery_end_date,
          weight: detail.weight,
          unit: detail.unit,
        })
        .eq("id", detail.id)
        .eq("shipping_id", shippingId)
        .select("id")
      if (hasError(response) || rowsFrom(response).length !== 1) {
        throw new Error("No se pudo actualizar una tienda.")
      }
      changedDetailIds.add(detail.id)
    }

    for (const detail of detailsToDelete) {
      const response = await neon
        .from("shipping_details")
        .delete()
        .eq("id", detail.id)
        .eq("shipping_id", shippingId)
        .select("id")
      if (hasError(response) || rowsFrom(response).length !== 1) {
        throw new Error("No se pudo eliminar una tienda.")
      }
      deletedDetails.push(detail)
    }

    return { ok: true }
  } catch {
    const restored = await restoreShippingSnapshot(
      originalShipping,
      changedDetailIds,
      originalDetails,
      deletedDetails,
    )
    return { ok: false, reason: "write-failed", rollbackFailed: !restored }
  }
}

export type EnsureShippingDetailsResult =
  | { ok: true; created: ShippingDetailRecord[] }
  | { ok: false; created: ShippingDetailRecord[] }

export const ensureShippingDetails = async (
  shippingId: string,
  storeIds: string[],
): Promise<EnsureShippingDetailsResult> => {
  const uniqueStoreIds = [
    ...new Set(storeIds.filter((storeId) => Boolean(storeId))),
  ]
  if (uniqueStoreIds.length === 0) {
    return { ok: true, created: [] }
  }

  const existingResponse = await neon
    .from("shipping_details")
    .select("id, store")
    .eq("shipping_id", shippingId)
  if (hasError(existingResponse)) {
    return { ok: false, created: [] }
  }

  const existingStores = new Set(
    rowsFrom<{ id: string; store: string }>(existingResponse).map(
      (row) => row.store,
    ),
  )
  const missingStoreIds = uniqueStoreIds.filter(
    (storeId) => !existingStores.has(storeId),
  )
  if (missingStoreIds.length === 0) {
    return { ok: true, created: [] }
  }

  const insertResponse = await neon
    .from("shipping_details")
    .insert(
      missingStoreIds.map((storeId) => ({
        shipping_id: shippingId,
        store: storeId,
        status: "pending" as const,
      })),
    )
    .select("*")
  const created = rowsFrom<ShippingDetailRecord>(insertResponse)
  if (hasError(insertResponse) || created.length !== missingStoreIds.length) {
    return { ok: false, created }
  }
  return { ok: true, created }
}

export const deleteShippingDetailsByIds = async (
  detailIds: string[],
): Promise<boolean> => {
  if (detailIds.length === 0) return true
  try {
    const response = await neon
      .from("shipping_details")
      .delete()
      .in("id", detailIds)
      .select("id")
    return !hasError(response) && rowsFrom(response).length === detailIds.length
  } catch {
    return false
  }
}

export const storeName = (stores: StoreOption[], storeId: string) =>
  stores.find((store) => store.id === storeId)?.description ?? storeId

export const formatShippingWeight = (
  weight: number | null,
  unit: string | null,
) => {
  if (weight == null) return "Sin peso"
  const formatted = new Intl.NumberFormat("es-VE", {
    maximumFractionDigits: 3,
  }).format(weight)
  return unit ? `${formatted} ${unit}` : formatted
}
