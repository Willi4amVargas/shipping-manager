import type { Database } from "../../types/database"
import type {
  CustomerOption,
  DbOrderItem,
  OrderRecord,
} from "../orders/types"
import type { StoreOption } from "../stores/types"

export type ShippingRecord = Database["public"]["Tables"]["shipping"]["Row"]
export type ShippingDetailRecord =
  Database["public"]["Tables"]["shipping_details"]["Row"]
export type ShippingStatus =
  Database["public"]["Enums"]["shipping_status"]

export type ShippingOverallStatus = "pending" | "delivered"

export type ShippingListItem = ShippingRecord & {
  details: ShippingDetailRecord[]
  orderCount: number
  overallStatus: ShippingOverallStatus
}

export type ShippingListData = {
  shippings: ShippingListItem[]
  stores: StoreOption[]
  units: string[]
}

export type ShippingDetailData = {
  shipping: ShippingRecord
  details: ShippingDetailRecord[]
  stores: StoreOption[]
  units: string[]
  orderCount: number
  overallStatus: ShippingOverallStatus
}

export type ShippingStoreProduct = {
  item: DbOrderItem
  order: OrderRecord
  customer: CustomerOption | null
}

export type ShippingStoreData = {
  shipping: ShippingRecord
  storeId: string
  storeDescription: string
  products: ShippingStoreProduct[]
}
