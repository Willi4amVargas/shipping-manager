import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerHue,
  ColorPickerInput,
  ColorPickerSwatch,
} from "../../../components/ui/color-picker"
import { Label } from "../../../components/ui/label"

type ColorFieldProps = {
  id: string
  label: string
  description: string
  value: string
  onChange: (value: string) => void
}

export function ColorField({
  id,
  label,
  description,
  value,
  onChange,
}: ColorFieldProps) {
  const descriptionId = `${id}-description`

  return (
    <div className="min-w-0 space-y-2">
      <div className="space-y-1">
        <Label htmlFor={id} className="font-semibold">
          {label}
        </Label>
        <p id={descriptionId} className="text-xs text-muted-foreground">
          {description}
        </p>
      </div>
      <ColorPicker value={value} onValueChange={onChange}>
        <ColorPickerArea
          label={`Saturación y brillo de ${label.toLowerCase()}`}
          className="h-36 rounded-lg"
        />
        <ColorPickerHue label={`Tono de ${label.toLowerCase()}`} />
        <div className="flex items-center gap-2">
          <ColorPickerSwatch className="size-9 rounded-lg" />
          <ColorPickerInput
            id={id}
            aria-describedby={descriptionId}
            className="h-11 sm:h-9"
          />
        </div>
      </ColorPicker>
    </div>
  )
}
