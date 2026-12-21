import {
  blendHex,
  clamp,
  contrastRatio,
  hexToHsl,
  hslToHex,
  normalizeHex,
  type Hsl,
} from "../../lib/color"

export type ThemeMode = "light" | "dark"

export const THEME_VARIABLES = [
  "--background",
  "--foreground",
  "--card",
  "--card-foreground",
  "--popover",
  "--popover-foreground",
  "--primary",
  "--primary-foreground",
  "--secondary",
  "--secondary-foreground",
  "--muted",
  "--muted-foreground",
  "--accent",
  "--accent-foreground",
  "--destructive",
  "--border",
  "--input",
  "--ring",
  "--chart-1",
  "--chart-2",
  "--chart-3",
  "--chart-4",
  "--chart-5",
  "--sidebar",
  "--sidebar-foreground",
  "--sidebar-primary",
  "--sidebar-primary-foreground",
  "--sidebar-accent",
  "--sidebar-accent-foreground",
  "--sidebar-border",
  "--sidebar-ring",
] as const

export type ThemeVariable = (typeof THEME_VARIABLES)[number]
export type ThemePalette = Record<ThemeVariable, string>
export type ThemePalettes = { light: ThemePalette; dark: ThemePalette }

export const DEFAULT_PRIMARY_COLOR = "#A2436A"
export const DEFAULT_SECONDARY_COLOR = "#F5DDE4"

const MIN_CONTRAST = 4.6

const hsl = (color: Hsl) => hslToHex(color)

const passesContrast = (foreground: string, backgrounds: string[]) =>
  backgrounds.every(
    (background) => contrastRatio(foreground, background) >= MIN_CONTRAST,
  )

const ensureContrastTone = (
  start: Hsl,
  backgrounds: string[],
  direction: "darker" | "lighter",
) => {
  const initial = hsl(start)
  if (passesContrast(initial, backgrounds)) return initial

  for (let step = 1; step <= 200; step += 1) {
    const lightness =
      direction === "darker"
        ? Math.max(0, start.l - step * 0.5)
        : Math.min(100, start.l + step * 0.5)
    const candidate = hsl({ ...start, l: lightness })
    if (passesContrast(candidate, backgrounds)) return candidate
  }

  return direction === "darker" ? "#000000" : "#FFFFFF"
}

const pickPrimary = (
  rawHex: string,
  seed: Hsl,
  mode: ThemeMode,
  backgrounds: string[],
) => {
  const lightForeground = "#FFFFFF"
  const darkForeground = hsl({
    h: seed.h,
    s: clamp(seed.s * 0.3, 0, 20),
    l: 13,
  })

  const evaluate = (candidate: string) => {
    if (!passesContrast(candidate, backgrounds)) return null
    const lightRatio = contrastRatio(candidate, lightForeground)
    const darkRatio = contrastRatio(candidate, darkForeground)
    if (lightRatio >= darkRatio && lightRatio >= MIN_CONTRAST) {
      return lightForeground
    }
    if (darkRatio >= MIN_CONTRAST) return darkForeground
    return null
  }

  const rawForeground = evaluate(rawHex)
  if (rawForeground) return { primary: rawHex, foreground: rawForeground }

  const direction = mode === "light" ? -1 : 1
  for (let step = 1; step <= 200; step += 1) {
    const lightness = seed.l + direction * step * 0.5
    if (lightness < 0 || lightness > 100) break
    const candidate = hsl({ ...seed, l: lightness })
    const foreground = evaluate(candidate)
    if (foreground) return { primary: candidate, foreground }
  }

  return mode === "light"
    ? { primary: "#000000", foreground: lightForeground }
    : { primary: "#FFFFFF", foreground: darkForeground }
}

const findDestructive = (
  start: Hsl,
  baseBackgrounds: string[],
  direction: "darker" | "lighter",
) => {
  const evaluate = (candidate: string) => {
    if (!passesContrast(candidate, baseBackgrounds)) return false
    const tinted = baseBackgrounds.map((background) =>
      blendHex(background, candidate, 0.1),
    )
    return passesContrast(candidate, tinted)
  }

  const initial = hsl(start)
  if (evaluate(initial)) return initial

  for (let step = 1; step <= 200; step += 1) {
    const lightness =
      direction === "darker"
        ? Math.max(0, start.l - step * 0.5)
        : Math.min(100, start.l + step * 0.5)
    const candidate = hsl({ ...start, l: lightness })
    if (evaluate(candidate)) return candidate
  }

  return direction === "darker" ? "#000000" : "#FFFFFF"
}

