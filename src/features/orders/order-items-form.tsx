import { Plus, Trash2 } from "lucide-react"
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
import type { StoreOption } from "../stores/types"
import { formatCurrency, itemSubtotal } from "./calculations"
import type { OrderItemDraft } from "./types"

type OrderItemsFormProps = {
  items: OrderItemDraft[]
  stores: StoreOption[]
  disabled?: boolean
  onChange: (items: OrderItemDraft[]) => void
}

const newDraft = (store: string): OrderItemDraft => ({
  draftId: crypto.randomUUID(),
  store,
  description: "",
  quantity: 1,
  unit_price: "",
})

export function OrderItemsForm({
  items,
  stores,
  disabled = false,
  onChange,
}: OrderItemsFormProps) {
  const defaultStore = stores[0]?.id ?? ""

  const addItem = () => onChange([...items, newDraft(defaultStore)])

  const updateItem = (draftId: string, patch: Partial<OrderItemDraft>) =>
    onChange(
      items.map((item) =>
        item.draftId === draftId ? { ...item, ...patch } : item,
      ),
    )

  const removeItem = (draftId: string) =>
    onChange(items.filter((item) => item.draftId !== draftId))

  return (
    <section
      aria-labelledby="order-products-title"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        <div>
          <h2 id="order-products-title" className="text-sm font-semibold">
            Productos
          </h2>
          <p className="text-xs text-muted-foreground">
            {items.length === 0
              ? "Agrega al menos una línea."
              : `${items.length} ${items.length === 1 ? "línea" : "líneas"}`}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0 gap-2 sm:h-9"
          onClick={addItem}
          disabled={disabled}
        >
          <Plus aria-hidden="true" />
          Agregar
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto border-t border-border">
        {items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            Agrega el primer producto para continuar.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li key={item.draftId} className="space-y-2 px-4 py-3 lg:px-6">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <Label htmlFor={`item-desc-${item.draftId}`} className="sr-only">
                      Descripción
                    </Label>
                    <Input
                      id={`item-desc-${item.draftId}`}
                      value={item.description}
                      onChange={(event) =>
                        updateItem(item.draftId, {
                          description: event.target.value,
                        })
                      }
                      placeholder="Descripción del producto"
                      className="h-11 sm:h-9"
                      disabled={disabled}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0 text-muted-foreground hover:text-destructive sm:size-8"
                    aria-label="Eliminar producto"
                    onClick={() => removeItem(item.draftId)}
                    disabled={disabled}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="min-w-0 space-y-1.5">
                    <Label
                      htmlFor={`item-store-${item.draftId}`}
                      className="text-xs text-muted-foreground"
                    >
                      Tienda
                    </Label>
                    <Select
                      items={stores.map((store) => ({
                        label: store.description,
                        value: store.id,
                      }))}
                      value={item.store}
                      onValueChange={(value) =>
                        updateItem(item.draftId, { store: value ?? defaultStore })
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger
                        id={`item-store-${item.draftId}`}
                        className="h-11 w-full sm:h-9"
                      >
                        <SelectValue placeholder="Tienda" />
                      </SelectTrigger>
                      <SelectContent>
                        {stores.map((store) => (
                          <SelectItem
                            key={store.id}
                            value={store.id}
                            className="min-h-11 sm:min-h-0"
                          >
                            {store.description}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor={`item-qty-${item.draftId}`}
                      className="text-xs text-muted-foreground"
                    >
                      Cantidad
                    </Label>
                    <Input
                      id={`item-qty-${item.draftId}`}
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      value={item.quantity}
                      onChange={(event) => {
                        const quantity = Math.max(
                          1,
                          Math.floor(Number(event.target.value) || 1),
                        )
                        updateItem(item.draftId, { quantity })
                      }}
                      className="h-11 sm:h-9"
                      disabled={disabled}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor={`item-price-${item.draftId}`}
                      className="text-xs text-muted-foreground"
                    >
                      Precio $
                    </Label>
                    <Input
                      id={`item-price-${item.draftId}`}
                      inputMode="decimal"
                      value={item.unit_price}
                      onChange={(event) =>
                        updateItem(item.draftId, {
                          unit_price: event.target.value,
                        })
                      }
                      placeholder="0,00"
                      className="h-11 sm:h-9"
                      disabled={disabled}
                    />
                  </div>
                </div>

                <p className="text-right text-xs text-muted-foreground tabular-nums">
                  {formatCurrency(itemSubtotal(item))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
