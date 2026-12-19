import { useEffect, useState } from "react"
import { neon } from "../../../lib/neon"
import { Button } from "../../../components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../components/ui/dialog"
import { Input } from "../../../components/ui/input"
import { Label } from "../../../components/ui/label"
import { hasError, rowsFrom } from "../../../features/orders/data"
import type { CustomerOption } from "../../../features/orders/types"

type CustomerFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer?: CustomerOption
  onSaved: (customer: CustomerOption) => void
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
}: CustomerFormDialogProps) {
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")

  useEffect(() => {
    if (!open) return
    setName(customer?.name ?? "")
    setPhone(customer?.phone ?? "")
    setEmail(customer?.email ?? "")
    setSaveError("")
  }, [open, customer])

  const handleSave = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaveError("")

    const trimmedName = name.trim()
    if (!trimmedName) {
      setSaveError("Escribe el nombre del cliente.")
      return
    }

    const values = {
      name: trimmedName,
      phone: phone.trim() || null,
      email: email.trim() || null,
    }

    setSaving(true)
    try {
      if (customer) {
        const response = await neon
          .from("customers")
          .update(values)
          .eq("customer_id", customer.customer_id)
        if (hasError(response)) throw response.error
        onSaved({ ...customer, ...values })
      } else {
        const response = await neon
          .from("customers")
          .insert(values)
          .select("customer_id")
        if (hasError(response)) throw response.error
        const [row] = rowsFrom<{ customer_id: number }>(response)
        const customerId = Number(row?.customer_id)
        if (!Number.isInteger(customerId) || customerId <= 0) {
          throw new Error("No se devolvió el identificador del cliente.")
        }
        onSaved({ customer_id: customerId, ...values })
      }
      onOpenChange(false)
    } catch {
      setSaveError("No se pudo guardar el cliente. Intenta de nuevo.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0">
        <DialogHeader className="px-5 pt-5">
          <DialogTitle>{customer ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          <DialogDescription>
            Nombre obligatorio. Teléfono y correo son opcionales.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          <div className="space-y-1.5">
            <Label htmlFor="customer-name">Nombre</Label>
            <Input
              id="customer-name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Carlos Pérez"
              className="h-11 sm:h-9"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="customer-phone">Teléfono / WhatsApp</Label>
            <Input
              id="customer-phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+58 414-0001122"
              className="h-11 sm:h-9"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="customer-email">Correo</Label>
            <Input
              id="customer-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="cliente@email.com"
              className="h-11 sm:h-9"
            />
          </div>

          {saveError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-card px-3 py-2 text-sm text-destructive"
            >
              {saveError}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 sm:h-9"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={saving || !name.trim()}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
