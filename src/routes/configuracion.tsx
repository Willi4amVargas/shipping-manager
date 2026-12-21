import { createFileRoute } from "@tanstack/react-router"
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { CircleAlert, RefreshCw, ShieldAlert } from "lucide-react"
import { hasError, rowsFrom } from "../lib/data-api"
import { neon } from "../lib/neon"
import { Button } from "../components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import { Textarea } from "../components/ui/textarea"
import { normalizeHex } from "../lib/color"
import { useAppSettings } from "../features/app-settings/context"
import { DEFAULT_SHOP_NAME } from "../features/app-settings/defaults"
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  isAccessibleThemePair,
} from "../features/app-settings/theme"
import {
  DEFAULT_STATEMENT_MESSAGE,
  STATEMENT_PLACEHOLDERS,
} from "../features/customer-statement/message"
import {
  findStoresInUse,
  loadStores,
  planStoreChanges,
  syncStores,
} from "../features/stores/data"
import type { StoreOption } from "../features/stores/types"
import { ColorField } from "./configuracion/-components/ColorField"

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
  const [shopName, setShopName] = useState(DEFAULT_SHOP_NAME)
  const [primaryColor, setPrimaryColor] = useState(DEFAULT_PRIMARY_COLOR)
  const [secondaryColor, setSecondaryColor] = useState(DEFAULT_SECONDARY_COLOR)
  const [message, setMessage] = useState(DEFAULT_STATEMENT_MESSAGE)
  const [helpOpen, setHelpOpen] = useState(false)
  const { applySettings } = useAppSettings()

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
      setShopName(
        rows.find((r) => r.setting_key === "shop_name")?.setting_value?.trim() ||
          DEFAULT_SHOP_NAME,
      )
      setPrimaryColor(
        normalizeHex(
          rows.find((r) => r.setting_key === "primary_color")?.setting_value,
        ) ?? DEFAULT_PRIMARY_COLOR,
      )
      setSecondaryColor(
        normalizeHex(
          rows.find((r) => r.setting_key === "secondary_color")?.setting_value,
        ) ?? DEFAULT_SECONDARY_COLOR,
      )
      const storedMessage = rows.find(
        (r) => r.setting_key === "message",
      )?.setting_value
      setMessage(
        storedMessage?.trim() ? storedMessage : DEFAULT_STATEMENT_MESSAGE,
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

    if (!shopName.trim()) {
      setFormError("Escribe el nombre del negocio.")
      return
    }

    const normalizedPrimary = normalizeHex(primaryColor)
    if (!normalizedPrimary) {
      setFormError("El color primario debe ser hexadecimal, por ejemplo #A2436A.")
      return
    }
    const normalizedSecondary = normalizeHex(secondaryColor)
    if (!normalizedSecondary) {
      setFormError(
        "El color secundario debe ser hexadecimal, por ejemplo #F5DDE4.",
      )
      return
    }
    if (!isAccessibleThemePair(normalizedPrimary, normalizedSecondary)) {
      setFormError(
        "Estos colores no permiten un tema legible. Prueba con otros colores.",
      )
      return
    }

    if (!message.trim()) {
      setFormError("Escribe el mensaje del estado de cuenta.")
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

      const normalizedShopName = shopName.trim()
      await upsertSetting("coins", coinList.join(", "))
      await upsertSetting("product_commission", String(commissionNumber))
      await upsertSetting("shop_name", normalizedShopName)
      await upsertSetting("primary_color", normalizedPrimary)
      await upsertSetting("secondary_color", normalizedSecondary)
      await upsertSetting("message", message)

      const storeResult = await syncStores(initialStores, storeList)
      if (!storeResult.ok) {
        setFormError(storeResult.message)
        return
      }

      applySettings({
        shopName: normalizedShopName,
        primaryColor: normalizedPrimary,
        secondaryColor: normalizedSecondary,
      })
      setShopName(normalizedShopName)
      setPrimaryColor(normalizedPrimary)
      setSecondaryColor(normalizedSecondary)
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
        Valores que usan las órdenes, los pedidos, los abonos y la apariencia.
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
        <>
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
              <Label htmlFor="setting-shop-name" className="font-semibold">
                Nombre del negocio
              </Label>
              <Input
                id="setting-shop-name"
                value={shopName}
                onChange={(event) => setShopName(event.target.value)}
                placeholder="Mi tienda"
                className="h-11 sm:h-9"
              />
              <p className="text-xs text-muted-foreground">
                Aparece en el menú y reemplaza la palabra clave [nombre_tienda]
                en el mensaje.
              </p>
            </section>

            <section className="space-y-4 rounded-xl border border-border bg-card p-5">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">Apariencia</h2>
                <p className="text-xs text-muted-foreground">
                  Los colores se aplican a toda la aplicación al guardar y se
                  adaptan al modo claro u oscuro. El modo se cambia desde el
                  menú.
                </p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <ColorField
                  id="setting-primary-color"
                  label="Color primario"
                  description="Botones, enlaces, foco y elementos activos."
                  value={primaryColor}
                  onChange={setPrimaryColor}
                />
                <ColorField
                  id="setting-secondary-color"
                  label="Color secundario"
                  description="Fondos, bordes y superficies secundarias."
                  value={secondaryColor}
                  onChange={setSecondaryColor}
                />
              </div>
            </section>

            <section className="space-y-2 rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="setting-message"
                  className="font-semibold"
                >
                  Mensaje del estado de cuenta
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Ver palabras clave disponibles"
                  className="-mr-2 size-11 shrink-0 sm:size-7"
                  onClick={() => setHelpOpen(true)}
                >
                  <CircleAlert aria-hidden="true" />
                </Button>
              </div>
              <Textarea
                id="setting-message"
                rows={14}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Escribe el mensaje y usa las palabras clave para insertar los datos del cliente y del pedido."
                className="min-h-64 resize-y"
              />
              <p className="text-xs text-muted-foreground">
                Este texto se usa al copiar o enviar el estado de cuenta por
                WhatsApp.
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

          <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Palabras clave para el mensaje</DialogTitle>
                <DialogDescription>
                  Escribe estas claves dentro del mensaje. Se reemplazan al
                  copiar o enviar el estado de cuenta.
                </DialogDescription>
              </DialogHeader>

              <ul className="divide-y divide-border rounded-lg border border-border">
                {STATEMENT_PLACEHOLDERS.map((placeholder) => (
                  <li key={placeholder.token} className="space-y-1.5 p-3">
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                      {placeholder.token}
                    </code>
                    <p className="text-xs text-muted-foreground">
                      {placeholder.description}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-xs text-foreground/80">
                      Ejemplo: {placeholder.example}
                    </p>
                  </li>
                ))}
              </ul>

              <Button
                type="button"
                className="h-11 w-full sm:h-9"
                onClick={() => setHelpOpen(false)}
              >
                Entendido
              </Button>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  )
}
