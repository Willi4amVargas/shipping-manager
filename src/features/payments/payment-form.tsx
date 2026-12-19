import { useCallback, useEffect, useState, type FormEvent } from "react"
import { RefreshCw } from "lucide-react"
import { neon } from "../../lib/neon"
import { Button } from "../../components/ui/button"
import { Input } from "../../components/ui/input"
import { Label } from "../../components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select"
import { hasError, rowsFrom } from "../orders/data"
import { parseDecimal, roundMoney } from "../orders/calculations"
import type { OrderStatus } from "../orders/types"

type PaymentFormProps = {
  orderId: number
  status: OrderStatus | null
  onSaved: (notice?: string) => void
  onCancel?: () => void
}

type SettingRow = {
  setting_key: string
  setting_value: string
}

const pad = (value: number) => String(value).padStart(2, "0")

const nowInputValue = () => {
  const date = new Date()
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const normalizeCoins = (raw: string | undefined) => {
  const parsed = raw
    ? raw
        .split(",")
        .map((entry) => entry.trim().toUpperCase())
        .filter(Boolean)
        .filter((entry, index, all) => all.indexOf(entry) === index)
    : []
  return parsed.includes("USD") ? parsed : ["USD", ...parsed]
}

export function PaymentForm({
  orderId,
  status,
  onSaved,
  onCancel,
}: PaymentFormProps) {
  const [coins, setCoins] = useState<string[]>(["USD"])
  const [loadingCoins, setLoadingCoins] = useState(true)
  const [coinsError, setCoinsError] = useState(false)

  const [dateStr, setDateStr] = useState(() => nowInputValue())
  const [currency, setCurrency] = useState("USD")
  const [method, setMethod] = useState("")
  const [reference, setReference] = useState("")
  const [total, setTotal] = useState("")

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")

  const loadCoins = useCallback(async () => {
    setLoadingCoins(true)
    setCoinsError(false)
    try {
      const response = await neon
        .from("settings")
        .select("*")
        .eq("setting_key", "coins")
      if (hasError(response)) throw response.error
      const rows = rowsFrom<SettingRow>(response)
      const list = normalizeCoins(rows[0]?.setting_value)
      setCoins(list)
      setCurrency(list[0] ?? "USD")
    } catch {
      setCoins(["USD"])
      setCurrency("USD")
      setCoinsError(true)
    } finally {
      setLoadingCoins(false)
    }
  }, [])

  useEffect(() => {
    void loadCoins()
  }, [loadCoins])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError("")

    const parsed = parseDecimal(total)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setFormError("El total debe ser un número mayor que cero.")
      return
    }
    if (!currency) {
      setFormError("Selecciona una moneda.")
      return
    }

    setSaving(true)
    try {
      const response = await neon.from("payments").insert({
        order_id: orderId,
        payment_date: dateStr ? `${dateStr}:00` : nowInputValue(),
        currency,
        payment_method: method.trim(),
        reference_number: reference.trim() || null,
        total_payment: roundMoney(parsed),
      })
      if (hasError(response)) throw response.error

      let notice: string | undefined
      if (status === "pending") {
        try {
          const update = await neon
            .from("orders")
            .update({ status: "partially_paid" })
            .eq("order_id", orderId)
          if (hasError(update)) {
            notice = "El pago se guardó, pero el estado no se pudo actualizar."
          }
        } catch {
          notice = "El pago se guardó, pero el estado no se pudo actualizar."
        }
      }

      onSaved(notice)
    } catch {
      setFormError("No se pudo guardar el pago. Intenta de nuevo.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="payment-date">Fecha</Label>
        <Input
          id="payment-date"
          type="datetime-local"
          value={dateStr}
          onChange={(event) => setDateStr(event.target.value)}
          className="h-11 sm:h-9"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payment-currency">Moneda</Label>
        {loadingCoins ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <RefreshCw aria-hidden="true" className="size-4 animate-spin" />
            Cargando monedas...
          </p>
        ) : (
          <Select
            value={currency}
            onValueChange={(value) => setCurrency(value ?? "USD")}
          >
            <SelectTrigger id="payment-currency" className="h-11 w-full sm:h-9">
              <SelectValue placeholder="Moneda" />
            </SelectTrigger>
            <SelectContent>
              {coins.map((coin) => (
                <SelectItem key={coin} value={coin} className="min-h-11 sm:min-h-0">
                  {coin}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {coinsError && (
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>No se pudieron cargar las monedas. Se usará USD.</span>
            <button
              type="button"
              onClick={() => void loadCoins()}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Reintentar
            </button>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payment-method">
          Método de pago <span className="font-normal text-muted-foreground">(opcional)</span>
        </Label>
        <Input
          id="payment-method"
          value={method}
          onChange={(event) => setMethod(event.target.value)}
          placeholder="Ej.: Zelle"
          className="h-11 sm:h-9"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payment-reference">
          Referencia <span className="font-normal text-muted-foreground">(opcional)</span>
        </Label>
        <Input
          id="payment-reference"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          placeholder="Número de la transacción"
          className="h-11 sm:h-9"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payment-total">Total</Label>
        <Input
          id="payment-total"
          inputMode="decimal"
          required
          value={total}
          onChange={(event) => setTotal(event.target.value)}
          placeholder="0,00"
          className="h-11 sm:h-9"
        />
      </div>

      {formError && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-card px-3 py-2 text-sm text-destructive"
        >
          {formError}
        </p>
      )}

      <div className="flex items-center gap-3 pt-1">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            className="h-11 flex-1 sm:h-9"
            onClick={onCancel}
            disabled={saving}
          >
            Volver
          </Button>
        )}
        <Button
          type="submit"
          className="h-11 flex-1 sm:h-9"
          disabled={saving || loadingCoins}
        >
          {saving ? "Guardando..." : "Guardar pago"}
        </Button>
      </div>
    </form>
  )
}
