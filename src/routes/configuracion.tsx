import { createFileRoute } from "@tanstack/react-router"
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { RefreshCw, ShieldAlert } from "lucide-react"
import { hasError, rowsFrom } from "../lib/data-api"
import { neon } from "../lib/neon"
import { Button } from "../components/ui/button"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import {
  findStoresInUse,
  loadStores,
  planStoreChanges,
  syncStores,
} from "../features/stores/data"
import type { StoreOption } from "../features/stores/types"

type SettingRow = {
  setting_key: string
  setting_value: string
}

const parseList = (value: string) =>
  value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .filter((entry, index, all) => all.indexOf(entry) === index)

export const Route = createFileRoute("/configuracion")({
  component: Configuracion,
})

function Configuracion() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [saved, setSaved] = useState(false)

  const [coins, setCoins] = useState("")
  const [commission, setCommission] = useState("")
  const [stores, setStores] = useState("")
  const [initialStores, setInitialStores] = useState<StoreOption[]>([])
  const [paymentInfo, setPaymentInfo] = useState("")

  const savedTimer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (savedTimer.current) window.clearTimeout(savedTimer.current)
    },
    [],
  )

  const fetchSettings = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const [settingsResponse, storeRows] = await Promise.all([
        neon.from("settings").select("*"),
        loadStores(),
      ])
      if (hasError(settingsResponse)) throw settingsResponse.error

      const rows = rowsFrom<SettingRow>(settingsResponse)
      setCoins(
        rows.find((r) => r.setting_key === "coins")?.setting_value ?? "",
      )
      setCommission(
        rows.find((r) => r.setting_key === "product_commission")
          ?.setting_value ?? "",
      )
      setInitialStores(storeRows)
      setStores(storeRows.map((store) => store.description).join(", "))
      setPaymentInfo(
        rows.find((r) => r.setting_key === "payment_info")?.setting_value ?? "",
      )
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchSettings()
  }, [fetchSettings])

  const upsertSetting = async (key: string, value: string) => {
    const selectResponse = await neon
      .from("settings")
      .select("*")
      .eq("setting_key", key)
    if (hasError(selectResponse)) throw selectResponse.error

    const existing = rowsFrom<SettingRow>(selectResponse)
    const writeResponse =
      existing.length > 0
        ? await neon
            .from("settings")
            .update({ setting_value: value })
            .eq("setting_key", key)
            .select("setting_key")
        : await neon
            .from("settings")
            .insert({ setting_key: key, setting_value: value })
            .select("setting_key")

    if (
      hasError(writeResponse) ||
      rowsFrom<{ setting_key: string }>(writeResponse).length !== 1
    ) {
      throw new Error(`No se pudo guardar el ajuste ${key}.`)
    }
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    setFormError("")
    setSaved(false)

    const coinList = parseList(coins).map((coin) => coin.toUpperCase())
    if (coinList.length === 0) {
      setFormError("Escribe al menos una moneda.")
      return
    }
    if (coinList.some((coin) => !/^[A-Z0-9]{1,5}$/.test(coin))) {
      setFormError("Cada moneda debe tener entre 1 y 5 letras o números.")
      return
    }

    const storeList = parseList(stores)
    if (storeList.length === 0) {
      setFormError("Escribe al menos una tienda.")
      return
    }
    if (storeList.some((store) => store.length > 20)) {
      setFormError("Cada tienda debe tener como máximo 20 caracteres.")
      return
    }

    const commissionNumber = Number(commission.trim().replace(",", "."))
    if (
      commission.trim() === "" ||
      !Number.isFinite(commissionNumber) ||
      commissionNumber < 0
    ) {
      setFormError("El Envío por producto debe ser un número igual o mayor que cero.")
      return
    }

    setSaving(true)
    try {
      const plan = planStoreChanges(initialStores, storeList)
      if (plan.removals.length > 0) {
        let storesInUse: StoreOption[]
        try {
          storesInUse = await findStoresInUse(plan.removals)
        } catch {
          setFormError(
            "No se pudo comprobar si las tiendas están en uso. No se guardó la configuración.",
          )
          return
        }

        if (storesInUse.length > 0) {
          setFormError(
            `No se guardaron los cambios. Estas tiendas están en uso: ${storesInUse
              .map((store) => store.description)
              .join(", ")}. Consérvalas en la lista para no romper órdenes o pedidos.`,
          )
          return
        }
      }

      await upsertSetting("coins", coinList.join(", "))
      await upsertSetting("product_commission", String(commissionNumber))
      await upsertSetting("payment_info", paymentInfo)

      const storeResult = await syncStores(initialStores, storeList)
      if (!storeResult.ok) {
        setFormError(storeResult.message)
        return
      }

      setInitialStores(storeResult.stores)
      setStores(
        storeResult.stores.map((store) => store.description).join(", "),
      )
      setSaved(true)
      if (savedTimer.current) window.clearTimeout(savedTimer.current)
      savedTimer.current = window.setTimeout(() => setSaved(false), 2500)
    } catch {
      setFormError("No se pudo guardar la configuración. Intenta de nuevo.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl p-4">
      <h1 className="text-xl font-semibold">Configuración</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Valores que usan las órdenes, los pedidos y los abonos.
      </p>

      {loading ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-8">
          <RefreshCw className="size-6 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">
            Cargando la configuración...
          </p>
        </div>
      ) : error ? (
        <div className="mt-6 flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-8 text-center">
          <ShieldAlert className="size-7 text-destructive" />
          <p className="text-sm text-muted-foreground">
            No se pudo leer la configuración. Verifica tu conexión.
          </p>
          <Button variant="outline" onClick={() => void fetchSettings()}>
            Reintentar
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSave} className="mt-6 space-y-4">
          <section className="space-y-2 rounded-xl border border-border bg-card p-5">
            <Label htmlFor="setting-coins" className="font-semibold">
              Monedas
            </Label>
            <Input
              id="setting-coins"
              value={coins}
              onChange={(event) => setCoins(event.target.value)}
              placeholder="USD, VES, COP"
              className="h-11 sm:h-9"
            />
            <p className="text-xs text-muted-foreground">
              Separadas por comas. USD siempre estará disponible y preseleccionado.
            </p>
          </section>

          <section className="space-y-2 rounded-xl border border-border bg-card p-5">
            <Label htmlFor="setting-commission" className="font-semibold">
              Envío por producto
            </Label>
            <Input
              id="setting-commission"
              inputMode="decimal"
              value={commission}
              onChange={(event) => setCommission(event.target.value)}
              placeholder="1"
              className="h-11 sm:h-9"
            />
            <p className="text-xs text-muted-foreground">
              Se cobra una vez por cada unidad de producto.
            </p>
          </section>

          <section className="space-y-2 rounded-xl border border-border bg-card p-5">
            <Label htmlFor="setting-stores" className="font-semibold">
              Tiendas
            </Label>
            <Input
              id="setting-stores"
              value={stores}
              onChange={(event) => setStores(event.target.value)}
              placeholder="Shein, Temu"
              className="h-11 sm:h-9"
            />
            <p className="text-xs text-muted-foreground">
              Separadas por comas. Cada una con máximo 20 caracteres. No se
              pueden eliminar las tiendas que ya tienen órdenes o pedidos.
            </p>
          </section>

          <section className="space-y-2 rounded-xl border border-border bg-card p-5">
            <Label htmlFor="setting-payment-info" className="font-semibold">
              Datos de pago
            </Label>
            <textarea
              id="setting-payment-info"
              rows={4}
              value={paymentInfo}
              onChange={(event) => setPaymentInfo(event.target.value)}
              placeholder="Un dato por línea: banco, titular o billetera."
              className="min-h-24 w-full resize-y rounded-lg border border-input bg-transparent px-2.5 py-2 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
            />
            <p className="text-xs text-muted-foreground">
              Se anexa al estado de cuenta que se copia o envía por WhatsApp.
            </p>
          </section>

          {formError && (
            <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-center text-sm text-destructive">
              {formError}
            </div>
          )}

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar cambios"}
            </Button>
            {saved && (
              <span className="text-sm text-muted-foreground">
                Configuración guardada.
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  )
}
