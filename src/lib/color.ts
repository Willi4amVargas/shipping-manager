export type Rgb = { r: number; g: number; b: number }
export type Hsl = { h: number; s: number; l: number }
export type Hsv = { h: number; s: number; v: number }

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

export const normalizeHex = (value: unknown): string | null => {
  if (typeof value !== "string") return null
  const raw = value.trim().replace(/^#/, "")
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    return `#${raw
      .split("")
      .map((char) => char + char)
      .join("")}`.toUpperCase()
  }
  if (/^[0-9a-f]{6}$/i.test(raw)) return `#${raw.toUpperCase()}`
  return null
}

export const hexToRgb = (value: string): Rgb => {
  const hex = normalizeHex(value) ?? "#000000"
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  }
}

export const rgbToHex = ({ r, g, b }: Rgb): string => {
  const byte = (channel: number) =>
    Math.round(clamp(channel, 0, 255))
      .toString(16)
      .padStart(2, "0")
  return `#${byte(r)}${byte(g)}${byte(b)}`.toUpperCase()
}

export const rgbToHsl = ({ r, g, b }: Rgb): Hsl => {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  const delta = max - min

  if (delta === 0) return { h: 0, s: 0, l: l * 100 }

  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let h: number
  if (max === rn) h = (gn - bn) / delta + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / delta + 2
  else h = (rn - gn) / delta + 4

  return { h: h * 60, s: s * 100, l: l * 100 }
}

export const hslToRgb = ({ h, s, l }: Hsl): Rgb => {
  const hue = ((h % 360) + 360) % 360
  const sat = clamp(s, 0, 100) / 100
  const light = clamp(l, 0, 100) / 100
  const chroma = (1 - Math.abs(2 * light - 1)) * sat
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = light - chroma / 2

  let rp = 0
  let gp = 0
  let bp = 0
  if (hue < 60) {
    rp = chroma
    gp = x
  } else if (hue < 120) {
    rp = x
    gp = chroma
  } else if (hue < 180) {
    gp = chroma
    bp = x
  } else if (hue < 240) {
    gp = x
    bp = chroma
  } else if (hue < 300) {
    rp = x
    bp = chroma
  } else {
    rp = chroma
    bp = x
  }

  return { r: (rp + m) * 255, g: (gp + m) * 255, b: (bp + m) * 255 }
}

export const hslToHex = (color: Hsl) => rgbToHex(hslToRgb(color))

export const hexToHsl = (value: string) => rgbToHsl(hexToRgb(value))

export const rgbToHsv = ({ r, g, b }: Rgb): Hsv => {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min
  const v = max * 100
  const s = max === 0 ? 0 : (delta / max) * 100

  if (delta === 0) return { h: 0, s, v }

  let h: number
  if (max === rn) h = (gn - bn) / delta + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / delta + 2
  else h = (rn - gn) / delta + 4

  return { h: h * 60, s, v }
}

export const hsvToRgb = ({ h, s, v }: Hsv): Rgb => {
  const hue = ((h % 360) + 360) % 360
  const sat = clamp(s, 0, 100) / 100
  const val = clamp(v, 0, 100) / 100
  const chroma = val * sat
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = val - chroma

  let rp = 0
  let gp = 0
  let bp = 0
  if (hue < 60) {
    rp = chroma
    gp = x
  } else if (hue < 120) {
    rp = x
    gp = chroma
  } else if (hue < 180) {
    gp = chroma
    bp = x
  } else if (hue < 240) {
    gp = x
    bp = chroma
  } else if (hue < 300) {
    rp = x
    bp = chroma
  } else {
    rp = chroma
    bp = x
  }

  return { r: (rp + m) * 255, g: (gp + m) * 255, b: (bp + m) * 255 }
}

export const hsvToHex = (color: Hsv) => rgbToHex(hsvToRgb(color))

export const hexToHsv = (value: string) => rgbToHsv(hexToRgb(value))

const linearize = (channel: number) => {
  const value = channel / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

export const relativeLuminance = (value: string) => {
  const { r, g, b } = hexToRgb(value)
  return (
    0.2126 * linearize(r) +
    0.7152 * linearize(g) +
    0.0722 * linearize(b)
  )
}

export const contrastRatio = (first: string, second: string) => {
  const a = relativeLuminance(first)
  const b = relativeLuminance(second)
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

export const blendHex = (base: string, top: string, amount: number) => {
  const baseRgb = hexToRgb(base)
  const topRgb = hexToRgb(top)
  const alpha = clamp(amount, 0, 1)
  return rgbToHex({
    r: baseRgb.r * (1 - alpha) + topRgb.r * alpha,
    g: baseRgb.g * (1 - alpha) + topRgb.g * alpha,
    b: baseRgb.b * (1 - alpha) + topRgb.b * alpha,
  })
}
