import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Trash2 } from "lucide-react"
import { Button } from "../../components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog"
import { Input } from "../../components/ui/input"
import { Label } from "../../components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select"
import { parseDecimal } from "../orders/calculations"
import type { StoreOption } from "../stores/types"
import {
  SHIPPING_DETAIL_STATUS_OPTIONS,
  loadStoreIdsWithProducts,
  storeName,
  updateShippingWithDetails,
} from "./data"
import type {
  ShippingDetailRecord,
  ShippingListItem,
  ShippingStatus,
} from "./types"

type DetailDraft = {
  id: string
  store: string
  status: ShippingStatus
  startDate: string
  endDate: string
  weight: string
  unit: string
}

type EditShippingDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  shipping: ShippingListItem
  stores: StoreOption[]
  units: string[]
  onSaved: () => void
}

const toDetailDraft = (detail: ShippingDetailRecord): DetailDraft => ({
  id: detail.id,
  store: detail.store,
  status: detail.status,
  startDate: detail.delivery_start_date?.slice(0, 10) ?? "",
  endDate: detail.delivery_end_date?.slice(0, 10) ?? "",
  weight: detail.weight == null ? "" : String(detail.weight),
  unit: detail.unit ?? "",
})

export function EditShippingDialog({
  open,
  onOpenChange,
  shipping,
  stores,
  units,
  onSaved,
}: EditShippingDialogProps) {
  const [description, setDescription] = useState(shipping.description)
  const [drafts, setDrafts] = useState<DetailDraft[]>(() =>
    shipping.details.map(toDetailDraft),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [storeIdsWithProducts, setStoreIdsWithProducts] = useState<
    Set<string> | null
  >(null)
  const [storeProductsError, setStoreProductsError] = useState(false)

  const unitOptions = useMemo(() => {
    const values = [...units]
    for (const detail of shipping.details) {
      if (detail.unit && !values.includes(detail.unit)) {
        values.push(detail.unit)
      }
    }
    return values
  }, [shipping.details, units])

  const deleteDetailIds = useMemo(
    () =>
      shipping.details
        .filter(
          (detail) => !drafts.some((draft) => draft.id === detail.id),
        )
        .map((detail) => detail.id),
    [drafts, shipping.details],
  )

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setStoreIdsWithProducts(null)
    setStoreProductsError(false)

    void loadStoreIdsWithProducts(shipping.id)
      .then((storeIds) => {
        if (!cancelled) setStoreIdsWithProducts(storeIds)
      })
      .catch(() => {
        if (!cancelled) setStoreProductsError(true)
      })

    return () => {
      cancelled = true
    }
  }, [open, shipping.id])

  const updateDraft = (id: string, patch: Partial<DetailDraft>) => {
    setDrafts((current) =>
      current.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)),
    )
    setError("")
  }

  const handleWeightChange = (draft: DetailDraft, value: string) => {
    const nextUnit =
      value.trim() === ""
        ? ""
        : draft.unit || unitOptions[0] || ""
    updateDraft(draft.id, { weight: value, unit: nextUnit })
  }

  const handleDeleteDraft = (draft: DetailDraft) => {
    if (storeIdsWithProducts === null || storeIdsWithProducts.has(draft.store)) {
      return
    }
    setDrafts((current) => current.filter((entry) => entry.id !== draft.id))
    setError("")
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (saving) return
    onOpenChange(nextOpen)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError("")

    if (!description.trim()) {
      setError("Escribe una descripción para el pedido.")
      return
    }

    const prepared: Array<{
      id: string
      status: ShippingStatus
      delivery_start_date: string | null
      delivery_end_date: string | null
      weight: number | null
      unit: string | null
    }> = []

    for (const draft of drafts) {
      if (
        draft.startDate &&
        draft.endDate &&
        draft.endDate < draft.startDate
      ) {
        setError(
          `La fecha final de ${storeName(stores, draft.store)} no puede ser anterior a la inicial.`,
        )
        return
      }

      const weightText = draft.weight.trim()
      const parsedWeight = weightText ? parseDecimal(weightText) : null
      if (
        parsedWeight != null &&
        (!Number.isFinite(parsedWeight) || parsedWeight <= 0)
      ) {
        setError(
          `El peso de ${storeName(stores, draft.store)} debe ser mayor que cero.`,
        )
        return
      }
      if (parsedWeight != null && !draft.unit) {
        setError(
          `Selecciona una unidad para el peso de ${storeName(stores, draft.store)}.`,
        )
        return
      }

      prepared.push({
        id: draft.id,
        status: draft.status,
        delivery_start_date: draft.startDate || null,
        delivery_end_date: draft.endDate || null,
        weight: parsedWeight,
        unit: parsedWeight == null ? null : draft.unit,
      })
    }

    setSaving(true)
    const result = await updateShippingWithDetails({
      shippingId: shipping.id,
      description,
      details: prepared,
      deleteDetailIds,
    })

    if (result.ok) {
      window.dispatchEvent(new Event("shipping:changed"))
      onSaved()
      onOpenChange(false)
      return
    }

    setSaving(false)

    if (result.reason === "products-assigned") {
      const blockedStoreIds = result.blockedStoreIds ?? []
      const blocked = new Set(blockedStoreIds)
      setDrafts((current) => {
        const currentIds = new Set(current.map((draft) => draft.id))
        const missing = shipping.details
          .filter(
            (detail) => blocked.has(detail.store) && !currentIds.has(detail.id),
          )
          .map(toDetailDraft)
        return missing.length === 0 ? current : [...current, ...missing]
      })
      const names = blockedStoreIds.map((storeId) =>
        storeName(stores, storeId),
      )
      const label = names.join(", ")
      setError(
        names.length === 1
          ? `No se eliminó ${label}: todavía tiene productos en este pedido.`
          : `No se eliminaron ${label}: todavía tienen productos en este pedido.`,
      )
      return
    }

    if (result.reason === "load-failed") {
      setError(
        "No se pudo guardar: revisa la conexión e inténtalo de nuevo.",
      )
      return
    }

    if (result.reason === "invalid") {
      setError("Revisa los datos del pedido e inténtalo de nuevo.")
      return
    }

    setError(
      result.rollbackFailed
        ? "No se guardaron todos los cambios y el pedido pudo quedar parcialmente modificado. Revisa las tiendas antes de continuar."
        : "No se pudieron guardar los cambios. Los datos originales fueron restaurados.",
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-0 sm:max-w-3xl lg:max-w-5xl">
        <form onSubmit={handleSubmit} noValidate className="contents">
          <DialogHeader className="border-b border-border px-5 py-4 pr-12">
            <DialogTitle>Editar pedido</DialogTitle>
            <DialogDescription>
              Actualiza las fechas, el peso y el estatus de cada tienda. Puedes
              quitar las tiendas que no tengan productos en este pedido.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 px-5 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-shipping-description">Descripción</Label>
              <Input
                id="edit-shipping-description"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value)
                  setError("")
                }}
                className="h-11 sm:h-9"
                disabled={saving}
              />
            </div>

            {storeProductsError && (
              <p className="text-xs text-muted-foreground">
                No se pudo verificar qué tiendas tienen productos. No se pueden
                quitar tiendas en este momento.
              </p>
            )}

            {drafts.length === 0 ? (
              <p className="rounded-lg border border-border bg-muted/40 px-3 py-3 text-sm text-muted-foreground">
                Las tiendas aparecerán cuando registres la primera orden de este
                pedido.
              </p>
            ) : (
              <div className="space-y-3">
                {drafts.map((draft) => (
                  <fieldset
                    key={draft.id}
                    className="min-w-0 rounded-xl border border-border bg-card p-3"
                  >
                    <legend className="sr-only">
                      {storeName(stores, draft.store)}
                    </legend>
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 break-words text-sm font-semibold">
                        {storeName(stores, draft.store)}
                      </p>
                      {storeIdsWithProducts !== null &&
                        !storeIdsWithProducts.has(draft.store) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive sm:size-9"
                            aria-label={`Quitar ${storeName(stores, draft.store)} de este pedido`}
                            title="Quitar tienda sin productos"
                            onClick={() => handleDeleteDraft(draft)}
                            disabled={saving}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        )}
                    </div>

                    <div className="mt-2 space-y-3">
                      <div className="space-y-1.5">
                        <Label
                          htmlFor={`shipping-status-${draft.id}`}
                          className="text-xs text-muted-foreground"
                        >
                          Estatus
                        </Label>
                        <Select
                          items={SHIPPING_DETAIL_STATUS_OPTIONS.map(
                            (option) => ({
                              label: option.label,
                              value: option.value,
                            }),
                          )}
                          value={draft.status}
                          onValueChange={(value) => {
                            const next =
                              SHIPPING_DETAIL_STATUS_OPTIONS.find(
                                (option) => option.value === value,
                              )?.value
                            if (next) updateDraft(draft.id, { status: next })
                          }}
                          disabled={saving}
                        >
                          <SelectTrigger
                            id={`shipping-status-${draft.id}`}
                            className="h-11 w-full sm:h-9"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {SHIPPING_DETAIL_STATUS_OPTIONS.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                                className="min-h-11 sm:min-h-0"
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="min-w-0 space-y-1.5">
                          <Label
                            htmlFor={`shipping-start-${draft.id}`}
                            className="text-xs text-muted-foreground"
                          >
                            Llegada desde
                          </Label>
                          <Input
                            id={`shipping-start-${draft.id}`}
                            type="date"
                            value={draft.startDate}
                            max={draft.endDate || undefined}
                            onChange={(event) =>
                              updateDraft(draft.id, {
                                startDate: event.target.value,
                              })
                            }
                            className="h-11 w-full sm:h-9"
                            disabled={saving}
                          />
                        </div>
                        <div className="min-w-0 space-y-1.5">
                          <Label
                            htmlFor={`shipping-end-${draft.id}`}
                            className="text-xs text-muted-foreground"
                          >
                            Llegada hasta
                          </Label>
                          <Input
                            id={`shipping-end-${draft.id}`}
                            type="date"
                            value={draft.endDate}
                            min={draft.startDate || undefined}
                            onChange={(event) =>
                              updateDraft(draft.id, {
                                endDate: event.target.value,
                              })
                            }
                            className="h-11 w-full sm:h-9"
                            disabled={saving}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="min-w-0 space-y-1.5">
                          <Label
                            htmlFor={`shipping-weight-${draft.id}`}
                            className="text-xs text-muted-foreground"
                          >
                            Peso
                          </Label>
                          <Input
                            id={`shipping-weight-${draft.id}`}
                            inputMode="decimal"
                            value={draft.weight}
                            onChange={(event) =>
                              handleWeightChange(draft, event.target.value)
                            }
                            placeholder="Opcional"
                            className="h-11 w-full sm:h-9"
                            disabled={saving}
                          />
                        </div>
                        <div className="min-w-0 space-y-1.5">
                          <Label
                            htmlFor={`shipping-unit-${draft.id}`}
                            className="text-xs text-muted-foreground"
                          >
                            Unidad
                          </Label>
                          <Select
                            items={unitOptions.map((unit) => ({
                              label: unit,
                              value: unit,
                            }))}
                            value={draft.unit || null}
                            onValueChange={(value) =>
                              updateDraft(draft.id, { unit: value ?? "" })
                            }
                            disabled={saving || !draft.weight.trim()}
                          >
                            <SelectTrigger
                              id={`shipping-unit-${draft.id}`}
                              className="h-11 w-full sm:h-9"
                            >
                              <SelectValue placeholder="Unidad" />
                            </SelectTrigger>
                            <SelectContent>
                              {unitOptions.map((unit) => (
                                <SelectItem
                                  key={unit}
                                  value={unit}
                                  className="min-h-11 sm:min-h-0"
                                >
                                  {unit}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  </fieldset>
                ))}
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-border bg-muted/50 px-5 py-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-11 sm:h-9"
              onClick={() => handleOpenChange(false)}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={saving}>
              {saving ? "Guardando..." : "Guardar cambios"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
