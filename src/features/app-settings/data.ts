import { hasError, rowsFrom } from "../../lib/data-api"
import { neon } from "../../lib/neon"
import { normalizeHex } from "../../lib/color"
import { normalizeShopName } from "./defaults"
import type { AppearanceSettings } from "./storage"
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
} from "./theme"

type SettingRow = {
  setting_key: string
  setting_value: string
}

export const loadAppearanceSettings =
  async (): Promise<AppearanceSettings> => {
    const response = await neon
      .from("settings")
      .select("*")
      .in("setting_key", ["shop_name", "primary_color", "secondary_color"])
    if (hasError(response)) throw response.error

    const rows = rowsFrom<SettingRow>(response)
    const getValue = (key: string) =>
      rows.find((row) => row.setting_key === key)?.setting_value

    return {
      shopName: normalizeShopName(getValue("shop_name")),
      primaryColor:
        normalizeHex(getValue("primary_color")) ?? DEFAULT_PRIMARY_COLOR,
      secondaryColor:
        normalizeHex(getValue("secondary_color")) ?? DEFAULT_SECONDARY_COLOR,
    }
  }
