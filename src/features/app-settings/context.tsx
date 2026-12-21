import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { useTheme } from "@neondatabase/neon-js/auth/react/ui"
import { neon } from "../../lib/neon"
import { loadAppearanceSettings } from "./data"
import {
  applyAppearance,
  buildStoredAppearance,
  initialAppearance,
  syncAuthThemeStorage,
  writeStoredAppearance,
  type AppearanceSettings,
  type StoredAppearance,
} from "./storage"
import type { ThemeMode, ThemePalettes } from "./theme"

type AppSettingsContextValue = {
  shopName: string
  primaryColor: string
  secondaryColor: string
  mode: ThemeMode
  themes: ThemePalettes
  toggleMode: () => void
  applySettings: (settings: AppearanceSettings) => void
}

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null)

export const AppSettingsProvider = ({ children }: { children: ReactNode }) => {
  const [appearance, setAppearance] =
    useState<StoredAppearance>(initialAppearance)
  const { data: session } = neon.auth.useSession()
  const userId = session?.user?.id ?? null
  const { setTheme } = useTheme()

  useLayoutEffect(() => {
    applyAppearance(appearance)
  }, [appearance])

  useEffect(() => {
    setTheme(appearance.mode)
    syncAuthThemeStorage(appearance.mode)
    writeStoredAppearance(appearance)
  }, [appearance, setTheme])

  useEffect(() => {
    if (!userId) return
    let cancelled = false

    void loadAppearanceSettings()
      .then((settings) => {
        if (cancelled) return
        setAppearance((current) =>
          buildStoredAppearance(settings, current.mode),
        )
      })
      .catch(() => {
        // La base de datos no respondió: se conserva la apariencia en caché.
      })

    return () => {
      cancelled = true
    }
  }, [userId])

  const toggleMode = useCallback(() => {
    setAppearance((current) => ({
      ...current,
      mode: current.mode === "light" ? "dark" : "light",
    }))
  }, [])

  const applySettings = useCallback((settings: AppearanceSettings) => {
    setAppearance((current) => buildStoredAppearance(settings, current.mode))
  }, [])

  const value = useMemo<AppSettingsContextValue>(
    () => ({
      shopName: appearance.shopName,
      primaryColor: appearance.primaryColor,
      secondaryColor: appearance.secondaryColor,
      mode: appearance.mode,
      themes: appearance.themes,
      toggleMode,
      applySettings,
    }),
    [appearance, toggleMode, applySettings],
  )

  return (
    <AppSettingsContext.Provider value={value}>
      {children}
    </AppSettingsContext.Provider>
  )
}

export const useAppSettings = () => {
  const context = useContext(AppSettingsContext)
  if (!context) {
    throw new Error("useAppSettings debe usarse dentro de AppSettingsProvider.")
  }
  return context
}
