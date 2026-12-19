import { createFileRoute } from "@tanstack/react-router"
import { Link } from "@tanstack/react-router"
import { useCallback, useEffect, useMemo, useState } from "react"
import { ChevronRight, Plus, RefreshCw, Search, ShieldAlert } from "lucide-react"
import { neon } from "../../lib/neon"
import { Button } from "../../components/ui/button"
import { Input } from "../../components/ui/input"
import { hasError, rowsFrom } from "../../features/orders/data"
import type { CustomerOption } from "../../features/orders/types"
import { CustomerFormDialog } from "./-components/CustomerFormDialog"

export const Route = createFileRoute("/clientes/")({
  component: Clientes,
})

function Clientes() {
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [query, setQuery] = useState("")
  const [openCreate, setOpenCreate] = useState(false)

  const fetchCustomers = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const response = await neon
        .from("customers")
        .select("*")
        .order("name", { ascending: true })
      if (hasError(response)) throw response.error
      setCustomers(rowsFrom<CustomerOption>(response))
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchCustomers()
  }, [fetchCustomers])

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    if (!q) return customers
    return customers.filter((customer) =>
      [customer.name, customer.phone ?? "", customer.email ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    )
  }, [customers, query])

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="shrink-0 border-b border-border px-4 py-3 lg:px-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Clientes</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {loading ? "Cargando..." : `${filtered.length} ${filtered.length === 1 ? "cliente" : "clientes"}`}
            </p>
          </div>
          <Button
            onClick={() => setOpenCreate(true)}
            className="h-11 gap-2 sm:h-9"
          >
            <Plus aria-hidden="true" />
            Nuevo
          </Button>
        </div>

        <div className="relative mt-3">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-11 pl-9 sm:h-9"
            placeholder="Buscar por nombre, teléfono o correo"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <RefreshCw
              aria-hidden="true"
              className="size-6 animate-spin text-primary motion-reduce:animate-none"
            />
            <p className="text-sm text-muted-foreground">Cargando clientes...</p>
          </div>
        ) : error ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <ShieldAlert aria-hidden="true" className="size-7 text-destructive" />
            <div>
              <p className="font-medium">No se pudieron cargar los clientes</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Revisa la conexión e inténtalo de nuevo.
              </p>
            </div>
            <Button variant="outline" className="h-11 sm:h-9" onClick={() => void fetchCustomers()}>
              Reintentar
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="font-medium">No se encontraron clientes</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {query ? "Prueba con otro nombre o teléfono." : "Crea el primero para empezar."}
            </p>
            {!query && (
              <Button
                variant="outline"
                className="h-11 sm:h-9"
                onClick={() => setOpenCreate(true)}
              >
                Crear el primer cliente
              </Button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((customer) => (
              <li key={customer.customer_id}>
                <Link
                  to="/clientes/$customerId"
                  params={{ customerId: String(customer.customer_id) }}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-secondary/40 lg:px-6"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {customer.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {customer.phone || customer.email || "Sin contacto"}
                    </p>
                  </div>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <CustomerFormDialog
        open={openCreate}
        onOpenChange={setOpenCreate}
        onSaved={() => void fetchCustomers()}
      />
    </div>
  )
}
