import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type PointerEvent,
} from "react"
import { cn } from "cn"
import {
  clamp,
  hexToHsv,
  hsvToHex,
  hsvToRgb,
  normalizeHex,
  type Hsv,
} from "../../lib/color"
import { Input } from "./input"

type ColorPickerContextValue = {
  color: Hsv
  hex: string
  update: (patch: Partial<Hsv>) => void
}

const ColorPickerContext = createContext<ColorPickerContextValue | null>(null)

const useColorPicker = () => {
  const context = useContext(ColorPickerContext)
  if (!context) {
    throw new Error("useColorPicker debe usarse dentro de <ColorPicker />")
  }
  return context
}

const HueGradient =
  "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)"

const ThumbSize = 16

function ColorPicker({
  value,
  onValueChange,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "onChange"> & {
  value: string
  onValueChange?: (value: string) => void
}) {
  const parsed = hexToHsv(value)
  const chromatic = parsed.s > 0 && parsed.v > 0
  const [fallbackHue, setFallbackHue] = useState(() => parsed.h)

  useEffect(() => {
    if (chromatic && parsed.h !== fallbackHue) setFallbackHue(parsed.h)
  }, [chromatic, parsed.h, fallbackHue])

  const color: Hsv = chromatic ? parsed : { ...parsed, h: fallbackHue }
  const hex = normalizeHex(value) ?? hsvToHex(color)

  const update = (patch: Partial<Hsv>) => {
    const next = { ...color, ...patch }
    if (patch.h !== undefined) setFallbackHue(next.h)
    const nextHex = hsvToHex(next)
    if (nextHex !== hex) onValueChange?.(nextHex)
  }

  return (
    <ColorPickerContext.Provider value={{ color, hex, update }}>
      <div
        data-slot="color-picker"
        className={cn("flex w-full min-w-0 flex-col gap-3", className)}
        {...props}
      >
        {children}
      </div>
    </ColorPickerContext.Provider>
  )
}

function ColorPickerArea({
  className,
  label = "Saturación y brillo",
  ...props
}: Omit<ComponentProps<"div">, "children"> & { label?: string }) {
  const areaRef = useRef<HTMLDivElement>(null)
  const { color, update } = useColorPicker()
  const { r, g, b } = hsvToRgb(color)

  const moveThumb = (event: PointerEvent<HTMLDivElement>) => {
    const rect = areaRef.current?.getBoundingClientRect()
    if (!rect) return
    update({
      s: clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100),
      v: clamp((1 - (event.clientY - rect.top) / rect.height) * 100, 0, 100),
    })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 1
    const moves: Record<string, Partial<Hsv>> = {
      ArrowLeft: { s: clamp(color.s - step, 0, 100) },
      ArrowRight: { s: clamp(color.s + step, 0, 100) },
      ArrowUp: { v: clamp(color.v + step, 0, 100) },
      ArrowDown: { v: clamp(color.v - step, 0, 100) },
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    update(move)
  }

  return (
    <div
      ref={areaRef}
      data-slot="color-picker-area"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(color.s)}
      aria-valuetext={`Saturación ${Math.round(color.s)} %, brillo ${Math.round(color.v)} %`}
      className={cn(
        "relative h-40 w-full cursor-crosshair touch-none rounded-lg outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
      style={{
        backgroundImage: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${color.h} 100% 50%))`,
      }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        moveThumb(event)
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          moveThumb(event)
        }
      }}
      onKeyDown={handleKeyDown}
      {...props}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-black/20"
        style={{
          left: `${color.s}%`,
          top: `${100 - color.v}%`,
          backgroundColor: `rgb(${r} ${g} ${b})`,
        }}
      />
    </div>
  )
}

function ColorSlider({
  label,
  value,
  max,
  step,
  valueText,
  track,
  thumbColor,
  className,
  onValueChange,
}: {
  label: string
  value: number
  max: number
  step: number
  valueText: string
  track: string
  thumbColor: string
  className?: string
  onValueChange: (value: number) => void
}) {
  const sliderRef = useRef<HTMLDivElement>(null)

  const moveThumb = (event: PointerEvent<HTMLDivElement>) => {
    const rect = sliderRef.current?.getBoundingClientRect()
    if (!rect) return
    const usableWidth = Math.max(rect.width - ThumbSize, 1)
    const fraction = clamp(
      (event.clientX - rect.left - ThumbSize / 2) / usableWidth,
      0,
      1,
    )
    onValueChange(fraction * max)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = {
      ArrowRight: value + step,
      ArrowUp: value + step,
      ArrowLeft: value - step,
      ArrowDown: value - step,
      PageUp: value + step * 10,
      PageDown: value - step * 10,
      Home: 0,
      End: max,
    }
    const target = moves[event.key]
    if (target === undefined) return
    event.preventDefault()
    onValueChange(clamp(target, 0, max))
  }

  return (
    <div
      ref={sliderRef}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      aria-valuetext={valueText}
      className={cn(
        "relative h-11 w-full cursor-pointer touch-none outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-7",
        className,
      )}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        moveThumb(event)
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          moveThumb(event)
        }
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 overflow-hidden rounded-full border border-border"
        style={{ background: track }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-black/20"
        style={{
          left: `calc(${ThumbSize / 2}px + (100% - ${ThumbSize}px) * ${value / max})`,
          backgroundColor: thumbColor,
        }}
      />
    </div>
  )
}

function ColorPickerHue({
  className,
  label = "Tono",
}: {
  className?: string
  label?: string
}) {
  const { color, update } = useColorPicker()

  return (
    <ColorSlider
      label={label}
      value={color.h}
      max={360}
      step={1}
      valueText={`${Math.round(color.h)} grados`}
      track={HueGradient}
      thumbColor={`hsl(${color.h} 100% 50%)`}
      className={className}
      onValueChange={(hue) => update({ h: Math.round(hue) })}
    />
  )
}

function ColorPickerSwatch({
  className,
  ...props
}: Omit<ComponentProps<"div">, "children" | "style">) {
  const { hex } = useColorPicker()

  return (
    <div
      data-slot="color-picker-swatch"
      role="img"
      aria-label={`Color seleccionado ${hex}`}
      className={cn(
        "size-9 shrink-0 rounded-lg border border-border",
        className,
      )}
      style={{ backgroundColor: hex }}
      {...props}
    />
  )
}

function ColorPickerInput({
  className,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange" | "type">) {
  const [draft, setDraft] = useState<string | null>(null)
  const { color, hex, update } = useColorPicker()

  return (
    <Input
      data-slot="color-picker-input"
      type="text"
      spellCheck={false}
      autoComplete="off"
      maxLength={7}
      className={cn("min-w-0 font-mono text-sm uppercase", className)}
      value={draft ?? hex}
      onChange={(event) => {
        const next = event.target.value
        setDraft(next)
        const normalized = normalizeHex(next)
        if (!normalized) return
        const parsed = hexToHsv(normalized)
        update(
          parsed.s === 0 || parsed.v === 0
            ? { h: color.h, s: parsed.s, v: parsed.v }
            : parsed,
        )
      }}
      onBlur={() => setDraft(null)}
      {...props}
    />
  )
}

export {
  ColorPicker,
  ColorPickerArea,
  ColorPickerHue,
  ColorPickerInput,
  ColorPickerSwatch,
}
