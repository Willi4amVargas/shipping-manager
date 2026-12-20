import { useCallback, useEffect, useState, type FormEvent } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { neon } from "../../lib/neon";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { hasError, rowsFrom } from "../orders/data";
import { parseDecimal, roundMoney } from "../orders/calculations";
import type { OrderStatus } from "../orders/types";
import { ConfirmDeleteDialog } from "../../components/confirm-delete-dialog";

type PaymentFormProps = {
  orderId: number;
  status: OrderStatus | null;
  payment?: {
    payment_id: number;
    payment_date: string | null;
    currency: string;
    payment_method: string;
    reference_number: string | null;
    total_payment: number;
  };
  onSaved: (notice?: string) => void;
  onCancel?: () => void;
};

type SettingRow = {
  setting_key: string;
  setting_value: string;
};

const pad = (value: number) => String(value).padStart(2, "0");

const nowInputValue = () => {
  const date = new Date();
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const formatToLocalInput = (value: string | null) => {
  if (!value) return nowInputValue();
  return value.replace(" ", "T").slice(0, 16);
};

const normalizeCoins = (raw: string | undefined) => {
  const parsed = raw
    ? raw
        .split(",")
        .map((entry) => entry.trim().toUpperCase())
        .filter(Boolean)
        .filter((entry, index, all) => all.indexOf(entry) === index)
    : [];
  return parsed.includes("USD") ? parsed : ["USD", ...parsed];
};

export function PaymentForm({
  orderId,
  status,
  payment,
  onSaved,
  onCancel,
}: PaymentFormProps) {
  const [coins, setCoins] = useState<string[]>(["USD"]);
  const [loadingCoins, setLoadingCoins] = useState(true);
  const [coinsError, setCoinsError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);

  const initialDate = payment
    ? formatToLocalInput(payment.payment_date)
    : nowInputValue();
  const initialCurrency = payment ? payment.currency : "USD";
  const initialMethod = payment ? (payment.payment_method ?? "") : "";
  const initialReference = payment ? (payment.reference_number ?? "") : "";
  const initialTotal = payment ? payment.total_payment.toString() : "";

  const [dateStr, setDateStr] = useState(initialDate);
  const [currency, setCurrency] = useState(initialCurrency);
  const [method, setMethod] = useState(initialMethod);
  const [reference, setReference] = useState(initialReference);
  const [total, setTotal] = useState(initialTotal);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const loadCoins = useCallback(async () => {
    setLoadingCoins(true);
    setCoinsError(false);
    try {
      const response = await neon
        .from("settings")
        .select("*")
        .eq("setting_key", "coins");
      if (hasError(response)) throw response.error;
      const rows = rowsFrom<SettingRow>(response);
      const list = normalizeCoins(rows[0]?.setting_value);
      setCoins(list);
      if (payment && !list.includes(payment.currency)) {
        setCurrency(payment.currency);
      } else {
        setCurrency(list[0] ?? "USD");
      }
    } catch {
      setCoins(["USD"]);
      setCurrency(payment ? payment.currency : "USD");
      setCoinsError(true);
    } finally {
      setLoadingCoins(false);
    }
  }, [payment]);

  useEffect(() => {
    void loadCoins();
  }, [loadCoins]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    const parsed = parseDecimal(total);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setFormError("El total debe ser un número mayor que cero.");
      return;
    }
    if (!currency) {
      setFormError("Selecciona una moneda.");
      return;
    }

    setSaving(true);
    try {
      if (payment) {
        const response = await neon
          .from("payments")
          .update({
            payment_date: `${dateStr}:00`,
            currency,
            payment_method: method.trim(),
            reference_number: reference.trim() || null,
            total_payment: roundMoney(parsed),
          })
          .eq("payment_id", payment.payment_id)
          .select("payment_id");
        if (hasError(response) || rowsFrom(response).length !== 1) {
          throw new Error("No se pudo actualizar el abono.");
        }

        let notice: string | undefined;
        if (status === "pending") {
          try {
            const update = await neon
              .from("orders")
              .update({ status: "partially_paid" })
              .eq("order_id", orderId)
              .select("order_id");
            if (hasError(update)) {
              notice =
                "El abono se actualizó, pero el estado no se pudo actualizar.";
            }
          } catch {
            notice =
              "El abono se actualizó, pero el estado no se pudo actualizar.";
          }
        }

        onSaved(notice);
      } else {
        const response = await neon.from("payments").insert({
          order_id: orderId,
          payment_date: `${dateStr}:00`,
          currency,
          payment_method: method.trim(),
          reference_number: reference.trim() || null,
          total_payment: roundMoney(parsed),
        });
        if (hasError(response)) throw response.error;

        let notice: string | undefined;
        if (status === "pending") {
          try {
            const update = await neon
              .from("orders")
              .update({ status: "partially_paid" })
              .eq("order_id", orderId)
              .select("order_id");
            if (hasError(update)) {
              notice =
                "El pago se guardó, pero el estado no se pudo actualizar.";
            }
          } catch {
            notice = "El pago se guardó, pero el estado no se pudo actualizar.";
          }
        }

        onSaved(notice);
      }
    } catch {
      setFormError("No se pudo guardar el abono. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!payment) return;
    setDeleteError("");
    setDeleting(true);
    try {
      const response = await neon
        .from("payments")
        .delete()
        .eq("payment_id", payment.payment_id)
        .select("payment_id");
      if (hasError(response) || rowsFrom(response).length !== 1) {
        throw new Error("No se pudo eliminar el abono.");
      }

      let notice: string | undefined;
      if (status === "partially_paid") {
        try {
          const remainingResponse = await neon
            .from("payments")
            .select("payment_id")
            .eq("order_id", orderId)
            .neq("payment_id", payment.payment_id);
          if (hasError(remainingResponse)) {
            throw remainingResponse.error;
          }
          const remaining = rowsFrom<{ payment_id: number }>(remainingResponse);
          if (remaining.length === 0) {
            const update = await neon
              .from("orders")
              .update({ status: "pending" })
              .eq("order_id", orderId)
              .select("order_id");
            if (hasError(update)) {
              notice =
                "El abono se eliminó, pero el estado no se pudo actualizar.";
            }
          }
        } catch {
          notice = "El abono se eliminó, pero el estado no se pudo actualizar.";
        }
      }

      onSaved(notice);
    } catch {
      setDeleteError("No se pudo eliminar el abono. Intenta de nuevo.");
    } finally {
      setDeleting(false);
    }
  };

  const formattedTotal = payment ? payment.total_payment.toString() : "";

  if (showDeleteConfirmation) {
    return (
      <ConfirmDeleteDialog
        open={true}
        onOpenChange={(next) => {
          if (!deleting) setShowDeleteConfirmation(next);
        }}
        title="Eliminar abono"
        description={`Se eliminará el abono de ${formatMoneyDisplay(payment?.total_payment ?? 0, currency)}. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar abono"
        onConfirm={handleDeleteConfirm}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-2">
      <div className="space-y-1.5">
        <Label htmlFor="payment-date">Fecha</Label>
        <Input
          id="payment-date"
          type="datetime-local"
          value={dateStr}
          onChange={(event) => setDateStr(event.target.value)}
          className="h-11 sm:h-9"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payment-currency">Moneda</Label>
        {loadingCoins ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <RefreshCw aria-hidden="true" className="size-4 animate-spin" />
            Cargando monedas...
          </p>
        ) : (
          <Select
            value={currency}
            onValueChange={(value) => setCurrency(value ?? "USD")}
          >
            <SelectTrigger id="payment-currency" className="h-11 w-full sm:h-9">
              <SelectValue placeholder="Moneda" />
            </SelectTrigger>
            <SelectContent>
              {coins.map((coin) => (
                <SelectItem
                  key={coin}
                  value={coin}
                  className="min-h-11 sm:min-h-0"
                >
                  {coin}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {coinsError && (
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>No se pudieron cargar las monedas. Se usará USD.</span>
            <button
              type="button"
              onClick={() => void loadCoins()}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Reintentar
            </button>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payment-method">
          Método de pago{" "}
          <span className="font-normal text-muted-foreground">(opcional)</span>
        </Label>
        <Input
          id="payment-method"
          value={method}
          onChange={(event) => setMethod(event.target.value)}
          placeholder="Ej.: Zelle"
          className="h-11 sm:h-9"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payment-reference">
          Referencia{" "}
          <span className="font-normal text-muted-foreground">(opcional)</span>
        </Label>
        <Input
          id="payment-reference"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          placeholder="Número de la transacción"
          className="h-11 sm:h-9"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payment-total">Total</Label>
        <Input
          id="payment-total"
          inputMode="decimal"
          required
          value={formattedTotal}
          onChange={(event) => setTotal(event.target.value)}
          placeholder="0,00"
          className="h-11 sm:h-9"
        />
      </div>

      {formError && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-card px-3 py-2 text-sm text-destructive"
        >
          {formError}
        </p>
      )}

      {deleteError && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-card px-3 py-2 text-sm text-destructive"
        >
          {deleteError}
        </p>
      )}
      <div className="flex w-full flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-stretch">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full min-w-0 whitespace-normal px-3 text-center sm:h-9 sm:flex-1"
            onClick={onCancel}
            disabled={deleting || saving}
          >
            Volver
          </Button>
        )}
        <Button
          type="submit"
          className="h-11 w-full min-w-0 whitespace-normal px-3 text-center sm:h-9 sm:flex-1"
          disabled={saving || loadingCoins}
        >
          {saving
            ? "Guardando..."
            : payment
              ? "Guardar cambios"
              : "Guardar pago"}
        </Button>
      </div>
      {payment && (
          <Button
            type="button"
            variant="ghost"
            className="h-10 w-full text-destructive hover:bg-destructive/10 hover:text-destructive sm:h-9"
            onClick={() => setShowDeleteConfirmation(true)}
            disabled={deleting || saving}
          >
            {deleting ? "Eliminando..." : "Eliminar abono"}
          </Button>
        )}
    </form>
  );
}

const formatMoneyDisplay = (value: number, currency: string) => {
  try {
    return new Intl.NumberFormat("es-VE", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
    }).format(roundMoney(value));
  } catch {
    return `${currency || "USD"} ${roundMoney(value).toFixed(2)}`;
  }
};
