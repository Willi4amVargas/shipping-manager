import { normalizeHex } from "../../lib/color"
import {
  APPEARANCE_STORAGE_KEY,
  DEFAULT_SHOP_NAME,
  normalizeShopName,
} from "./defaults"
import {
  buildThemePalettes,
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  THEME_VARIABLES,
  validateThemePalette,
  type ThemeMode,
  type ThemePalette,
  type ThemePalettes,
} from "./theme"

export type AppearanceSettings = {
  shopName: string
  primaryColor: string
  secondaryColor: string
}

export type StoredAppearance = AppearanceSettings & {
  version: 1
  mode: ThemeMode
  themes: ThemePalettes
}

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  shopName: DEFAULT_SHOP_NAME,
  primaryColor: DEFAULT_PRIMARY_COLOR,
  secondaryColor: DEFAULT_SECONDARY_COLOR,
}

export const buildStoredAppearance = (
  settings: AppearanceSettings,
  mode: ThemeMode,
): StoredAppearance => {
  const shopName = normalizeShopName(settings.shopName)
  const primaryColor = normalizeHex(settings.primaryColor) ?? DEFAULT_PRIMARY_COLOR
  const secondaryColor =
    normalizeHex(settings.secondaryColor) ?? DEFAULT_SECONDARY_COLOR

  return {
    version: 1,
    shopName,
    primaryColor,
    secondaryColor,
    mode,
    themes: buildThemePalettes(primaryColor, secondaryColor),
  }
}

const isThemePalette = (value: unknown): value is ThemePalette => {
  if (!value || typeof value !== "object") return false
  const palette = value as Record<string, unknown>
  return THEME_VARIABLES.every((variable) => {
    const color = palette[variable]
    return typeof color === "string" && normalizeHex(color) !== null
  })
}

const isStoredAppearance = (value: unknown): value is StoredAppearance => {
  if (!value || typeof value !== "object") return false
  const data = value as Record<string, unknown>
  if (data.version !== 1) return false
  if (typeof data.shopName !== "string" || !data.shopName.trim()) return false
  const primaryColor = normalizeHex(data.primaryColor)
  const secondaryColor = normalizeHex(data.secondaryColor)
  if (primaryColor === null || secondaryColor === null) return false
  if (data.mode !== "light" && data.mode !== "dark") return false
  if (!data.themes || typeof data.themes !== "object") return false
  const themes = data.themes as Record<string, unknown>
  const light = themes.light
  const dark = themes.dark
  if (!isThemePalette(light) || !isThemePalette(dark)) return false
  const stored = { light, dark }

  const expected = buildThemePalettes(primaryColor, secondaryColor)
  return (["light", "dark"] as const).every(
    (mode) =>
      validateThemePalette(expected[mode]) &&
      THEME_VARIABLES.every(
        (variable) =>
          stored[mode][variable] === expected[mode][variable],
      ),
  )
}

const AUTH_THEME_STORAGE_KEY = "theme"

export const readStoredAppearance = (): StoredAppearance | null => {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isStoredAppearance(parsed) ? parsed : null
  } catch {
    return null
  }
}

export const writeStoredAppearance = (appearance: StoredAppearance) => {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(
      APPEARANCE_STORAGE_KEY,
      JSON.stringify(appearance),
    )
  } catch {
    // Sin almacenamiento local la apariencia sigue funcionando en memoria.
  }
}

export const syncAuthThemeStorage = (mode: ThemeMode) => {
  if (typeof window === "undefined") return
  try {
    // NeonAuthUIProvider envuelve la app en next-themes, que controla la clase
    // .dark usando su propia clave. Se mantiene alineada con nuestro modo.
    window.localStorage.setItem(AUTH_THEME_STORAGE_KEY, mode)
  } catch {
    // Sin almacenamiento local next-themes usa el defaultTheme que le pasamos.
  }
}

export const applyAppearance = (appearance: StoredAppearance) => {
  if (typeof document === "undefined") return
  const root = document.documentElement
  const palette = appearance.themes[appearance.mode]

  root.classList.toggle("dark", appearance.mode === "dark")
  root.style.setProperty("color-scheme", appearance.mode)
  for (const variable of THEME_VARIABLES) {
    root.style.setProperty(variable, palette[variable])
  }
  document.title = appearance.shopName
}

export const initialAppearance = (): StoredAppearance =>
  readStoredAppearance() ??
  buildStoredAppearance(DEFAULT_APPEARANCE_SETTINGS, "light")