const buildLightPalette = (
  primaryHex: string,
  secondaryHex: string,
): ThemePalette => {
  const primarySeed = hexToHsl(primaryHex)
  const secondarySeed = hexToHsl(secondaryHex)
  const h = secondarySeed.h
  const sat = secondarySeed.s
  const secondaryLightness = clamp(secondarySeed.l, 87, 94)

  const background = hsl({ h, s: clamp(sat * 0.55, 0, 40), l: 98 })
  const sidebar = hsl({ h, s: clamp(sat * 0.55, 0, 40), l: 97 })
  const card = "#FFFFFF"
  const popover = "#FFFFFF"
  const muted = hsl({ h, s: clamp(sat * 0.55, 0, 45), l: 95 })
  const accent = muted
  const secondary = hsl({ h, s: clamp(sat, 0, 60), l: secondaryLightness })
  const border = hsl({
    h,
    s: clamp(sat * 0.6, 0, 48),
    l: clamp(secondaryLightness - 4, 82, 88),
  })
  const input = border
  const surfaces = [
    background,
    card,
    popover,
    muted,
    accent,
    secondary,
    sidebar,
  ]

  const foreground = ensureContrastTone(
    { h, s: clamp(sat * 0.35, 0, 22), l: 16 },
    surfaces,
    "darker",
  )
  const mutedForeground = ensureContrastTone(
    { h, s: clamp(sat * 0.45, 0, 35), l: 42 },
    surfaces,
    "darker",
  )
  const secondaryForeground = ensureContrastTone(
    { h, s: clamp(sat * 0.55, 0, 45), l: 24 },
    [secondary],
    "darker",
  )
  const { primary, foreground: primaryForeground } = pickPrimary(
    primaryHex,
    primarySeed,
    "light",
    surfaces,
  )
  const destructive = findDestructive(
    hexToHsl("#B3375A"),
    surfaces,
    "darker",
  )

  const chart1 = hsl({ h, s: clamp(sat * 0.7, 0, 55), l: 86 })
  const chart2 = hsl({ h, s: clamp(sat * 0.75, 0, 60), l: 72 })
  const chart3 = primary
  const chart4 = hsl({
    h: primarySeed.h,
    s: clamp(primarySeed.s, 0, 75),
    l: clamp(primarySeed.l, 30, 50),
  })
  const chart5 = hsl({ h, s: clamp(sat * 0.5, 0, 45), l: 28 })

  return {
    "--background": background,
    "--foreground": foreground,
    "--card": card,
    "--card-foreground": foreground,
    "--popover": popover,
    "--popover-foreground": foreground,
    "--primary": primary,
    "--primary-foreground": primaryForeground,
    "--secondary": secondary,
    "--secondary-foreground": secondaryForeground,
    "--muted": muted,
    "--muted-foreground": mutedForeground,
    "--accent": accent,
    "--accent-foreground": foreground,
    "--destructive": destructive,
    "--border": border,
    "--input": input,
    "--ring": primary,
    "--chart-1": chart1,
    "--chart-2": chart2,
    "--chart-3": chart3,
    "--chart-4": chart4,
    "--chart-5": chart5,
    "--sidebar": sidebar,
    "--sidebar-foreground": foreground,
    "--sidebar-primary": primary,
    "--sidebar-primary-foreground": primaryForeground,
    "--sidebar-accent": secondary,
    "--sidebar-accent-foreground": secondaryForeground,
    "--sidebar-border": border,
    "--sidebar-ring": primary,
  }
}

