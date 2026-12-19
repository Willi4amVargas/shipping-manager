import { createFileRoute } from "@tanstack/react-router";
import { useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useMemo, useCallback } from "react";
import { Search, Plus, ChevronRight, MoreHorizontal } from "lucide-react";
import { neon } from "../../lib/neon";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Label } from "../../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";

type Customer = {
  customer_id: number;
  name: string;
  email: string | null;
  phone: string | null;
  created_at: string | null;
};

export const Route = createFileRoute("/clientes/")({
  component: Clientes,
});

function Clientes() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);

  const [query, setQuery] = useState("");

  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formCountryCode, setFormCountryCode] = useState("+58");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const response = await neon.from("customers").select("*").order("name", {
        ascending: true,
      });
      const rows = response.data;
      if (!rows) return;
      setCustomers(rows);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return customers;
    return customers.filter((c) => {
      const nameMatch = c.name.toLowerCase().includes(q);
      const emailMatch = (c.email ?? "").toLowerCase().includes(q);
      const phoneMatch = (c.phone ?? "").toLowerCase().includes(q);
      return nameMatch || emailMatch || phoneMatch;
    });
  }, [customers, query]);

  const handleCreate = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreating(true);
    setCreateError("");
    try {
      const fullPhone = formCountryCode + " " + formPhone.trim();
      await neon.from("customers").insert({
        name: formName.trim(),
        email: formEmail.trim() || null,
        phone: fullPhone || null,
      });
      setOpenCreate(false);
      setFormName("");
      setFormEmail("");
      setFormPhone("");
      await fetchCustomers();
    } catch {
      setCreateError("No se pudo crear el cliente. Intenta de nuevo.");
    } finally {
      setCreating(false);
    }
  };

  const initials = (name: string) =>
    name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);

  return (
    <div className="flex flex-1 flex-col bg-background text-foreground">
      {/* Top header: breadcrumb + actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-2 border-b border-border bg-background/50 sticky top-0 z-10 backdrop-blur-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium text-foreground">Clientes</span>
            <ChevronRight className="size-3 text-muted-foreground" />
            <span className="text-muted-foreground">Directorio General</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate({ to: "/pagos" })}
          >
            Registrar Pago
          </Button>
        </div>
      </div>

      {/* Barra de filtros y herramientas */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-4 p-4 border-b border-border bg-background/50">
        <div className="flex w-full lg:w-auto items-center gap-3">
          <div className="relative w-full lg:w-72">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Buscar por nombre, email o teléfono"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button
            onClick={() => setOpenCreate(true)}
            className="flex items-center gap-2"
          >
            <Plus className="size-4" /> Nuevo Cliente
          </Button>
        </div>
      </div>

      {/* Tabla principal de clientes */}
      <div className="flex-1 p-4 overflow-x-auto">
        <div className="rounded-xl border border-border bg-card">
          <div className="w-full overflow-hidden rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Cliente</th>
                  <th className="hidden sm:table-cell px-4 py-2.5 font-medium">
                    Contacto
                  </th>
                  <th className="px-4 py-2.5 font-medium text-right w-16">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {loading ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-8 text-center text-muted-foreground"
                    >
                      Cargando clientes...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-8 text-center text-destructive"
                    >
                      Error al cargar los clientes.
                    </td>
                  </tr>
                ) : filteredCustomers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-8 text-center text-muted-foreground"
                    >
                      No se encontraron clientes.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => (
                    <tr
                      key={c.customer_id}
                      onClick={() =>
                        navigate({
                          to: "/clientes/$customerId",
                          params: {
                            customerId: String(c.customer_id),
                          },
                        })
                      }
                      className="group cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/80 text-xs font-medium text-secondary-foreground">
                            {initials(c.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-medium text-foreground">
                              {c.name}
                            </div>
                            {/* En móvil muestra el email/teléfono debajo del nombre */}
                            {(c.email || c.phone) && (
                              <div className="truncate text-xs text-muted-foreground sm:hidden">
                                {c.email || c.phone}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Columna de contacto en desktop para equilibrar el ancho */}
                      <td className="hidden sm:table-cell px-4 py-2.5 text-muted-foreground">
                        <div className="flex flex-col text-xs">
                          {c.email && <span>{c.email}</span>}
                          {c.phone && (
                            <span className="text-muted-foreground/70">
                              {c.phone}
                            </span>
                          )}
                          {!c.email && !c.phone && (
                            <span className="italic opacity-50">
                              Sin contacto
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-2.5 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-muted-foreground opacity-70 group-hover:opacity-100"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate({
                              to: "/clientes/$customerId",
                              params: {
                                customerId: String(c.customer_id),
                              },
                            });
                          }}
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal: Registrar Nuevo Cliente */}
      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent className="max-w-md sm:max-w-lg p-0">
          {/* Añadimos px-6 pt-6 para que el título y la descripción no queden pegados */}
          <DialogHeader className="px-6 pt-6 space-y-1.5">
            <DialogTitle>Registrar Nuevo Cliente</DialogTitle>
            <DialogDescription>
              Ingresa los datos básicos para agregar al nuevo cliente en el
              sistema.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nombre completo</Label>
                <Input
                  id="name"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Valentina Mendoza Rivas"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Correo electrónico</Label>
                <Input
                  id="email"
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="cliente@email.com"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono / WhatsApp</Label>
              <div className="flex gap-2">
                <Select
                  value={formCountryCode}
                  onValueChange={(value) => setFormCountryCode(value ?? "+58")}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={formCountryCode} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="+58">+58 Venezuela</SelectItem>
                    <SelectItem value="+1">+1 EE. UU.</SelectItem>
                    <SelectItem value="+57">+57 Colombia</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  id="phone"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="414-0001122"
                />
              </div>
            </div>

            {createError && (
              <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-destructive text-sm text-center">
                {createError}
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpenCreate(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={creating || !formName.trim()}>
                {creating ? "Creando..." : "Crear Cliente"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
