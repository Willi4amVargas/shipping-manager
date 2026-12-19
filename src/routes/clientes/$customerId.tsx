import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Mail,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  ShieldAlert,
} from "lucide-react";
import { cn } from "cn";
import { neon } from "../../lib/neon";
import { Button, buttonVariants } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { formatCurrency } from "../../features/orders/calculations";
import {
  formatMoney,
  formatStoredDate,
  paymentMethodLabel,
} from "../../features/orders/payments";
import { OrderStatusBadge } from "../../features/orders/order-status-badge";
import { ORDER_STATUS_OPTIONS } from "../../features/orders/data";
import type { OrderStatus } from "../../features/orders/types";
import { EditCustomerModal } from "./-components/EditCustomerDialog";

const getCustomer = (id: number) =>
  neon.from("customers").select("*").eq("customer_id", id).maybeSingle();

const getCustomerOrders = (id: number) =>
  neon
    .from("orders")
    .select("*, order_items(*), payments(*)")
    .eq("customer_id", id)
    .order("order_date", { ascending: false });

const getSettings = () => neon.from("settings").select("*");

export type Customer = NonNullable<
  Awaited<ReturnType<typeof getCustomer>>["data"]
>;
export type CustomerOrder = NonNullable<
  Awaited<ReturnType<typeof getCustomerOrders>>["data"]
>[number];
export type CustomerPayment = NonNullable<CustomerOrder["payments"]>[number];

type StatusFilter = "all" | OrderStatus;

const STATUS_FILTER_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Todas" },
  ...ORDER_STATUS_OPTIONS,
];

const SKELETON = "animate-pulse motion-reduce:animate-none rounded bg-muted";

const formatVES = (usd: number, rate: number) =>
  new Intl.NumberFormat("es-VE", {
    style: "currency",
    currency: "VES",
    minimumFractionDigits: 2,
  }).format(usd * rate);

const getInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "?";

const groupPaymentsByCurrency = (
  payments: CustomerPayment[] | null | undefined,
) => {
  const totals = new Map<string, number>();
  for (const payment of payments ?? []) {
    const currency = (payment.currency ?? "").trim().toUpperCase() || "USD";
    totals.set(currency, (totals.get(currency) ?? 0) + payment.total_payment);
  }
  return [...totals.entries()]
    .map(([currency, total]) => ({ currency, total }))
    .sort((a, b) => {
      if (a.currency === "USD") return -1;
      if (b.currency === "USD") return 1;
      return a.currency.localeCompare(b.currency);
    });
};

export const Route = createFileRoute("/clientes/$customerId")({
  component: ClienteFicha,
});

function ClienteFicha() {
  const { customerId } = Route.useParams();
  return <ClienteFichaLoader key={customerId} rawCustomerId={customerId} />;
}

