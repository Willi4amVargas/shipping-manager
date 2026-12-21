import { hasError, rowsFrom } from "../../lib/data-api"
import { neon } from "../../lib/neon"
import type {
  ShippingDetailRecord,
  ShippingRecord,
} from "../shipping/types"
import { DEFAULT_SHOP_NAME } from "../app-settings/defaults"
import { DEFAULT_STATEMENT_MESSAGE } from "./message"

type SettingRow = {
  setting_key: string
  setting_value: string
}

export type StatementSettings = {
  message: string
  shopName: string
}

export type StatementShippingContext = {
  shipping: ShippingRecord
  details: ShippingDetailRecord[]
}

export const loadStatementSettings = async (): Promise<StatementSettings> => {
  const response = await neon
    .from("settings")
    .select("*")
    .in("setting_key", ["message", "shop_name"])
  if (hasError(response)) throw response.error

  const rows = rowsFrom<SettingRow>(response)
  const message = rows.find((row) => row.setting_key === "message")
    ?.setting_value
  const shopName = rows.find((row) => row.setting_key === "shop_name")
    ?.setting_value

  return {
    message: message?.trim() ? message : DEFAULT_STATEMENT_MESSAGE,
    shopName: shopName?.trim() ? shopName : DEFAULT_SHOP_NAME,
  }
}

export const loadStatementShippingContexts = async (
  shippingIds: string[],
): Promise<StatementShippingContext[]> => {
  const ids = [...new Set(shippingIds.filter(Boolean))]
  if (ids.length === 0) return []

  const [shippingResponse, detailsResponse] = await Promise.all([
    neon.from("shipping").select("*").in("id", ids),
    neon
      .from("shipping_details")
      .select("*")
      .in("shipping_id", ids),
  ])

  if (hasError(shippingResponse) || hasError(detailsResponse)) {
    throw new Error("No se pudieron cargar los pedidos del estado de cuenta.")
  }

  const detailsByShipping = new Map<string, ShippingDetailRecord[]>()
  for (const detail of rowsFrom<ShippingDetailRecord>(detailsResponse)) {
    const current = detailsByShipping.get(detail.shipping_id) ?? []
    current.push(detail)
    detailsByShipping.set(detail.shipping_id, current)
  }

  return rowsFrom<ShippingRecord>(shippingResponse)
    .map((shipping) => ({
      shipping,
      details: detailsByShipping.get(shipping.id) ?? [],
    }))
    .sort((a, b) => a.shipping.description.localeCompare(b.shipping.description))
}