const buildDarkPalette = (
  primaryHex: string,
  secondaryHex: string,
): ThemePalette => {
  const primarySeed = hexToHsl(primaryHex)
  const secondarySeed = hexToHsl(secondaryHex)
  const h = secondarySeed.h
  const sat = secondarySeed.s

  const background = hsl({ h, s: clamp(sat * 0.35, 0, 28), l: 11 })
  const sidebar = hsl({ h, s: clamp(sat * 0.35, 0, 28), l: 11 })
  const card = hsl({ h, s: clamp(sat * 0.3, 0, 24), l: 14.5 })
  const popover = card
  const muted = hsl({ h, s: clamp(sat * 0.3, 0, 24), l: 17 })
  const accent = muted
  const secondary = hsl({ h, s: clamp(sat * 0.4, 0, 30), l: 19 })
  const border = hsl({ h, s: clamp(sat * 0.4, 0, 28), l: 24 })
  const input = border
  const surfaces = [
    background,
    card,
    popover,
    muted,
    accent,
    secondary,
    sidebar,
  ]

  const foreground = ensureContrastTone(
    { h, s: clamp(sat * 0.3, 0, 22), l: 94 },
    surfaces,
    "lighter",
  )
  const mutedForeground = ensureContrastTone(
    { h, s: clamp(sat * 0.45, 0, 35), l: 72 },
    surfaces,
    "lighter",
  )
  const secondaryForeground = ensureContrastTone(
    { h, s: clamp(sat * 0.35, 0, 28), l: 93 },
    [secondary],
    "lighter",
  )
  const { primary, foreground: primaryForeground } = pickPrimary(
    primaryHex,
    primarySeed,
    "dark",
    surfaces,
  )
  const destructive = findDestructive(
    hexToHsl("#F2A0A9"),
    surfaces,
    "lighter",
  )

  const chart1 = hsl({ h, s: clamp(sat * 0.6, 0, 55), l: 32 })
  const chart2 = hsl({ h, s: clamp(sat * 0.75, 0, 65), l: 48 })
  const chart3 = primary
  const chart4 = hsl({
    h: primarySeed.h,
    s: clamp(primarySeed.s, 0, 75),
    l: clamp(primarySeed.l, 60, 80),
  })
  const chart5 = hsl({ h, s: clamp(sat * 0.5, 0, 45), l: 74 })

  return {
    "--background": background,
    "--foreground": foreground,
    "--card": card,
    "--card-foreground": foreground,
    "--popover": popover,
    "--popover-foreground": foreground,
    "--primary": primary,
    "--primary-foreground": primaryForeground,
    "--secondary": secondary,
    "--secondary-foreground": secondaryForeground,
    "--muted": muted,
    "--muted-foreground": mutedForeground,
    "--accent": accent,
    "--accent-foreground": foreground,
    "--destructive": destructive,
    "--border": border,
    "--input": input,
    "--ring": primary,
    "--chart-1": chart1,
    "--chart-2": chart2,
    "--chart-3": chart3,
    "--chart-4": chart4,
    "--chart-5": chart5,
    "--sidebar": sidebar,
    "--sidebar-foreground": foreground,
    "--sidebar-primary": primary,
    "--sidebar-primary-foreground": primaryForeground,
    "--sidebar-accent": secondary,
    "--sidebar-accent-foreground": secondaryForeground,
    "--sidebar-border": border,
    "--sidebar-ring": primary,
  }
}

export const buildThemePalettes = (
  primaryColor: string,
  secondaryColor: string,
): ThemePalettes => {
  const primary = normalizeHex(primaryColor) ?? DEFAULT_PRIMARY_COLOR
  const secondary = normalizeHex(secondaryColor) ?? DEFAULT_SECONDARY_COLOR
  return {
    light: buildLightPalette(primary, secondary),
    dark: buildDarkPalette(primary, secondary),
  }
}

const themePairs = (palette: ThemePalette): Array<[string, string]> => {
  const surfaces = [
    palette["--background"],
    palette["--card"],
    palette["--popover"],
    palette["--muted"],
    palette["--accent"],
    palette["--secondary"],
    palette["--sidebar"],
    palette["--sidebar-accent"],
  ]
  const pairs: Array<[string, string]> = []

  for (const surface of surfaces) {
    pairs.push([palette["--foreground"], surface])
    pairs.push([palette["--muted-foreground"], surface])
    pairs.push([palette["--primary"], surface])
    pairs.push([palette["--destructive"], surface])
    pairs.push([
      palette["--destructive"],
      blendHex(surface, palette["--destructive"], 0.1),
    ])
  }

  pairs.push(
    [palette["--card-foreground"], palette["--card"]],
    [palette["--popover-foreground"], palette["--popover"]],
    [palette["--primary-foreground"], palette["--primary"]],
    [palette["--primary-foreground"], palette["--sidebar-primary"]],
    [palette["--secondary-foreground"], palette["--secondary"]],
    [palette["--secondary-foreground"], palette["--sidebar-accent"]],
    [palette["--accent-foreground"], palette["--accent"]],
    [palette["--sidebar-foreground"], palette["--sidebar"]],
    [palette["--sidebar-primary-foreground"], palette["--sidebar-primary"]],
    [palette["--sidebar-accent-foreground"], palette["--sidebar-accent"]],
    [
      blendHex(palette["--popover"], palette["--foreground"], 0.8),
      palette["--popover"],
    ],
  )

  return pairs
}

export const validateThemePalette = (palette: ThemePalette) =>
  themePairs(palette).every(
    ([foreground, background]) => contrastRatio(foreground, background) >= 4.5,
  )

export const isAccessibleThemePair = (
  primaryColor: string,
  secondaryColor: string,
) => {
  const primary = normalizeHex(primaryColor)
  const secondary = normalizeHex(secondaryColor)
  if (!primary || !secondary) return false
  const themes = buildThemePalettes(primary, secondary)
  return (
    validateThemePalette(themes.light) && validateThemePalette(themes.dark)
  )
}
