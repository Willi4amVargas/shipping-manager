import { useEffect, useMemo, useState } from "react"
import { Link, createFileRoute } from "@tanstack/react-router"
import { Pencil, Plus, RefreshCw, ShieldAlert, Truck } from "lucide-react"
import { Button } from "../../components/ui/button"
import { Label } from "../../components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select"
import { CreateShippingDialog } from "../../features/shipping/create-shipping-dialog"
import { loadShippingList } from "../../features/shipping/data"
import { EditShippingDialog } from "../../features/shipping/edit-shipping-dialog"
import { ShippingOverallStatusBadge } from "../../features/shipping/shipping-status-badge"
import type { ShippingListItem } from "../../features/shipping/types"
import type { StoreOption } from "../../features/stores/types"

type StatusFilter = "pending" | "all"

const FILTER_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "pending", label: "Pendientes" },
  { value: "all", label: "Todos" },
]

const matchesFilter = (
  shipping: ShippingListItem,
  filter: StatusFilter,
) => filter === "all" || shipping.overallStatus === filter

export const Route = createFileRoute("/pedidos/")({
  component: Pedidos,
})

function Pedidos() {
  const [shippings, setShippings] = useState<ShippingListItem[]>([])
  const [stores, setStores] = useState<StoreOption[]>([])
  const [units, setUnits] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [requestKey, setRequestKey] = useState(0)
  const [filter, setFilter] = useState<StatusFilter>("pending")
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<ShippingListItem | null>(null)

  useEffect(() => {
    let cancelled = false

    void loadShippingList()
      .then((result) => {
        if (cancelled) return
        setShippings(result.shippings)
        setStores(result.stores)
        setUnits(result.units)
        setError(false)
      })
      .catch(() => {
        if (cancelled) return
        setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [requestKey])

  const retry = () => {
    setLoading(true)
    setError(false)
    setRequestKey((value) => value + 1)
  }

  const reload = () => {
    setLoading(true)
    setError(false)
    setRequestKey((value) => value + 1)
  }

  const filteredShippings = useMemo(
    () => shippings.filter((shipping) => matchesFilter(shipping, filter)),
    [shippings, filter],
  )

  const pendingCount = useMemo(
    () =>
      shippings.filter(
        (shipping) => shipping.overallStatus === "pending",
      ).length,
    [shippings],
  )

  const handleFilterChange = (value: string | null) => {
    const next = FILTER_OPTIONS.find((option) => option.value === value)?.value
    if (next) setFilter(next)
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <header className="shrink-0 border-b border-border px-4 py-3 lg:px-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Pedidos</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {loading
                ? "Cargando..."
                : `${filteredShippings.length} ${
                    filteredShippings.length === 1 ? "pedido" : "pedidos"
                  }`}
            </p>
          </div>
          <Button
            className="h-11 gap-2 sm:h-9"
            onClick={() => setCreateOpen(true)}
          >
            <Plus aria-hidden="true" />
            Pedido
          </Button>
        </div>

        <div className="mt-3 max-w-xs space-y-1.5">
          <Label
            htmlFor="shipping-status-filter"
            className="text-xs text-muted-foreground"
          >
            Estado
          </Label>
          <Select
            items={FILTER_OPTIONS.map((option) => ({
              label: option.label,
              value: option.value,
            }))}
            value={filter}
            onValueChange={handleFilterChange}
            disabled={loading}
          >
            <SelectTrigger
              id="shipping-status-filter"
              className="h-11 w-full sm:h-9"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTER_OPTIONS.map((option) => (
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
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <RefreshCw
              aria-hidden="true"
              className="size-6 animate-spin text-primary motion-reduce:animate-none"
            />
            <p className="text-sm text-muted-foreground">Cargando pedidos...</p>
          </div>
        ) : error ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <ShieldAlert aria-hidden="true" className="size-7 text-destructive" />
            <div>
              <p className="font-medium">No se pudieron cargar los pedidos</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Revisa la conexión e inténtalo de nuevo.
              </p>
            </div>
            <Button variant="outline" className="h-11 sm:h-9" onClick={retry}>
              Reintentar
            </Button>
          </div>
        ) : shippings.length === 0 ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <Truck aria-hidden="true" className="size-7 text-muted-foreground" />
            <div>
              <p className="font-medium">Todavía no hay pedidos</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Crea el primero para agrupar las órdenes de varias tiendas.
              </p>
            </div>
            <Button
              variant="outline"
              className="h-11 sm:h-9"
              onClick={() => setCreateOpen(true)}
            >
              Crear el primer pedido
            </Button>
          </div>
        ) : filteredShippings.length === 0 ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <Truck aria-hidden="true" className="size-7 text-muted-foreground" />
            <div>
              <p className="font-medium">No hay pedidos pendientes</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                {pendingCount === 0 && shippings.length > 0
                  ? "Todos los pedidos registrados están entregados."
                  : "Cambia el filtro para ver los pedidos entregados."}
              </p>
            </div>
            <Button
              variant="outline"
              className="h-11 sm:h-9"
              onClick={() => setFilter("all")}
            >
              Ver todos
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filteredShippings.map((shipping) => (
              <li key={shipping.id} className="flex items-center">
                <Link
                  to="/pedidos/$shippingId"
                  params={{ shippingId: shipping.id }}
                  className="min-w-0 flex-1 px-4 py-3 transition-colors hover:bg-secondary/40 lg:px-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {shipping.description}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {shipping.details.length}{" "}
                        {shipping.details.length === 1 ? "tienda" : "tiendas"} ·{" "}
                        {shipping.orderCount}{" "}
                        {shipping.orderCount === 1 ? "orden" : "órdenes"}
                      </p>
                    </div>
                    <ShippingOverallStatusBadge
                      status={shipping.overallStatus}
                    />
                  </div>
                </Link>
                <button
                  type="button"
                  aria-label={`Editar ${shipping.description}`}
                  onClick={() => setEditing(shipping)}
                  className="mr-3 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
                >
                  <Pencil aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <CreateShippingDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={reload}
      />

      {editing && (
        <EditShippingDialog
          key={editing.id}
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null)
          }}
          shipping={editing}
          stores={stores}
          units={units}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      )}
    </div>
  )
}
