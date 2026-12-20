import { useState, type FormEvent } from "react"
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
import { createShipping } from "./data"

type CreateShippingDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: () => void
}

export function CreateShippingDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateShippingDialogProps) {
  const [description, setDescription] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const handleOpenChange = (nextOpen: boolean) => {
    if (saving) return
    if (!nextOpen) {
      setDescription("")
      setError("")
    }
    onOpenChange(nextOpen)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError("")

    if (!description.trim()) {
      setError("Escribe una descripción para el pedido.")
      return
    }

    setSaving(true)
    try {
      await createShipping(description)
      setDescription("")
      window.dispatchEvent(new Event("shipping:changed"))
      onCreated()
      onOpenChange(false)
    } catch {
      setError("No se pudo crear el pedido. Inténtalo de nuevo.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md p-0">
        <form onSubmit={handleSubmit} noValidate className="contents">
          <DialogHeader className="border-b border-border px-5 py-4 pr-12">
            <DialogTitle>Nuevo pedido</DialogTitle>
            <DialogDescription>
              Ponle un nombre para agrupar las órdenes de varias tiendas.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5 px-5 py-4">
            <Label htmlFor="new-shipping-description">Descripción</Label>
            <Input
              id="new-shipping-description"
              value={description}
              onChange={(event) => {
                setDescription(event.target.value)
                setError("")
              }}
              placeholder="Ej. Pedido de diciembre"
              className="h-11 sm:h-9"
              autoFocus
              disabled={saving}
            />
            {error && (
              <p role="alert" className="pt-1 text-xs text-destructive">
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
            <Button
              type="submit"
              className="h-11 sm:h-9"
              disabled={saving || !description.trim()}
            >
              {saving ? "Creando..." : "Crear pedido"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