function ClienteFichaLoader({ rawCustomerId }: { rawCustomerId: string }) {
  const id = Number(rawCustomerId);
  const validId = Number.isInteger(id) && id > 0;

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [bcvRate, setBcvRate] = useState<number | null>(null);
  const [paymentInfo, setPaymentInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(validId);
  const [error, setError] = useState(false);
  const [notFound, setNotFound] = useState(!validId);
  const [requestKey, setRequestKey] = useState(0);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(
    null,
  );

  const [copied, setCopied] = useState(false);
  const [statementDate] = useState(() =>
    new Date().toLocaleDateString("es-VE"),
  );

  const [editing, setEditing] = useState(false);

  const copiedTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!validId) return;
    let cancelled = false;

    void Promise.all([getCustomer(id), getCustomerOrders(id), getSettings()])
      .then(([customerRes, ordersRes, settingsRes]) => {
        if (cancelled) return;
        if (customerRes.error) throw customerRes.error;
        if (ordersRes.error) throw ordersRes.error;
        if (settingsRes.error) throw settingsRes.error;

        const customerData = customerRes.data;
        if (!customerData) {
          setNotFound(true);
          return;
        }
        setCustomer(customerData);
        setOrders(ordersRes.data ?? []);

        const settingsRows = settingsRes.data ?? [];
        const rateValue = settingsRows.find(
          (s) => s.setting_key === "bcv_rate",
        )?.setting_value;
        const parsedRate = Number.parseFloat(rateValue ?? "");
        setBcvRate(
          Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : null,
        );
        const paymentValue = settingsRows.find(
          (s) => s.setting_key === "payment_info",
        )?.setting_value;
        setPaymentInfo(paymentValue?.trim() ? paymentValue : null);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, validId, requestKey]);

  const retry = () => {
    setLoading(true);
    setError(false);
    setNotFound(false);
    setRequestKey((value) => value + 1);
  };

  const totalInvoiced = useMemo(
    () => orders.reduce((sum, order) => sum + order.grand_total, 0),
    [orders],
  );

  const paidUSDTotal = useMemo(() => {
    let total = 0;
    for (const order of orders) {
      for (const payment of order.payments ?? []) {
        if ((payment.currency ?? "").trim().toUpperCase() === "USD") {
          total += payment.total_payment;
        }
      }
    }
    return total;
  }, [orders]);

  const balanceUSD = useMemo(
    () => Math.max(0, totalInvoiced - paidUSDTotal),
    [totalInvoiced, paidUSDTotal],
  );

  const activeOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.status === "pending" || order.status === "partially_paid",
      ),
    [orders],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: orders.length };
    for (const order of orders) {
      const status = order.status ?? "pending";
      counts[status] = (counts[status] ?? 0) + 1;
    }
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (filter === "all") return orders;
    return orders.filter((order) => order.status === filter);
  }, [orders, filter]);

  const whatsappMessage = useMemo(() => {
    if (!customer) return "";
    const lines: string[] = [];
    lines.push(
      `CrossBorder Hub - Estado de cuenta - Fecha: ${statementDate}`,
      "",
    );
    lines.push(`Cliente: ${customer.name}`);
    lines.push(`Saldo pendiente: ${formatCurrency(balanceUSD)}`);
    if (bcvRate != null) {
      lines.push(`Equivalente en ${formatVES(balanceUSD, bcvRate)}`);
    }
    lines.push("");
    if (activeOrders.length > 0) {
      lines.push("Datos de la orden activa:");
      for (const order of activeOrders) {
        for (const [index, item] of order.order_items.entries()) {
          lines.push(
            `${index + 1}. ${item.description}\n${item.quantity} (${item.store})`,
          );
        }
      }
    } else {
      lines.push("Sin órdenes activas.");
    }
    if (paymentInfo) {
      lines.push("", "Datos de pago:", paymentInfo);
    }
    lines.push(
      "",
      "Al realizar el abono, envía la captura o el número de referencia. Gracias.",
    );
    return lines.join("\n");
  }, [customer, activeOrders, balanceUSD, bcvRate, paymentInfo, statementDate]);

  const whatsappUrl = customer?.phone
    ? `https://wa.me/${customer.phone.replace(/\D/g, "")}?text=${encodeURIComponent(whatsappMessage)}`
    : null;

  const copyText = () => {
    navigator.clipboard.writeText(whatsappMessage).catch(() => {});
    setCopied(true);
    if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return <CustomerSkeleton />;
  }

  if (error || notFound || !customer) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <ShieldAlert aria-hidden="true" className="size-8 text-destructive" />
        <h1 className="text-lg font-semibold">
          {notFound ? "Cliente no encontrado" : "No se pudo cargar la ficha"}
        </h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          {notFound
            ? `El cliente #CUST-${rawCustomerId} no existe o fue eliminado del sistema.`
            : "Verifica tu conexión e inténtalo otra vez."}
        </p>
        <div className="mt-3 flex gap-2">
          {error && (
            <Button variant="outline" onClick={retry}>
              Reintentar
            </Button>
          )}
          <Link
            to="/clientes"
            className={cn(
              buttonVariants({ variant: "outline", className: "h-11 sm:h-9" }),
            )}
          >
            <ChevronLeft aria-hidden="true" /> Ir al directorio
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-muted/30 text-foreground">
      {/* Barra superior limpia */}
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/80">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Link
              to="/clientes"
              className={cn(
                buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className: "-ml-2 h-9 gap-1.5 text-foreground",
                }),
              )}
            >
              <ChevronLeft aria-hidden="true" className="size-4" /> Directorio
            </Link>
            <span aria-hidden="true" className="hidden text-border sm:inline">
              /
            </span>
            <span className="hidden truncate font-medium text-foreground sm:inline">
              {customer.name}
            </span>
          </div>

          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1.5"
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden="true" className="size-3.5" /> Editar perfil
          </Button>
        </div>
      </header>

      {/* Layout principal de 2 columnas */}
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 p-4 lg:p-6">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Columna Izquierda: Ficha del cliente y métricas financieras */}
          <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-4">
            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
              {/* Cabecera del perfil */}
              <div className="flex items-start gap-3.5 p-5">
                <div
                  aria-hidden="true"
                  className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
                >
                  {getInitials(customer.name)}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="truncate text-base font-semibold tracking-tight text-foreground">
                      {customer.name}
                    </h1>
                    <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                      #{customer.customer_id}
                    </span>
                  </div>

                  <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {customer.phone && (
                      <p className="flex items-center gap-2">
                        <Phone
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                        <span className="truncate">{customer.phone}</span>
                      </p>
                    )}
                    {customer.email && (
                      <p className="flex items-center gap-2">
                        <Mail
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                        <span className="truncate">{customer.email}</span>
                      </p>
                    )}
                    {!customer.phone && !customer.email && (
                      <p>Sin datos de contacto</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Cuadrícula de métricas calculadas */}
              <div className="grid grid-cols-2 divide-x divide-y divide-border border-t border-border">

                <div className="p-3.5">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Órdenes activas
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums">
                    {activeOrders.length}
                  </p>
                </div>

                <div className="p-3.5">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Total órdenes
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums">
                    {orders.length}
                  </p>
                </div>
              </div>

              {/* Acciones de estado de cuenta */}
              <div className="space-y-2 border-t border-border p-4">
                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      buttonVariants({
                        className:
                          "h-10 w-full gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500",
                      }),
                    )}
                  >
                    <MessageCircle aria-hidden="true" className="size-4" />
                    Enviar estado por WhatsApp
                  </a>
                )}
                <Button
                  variant="outline"
                  className="h-9 w-full gap-2"
                  onClick={copyText}
                >
                  {copied ? (
                    <>
                      <Check
                        aria-hidden="true"
                        className="size-3.5 text-emerald-600"
                      />
                      Estado copiado
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="size-3.5" />
                      Copiar estado de cuenta
                    </>
                  )}
                </Button>
              </div>
            </section>
          </aside>

          {/* Columna Derecha: Historial de órdenes */}
          <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs lg:col-span-8">
            <div className="space-y-3 border-b border-border p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold tracking-tight">
                    Historial de órdenes
                  </h2>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                    {filteredOrders.length}
                  </span>
                </div>
              </div>

              {/* Pills de filtro rápido por estado */}
              <div
                role="tablist"
                aria-label="Filtrar órdenes por estado"
                className="flex flex-wrap gap-1.5"
              >
                {STATUS_FILTER_OPTIONS.map((option) => {
                  const count = statusCounts[option.value] ?? 0;
                  const isSelected = filter === option.value;
                  if (option.value !== "all" && count === 0) return null;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setFilter(option.value)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <span>{option.label}</span>
                      <span
                        className={cn(
                          "tabular-nums",
                          isSelected
                            ? "text-primary-foreground/80"
                            : "text-muted-foreground",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {orders.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 px-6 py-12 text-center">
                <Package
                  aria-hidden="true"
                  className="size-8 text-muted-foreground/50"
                />
                <p className="text-sm font-medium text-foreground">
                  Sin órdenes registradas
                </p>
                <p className="max-w-xs text-xs text-muted-foreground">
                  Este cliente aún no tiene órdenes asociadas en el historial.
                </p>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm text-muted-foreground">
                  No hay órdenes con el estado seleccionado.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {filteredOrders.map((order) => {
                  const items = order.order_items ?? [];
                  const firstItem = items[0];
                  const extraItemsCount = Math.max(0, items.length - 1);

                  return (
                    <li key={order.order_id}>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="group flex w-full flex-col gap-3 p-4 text-left transition-colors hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5"
                      >
                        {/* Bloque izquierdo: ID, fecha y resumen real de artículos */}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold tabular-nums">
                              Orden #{order.order_id}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {formatStoredDate(order.order_date)}
                            </span>
                            <OrderStatusBadge status={order.status} />
                          </div>

                          {firstItem ? (
                            <p className="truncate text-xs text-muted-foreground">
                              <span className="font-medium text-foreground/90">
                                {firstItem.description ||
                                  "Artículo sin descripción"}
                              </span>
                              {firstItem.store ? ` · ${firstItem.store}` : ""}
                              {extraItemsCount > 0
                                ? ` (+${extraItemsCount} ${extraItemsCount === 1 ? "artículo más" : "artículos más"})`
                                : ""}
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              Sin artículos detallados
                            </p>
                          )}
                        </div>

                        {/* Bloque derecho: Total, Saldo y flecha */}
                        <div className="flex shrink-0 items-center justify-between gap-4 border-t border-border/60 pt-2.5 sm:justify-end sm:border-t-0 sm:pt-0">
                          <div className="sm:text-right">
                            <p className="text-sm font-semibold tabular-nums">
                              {formatCurrency(order.grand_total)}
                            </p>
                          </div>

                          <ChevronRight
                            aria-hidden="true"
                            className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                          />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </main>

      <EditCustomerModal
        open={editing}
        setIsOpen={setEditing}
        customer={customer}
      />

      <Dialog
        open={selectedOrder != null}
        onOpenChange={(open) => {
          if (!open) setSelectedOrder(null);
        }}
      >
        {selectedOrder && <OrderDialogContent order={selectedOrder} />}
      </Dialog>
    </div>
  );
}

function CustomerSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto w-full max-w-6xl min-w-0 p-4 lg:p-6"
    >
      <span className="sr-only">Cargando datos del cliente</span>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-4">
          <div className="flex items-center gap-3">
            <div className={cn(SKELETON, "size-11 rounded-full")} />
            <div className="flex-1 space-y-2">
              <div className={cn(SKELETON, "h-4 w-32")} />
              <div className={cn(SKELETON, "h-3 w-40")} />
            </div>
          </div>
          <div className="mt-5 border-t border-border pt-4">
            <div className={cn(SKELETON, "h-3 w-24")} />
            <div className={cn(SKELETON, "mt-2 h-8 w-36")} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4">
            <div className={cn(SKELETON, "h-10 w-full")} />
            <div className={cn(SKELETON, "h-10 w-full")} />
            <div className={cn(SKELETON, "h-10 w-full")} />
            <div className={cn(SKELETON, "h-10 w-full")} />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-8">
          <div className={cn(SKELETON, "h-5 w-36")} />
          <div className="mt-4 space-y-3">
            {[0, 1, 2].map((index) => (
              <div key={index} className={cn(SKELETON, "h-16 w-full")} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderDialogContent({ order }: { order: CustomerOrder }) {
  const items = order.order_items ?? [];
  const payments = order.payments ?? [];
  const byCurrency = groupPaymentsByCurrency(payments);

  return (
    <DialogContent className="max-h-[85dvh] max-w-lg overflow-hidden p-0 sm:max-w-xl">
      <DialogHeader className="border-b border-border px-5 py-4 pr-12">
        <DialogTitle className="flex flex-wrap items-center gap-2">
          Orden #{order.order_id}
          <OrderStatusBadge status={order.status} />
        </DialogTitle>
        <DialogDescription>
          {formatStoredDate(order.order_date)}
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[calc(85dvh-8.5rem)] overflow-y-auto px-5 py-4">
        <section aria-labelledby="order-products-title">
          <h3 id="order-products-title" className="text-sm font-semibold">
            Productos
          </h3>
          {items.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Sin productos registrados.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {items.map((item) => (
                <li
                  key={item.item_id}
                  className="flex items-start justify-between gap-3 py-2"
                >
                  <div className="min-w-0 max-h-[50dvh] overflow-y-auto">
                    <p className="text-sm font-medium truncate">
                      {item.description || "Sin descripción"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {item.store ? `${item.store} · ` : ""}
                      {item.quantity} x {formatCurrency(item.unit_price)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-medium tabular-nums">
                    {formatCurrency(item.subtotal)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="order-total-title"
          className="mt-4 border-t border-border pt-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h3
              id="order-total-title"
              className="text-sm font-semibold text-muted-foreground"
            >
              Total
            </h3>
            <p className="text-base font-semibold tabular-nums">
              {formatCurrency(order.grand_total)}
            </p>
          </div>
        </section>

        <section
          aria-labelledby="order-payments-title"
          className="mt-4 border-t border-border pt-4"
        >
          <h3 id="order-payments-title" className="text-sm font-semibold">
            Pagos
          </h3>
          {payments.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Sin pagos registrados.
            </p>
          ) : (
            <>
              <ul className="mt-2 divide-y divide-border">
                {payments.map((payment) => (
                  <li
                    key={payment.payment_id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm">
                        {paymentMethodLabel(payment.payment_method)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatStoredDate(payment.payment_date)}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-medium tabular-nums">
                      {formatMoney(payment.total_payment, payment.currency)}
                    </p>
                  </li>
                ))}
              </ul>

              <div className="mt-2 border-t border-border pt-3">
                <p className="text-xs text-muted-foreground">Total abonado</p>
                <ul className="mt-1 space-y-1">
                  {byCurrency.map(({ currency, total }) => (
                    <li
                      key={currency}
                      className="flex items-center justify-between gap-3 text-sm tabular-nums"
                    >
                      <span className="text-muted-foreground">{currency}</span>
                      <span className="font-medium">
                        {formatMoney(total, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </section>
      </div>
    </DialogContent>
  );
}
