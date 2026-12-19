import { useEffect, useState } from "react";
import type { Customer } from "../$customerId";
import { neon } from "../../../lib/neon";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../components/ui/dialog";
import { Label } from "../../../components/ui/label";
import { Input } from "../../../components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../components/ui/select";
import { Button } from "../../../components/ui/button";

const PHONE_PREFIXES = ["+58", "+1", "+57"];

// Un teléfono guardado sin prefijo conocido se conserva íntegro en el campo
// local para que la edición no lo trunque.
const splitPhone = (phone: string | null): { code: string; local: string } => {
  const match = phone?.match(/^(\+\d{1,3})\s+(.*)$/);
  if (match && PHONE_PREFIXES.includes(match[1])) {
    return { code: match[1], local: match[2] };
  }
  const prefixed = PHONE_PREFIXES.find((p) => phone?.startsWith(p));
  if (prefixed) {
    return { code: prefixed, local: phone!.slice(prefixed.length).trim() };
  }
  return { code: "+58", local: phone ?? "" };
};

export function EditCustomerModal({
  open,
  setIsOpen,
  customer,
}: {
  customer?: Customer;
  open: boolean;
  setIsOpen: (value: boolean) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formCode, setFormCode] = useState("+58");
  const [formPhone, setFormPhone] = useState("");

  useEffect(() => {
    if (!open || !customer) return;
    setFormName(customer.name);
    setFormEmail(customer.email ?? "");
    const { code, local } = splitPhone(customer.phone);
    setFormCode(code);
    setFormPhone(local);
    setSaveError("");
  }, [open, customer]);

  const handleSave = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!customer) return;
    setSaving(true);
    setSaveError("");
    try {
      const { error } = await neon
        .from("customers")
        .update({
          name: formName.trim(),
          email: formEmail.trim() || null,
          phone: formPhone.trim() ? `${formCode} ${formPhone.trim()}` : null,
        })
        .eq("customer_id", customer.customer_id);

      if (error) throw error;
      setIsOpen(false);
      // SOLUCION CHINA :D
      window.location.reload();
    } catch {
      setSaveError("No se pudo guardar los cambios. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setIsOpen}>
      <DialogContent className="max-w-md p-0 sm:max-w-lg">
        <DialogHeader className="space-y-1.5 px-6 pt-6">
          <DialogTitle>Editar cliente</DialogTitle>
          <DialogDescription>
            Actualiza el nombre, el correo o el teléfono de contacto del
            cliente.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Nombre completo</Label>
              <Input
                id="edit-name"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-email">Correo electrónico</Label>
              <Input
                id="edit-email"
                type="email"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-phone">Teléfono / WhatsApp</Label>
            <div className="flex gap-2">
              <Select
                value={formCode}
                onValueChange={(value) => setFormCode(value ?? "+58")}
              >
                <SelectTrigger
                  size="sm"
                  className="w-20 shrink-0"
                  aria-label="Código de país"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="+58">+58</SelectItem>
                  <SelectItem value="+1">+1</SelectItem>
                  <SelectItem value="+57">+57</SelectItem>
                </SelectContent>
              </Select>
              <Input
                id="edit-phone"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="414-0000000"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Déjalo vacío si el cliente no tiene teléfono registrado.
            </p>
          </div>

          {saveError && (
            <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-center text-sm text-destructive">
              {saveError}
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving || !formName.trim()}>
              {saving ? "Guardando..." : "Guardar cambios"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
