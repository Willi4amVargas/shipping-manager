export const DEFAULT_SHOP_NAME = "CrossBorder Hub"

export const APPEARANCE_STORAGE_KEY = "shipping-manager:appearance:v1"

export const normalizeShopName = (value: unknown) =>
  typeof value === "string" && value.trim()
    ? value.trim()
    : DEFAULT_SHOP_NAME
