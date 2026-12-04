import { useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Banknote, FileText, Printer, Receipt, Search, UserPlus, Wallet } from "lucide-react";
import { useDashboard } from "@/hooks/use-dashboard";
import { cashDeskQuery, useCashActions } from "@/lib/api";
import {
  cdmxDate,
  cdmxDateTime,
  couponLabel,
  paymentsToCsv,
  periodRange,
  previewTotals,
  splitIva,
  summarize,
  type CashDesk,
  type Payment,
} from "@/lib/cash-model";
import { preInvoiceHtml, printHtml, ticketHtml } from "@/lib/ticket";
import { Badge, Modal, SectionHeading } from "./knights-ui";
import { Button } from "./ui/button";

const m2 = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
const num = (s: string) => {
  const v = parseFloat(s.replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : 0;
};
const errText = (e: unknown) => (e instanceof Error ? e.message : "No se pudo completar");
const REGIMENES = [
  ["601", "601 · General de Ley Personas Morales"],
  ["603", "603 · Personas Morales con fines no lucrativos"],
  ["605", "605 · Sueldos y salarios"],
  ["606", "606 · Arrendamiento"],
  ["612", "612 · Personas Físicas con actividad empresarial"],
  ["616", "616 · Sin obligaciones fiscales"],
  ["621", "621 · Incorporación Fiscal"],
  ["626", "626 · RESICO"],
];
const USOS = [
  ["G03", "G03 · Gastos en general"],
  ["G01", "G01 · Adquisición de mercancías"],
  ["S01", "S01 · Sin efectos fiscales"],
  ["D01", "D01 · Honorarios médicos"],
];
type Dash = ReturnType<typeof useDashboard>["data"];
type Extra = { key: string; kind: "service" | "product"; ref_id: string; qty: number };
type Tab = "cobrar" | "historial" | "corte";
const tabs: { id: Tab; label: string; icon: typeof Wallet }[] = [
  { id: "cobrar", label: "Cobrar ahora", icon: Banknote },
  { id: "historial", label: "Historial ventas", icon: Receipt },
  { id: "corte", label: "Corte de caja + Facturas", icon: FileText },
];

export function CashDeskPanel() {
  const { data } = useDashboard();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("cobrar");
  const [period, setPeriod] = useState<"dia" | "semana" | "mes">("dia");
  const today = cdmxDate();
  const effective = tab === "historial" ? period : tab === "corte" ? "mes" : "dia";
  const range = useMemo(() => periodRange(effective, today), [effective, today]);
  const desk = useQuery({ ...cashDeskQuery(range), placeholderData: keepPreviousData });
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["cash"] }),
      qc.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
  };
  const names = {
    barber: (id: string) => data.barbers.find((b) => b.id === id)?.name ?? id,
    method: (code: string) => desk.data?.methods.find((m) => m.code === code)?.label ?? code,
    client: (id: string | null) =>
      id ? (data.clients.find((c) => c.id === id)?.name ?? "Cliente") : "Mostrador",
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-6">
        {tabs.map((t) => (
          <Button
            key={t.id}
            variant={tab === t.id ? "gold" : "ghost"}
            className="text-xs"
            onClick={() => setTab(t.id)}
          >
            <t.icon />
            {t.label}
          </Button>
        ))}
        {desk.data && (
          <span className="ml-auto self-center text-xs font-bold">
            {desk.data.session ? (
              <span className="text-primary">● CAJA ABIERTA</span>
            ) : (
              <span className="text-muted-foreground">○ CAJA CERRADA</span>
            )}
          </span>
        )}
      </div>
      {desk.error ? (
        <div className="empty-state">
          <p>No se pudo cargar la caja: {errText(desk.error)}</p>
          <p className="text-xs text-muted-foreground mt-2">
            ¿Ya ejecutaste la migración 20261203120000_caja_cobros.sql en Supabase?
          </p>
        </div>
      ) : !desk.data ? (
        <p className="text-muted-foreground py-10">Cargando caja…</p>
      ) : tab === "cobrar" ? (
        <Cobrar
          data={data}
          desk={desk.data}
          today={today}
          names={names}
          onDone={refresh}
          goCorte={() => setTab("corte")}
        />
      ) : tab === "historial" ? (
        <Historial
          data={data}
          desk={desk.data}
          period={period}
          setPeriod={setPeriod}
          names={names}
          onDone={refresh}
        />
      ) : (
        <Corte desk={desk.data} names={names} onDone={refresh} />
      )}
    </div>
  );
}

type Names = {
  barber: (id: string) => string;
  method: (code: string) => string;
  client: (id: string | null) => string;
};

/* ───────────────────────── 1 · COBRAR ───────────────────────── */
function Cobrar({
  data,
  desk,
  today,
  names,
  onDone,
  goCorte,
}: {
  data: Dash;
  desk: CashDesk;
  today: string;
  names: Names;
  onDone: () => Promise<void>;
  goCorte: () => void;
}) {
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState<string | null>(null); // id de cita o "walkin"
  const [ticket, setTicket] = useState<Payment | null>(null);
  const q = query.trim().toLowerCase();
  const appts = data.appointments
    .filter((a) => a.date === today && a.status === "confirmada")
    .sort((a, b) => a.time.localeCompare(b.time))
    .filter(
      (a) =>
        !q ||
        names.client(a.userId).toLowerCase().includes(q) ||
        (data.services.find((s) => s.id === a.serviceId)?.name ?? "").toLowerCase().includes(q) ||
        names.barber(a.barberId).toLowerCase().includes(q) ||
        a.time.includes(q),
    );
  const appt = data.appointments.find((a) => a.id === sel) ?? null;

  if (!desk.session)
    return (
      <div className="bento p-8 text-center">
        <Wallet className="mx-auto mb-3 text-primary" />
        <p className="font-bold">La caja está cerrada</p>
        <p className="text-sm text-muted-foreground mt-1">Abre el turno para poder cobrar.</p>
        <Button variant="gold" className="mt-4" onClick={goCorte}>
          Abrir caja
        </Button>
      </div>
    );
  return (
    <div className="grid xl:grid-cols-[360px_minmax(0,1fr)] gap-6 items-start">
      <div>
        <div className="relative mb-3">
          <Search size={14} className="absolute left-3 top-3.5 text-muted-foreground" />
          <input
            className="form-field !pl-9"
            placeholder="Buscar cliente, servicio, barbero u hora…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button
          variant={sel === "walkin" ? "gold" : "goldOutline"}
          className="w-full mb-3"
          onClick={() => setSel("walkin")}
        >
          <UserPlus />
          Walk-in (sin cita)
        </Button>
        <div className="grid gap-2">
          {appts.length ? (
            appts.map((a) => (
              <button
                key={a.id}
                onClick={() => setSel(a.id)}
                className={`bento p-4 text-left cursor-pointer ${sel === a.id ? "!border-primary" : ""}`}
              >
                <div className="flex justify-between gap-2">
                  <strong className="text-sm">{names.client(a.userId)}</strong>
                  <span className="text-primary font-extrabold text-sm">{a.time}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {data.services.find((s) => s.id === a.serviceId)?.name ?? "Servicio"} ·{" "}
                  {names.barber(a.barberId)} · {m2(a.price)}
                </p>
              </button>
            ))
          ) : (
            <div className="empty-state text-sm">No hay citas pendientes de cobro hoy.</div>
          )}
        </div>
      </div>
      <div>
        {sel === "walkin" || appt ? (
          <Checkout
            key={sel ?? "none"}
            data={data}
            desk={desk}
            appt={appt}
            names={names}
            onPaid={async (p) => {
              setTicket(p);
              setSel(null);
              await onDone();
            }}
          />
        ) : (
          <div className="empty-state">Elige una cita de hoy o abre un walk-in para cobrar.</div>
        )}
      </div>
      <Modal
        open={!!ticket}
        onOpenChange={() => setTicket(null)}
        title={`Cobro registrado ${ticket?.folio ?? ""}`}
        description="Ticket listo para imprimir."
      >
        {ticket && <TicketView p={ticket} names={names} />}
      </Modal>
    </div>
  );
}

function TicketView({ p, names }: { p: Payment; names: Names }) {
  const html = ticketHtml(p, {
    barber: names.barber(p.barber_id),
    method: names.method(p.payment_method),
    client: names.client(p.user_id),
  });
  return (
    <div>
      <div
        className="rounded-2xl bg-white p-4 text-black max-h-[50dvh] overflow-auto"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <Button
        variant="gold"
        className="w-full mt-4"
        onClick={() => {
          try {
            printHtml(`Ticket ${p.folio}`, html);
          } catch (e) {
            toast.error(errText(e));
          }
        }}
      >
        <Printer />
        Imprimir ticket
      </Button>
    </div>
  );
}

function Checkout({
  data,
  desk,
  appt,
  names,
  onPaid,
}: {
  data: Dash;
  desk: CashDesk;
  appt: Dash["appointments"][number] | null;
  names: Names;
  onPaid: (p: Payment) => Promise<void>;
}) {
  const { charge } = useCashActions();
  const [barberId, setBarberId] = useState(appt?.barberId ?? data.barbers[0]?.id ?? "");
  const [clientId, setClientId] = useState("");
  const [extras, setExtras] = useState<Extra[]>([]);
  const [reserved, setReserved] = useState<string[]>([]);
  const [pick, setPick] = useState("");
  const [couponId, setCouponId] = useState("");
  const [tip, setTip] = useState("");
  const [method, setMethod] = useState(desk.methods[0]?.code ?? "efectivo");
  const [received, setReceived] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const userId = appt ? appt.userId : clientId || null;
  const reservations = userId ? data.reservations.filter((r) => r.userId === userId) : [];
  const coupons = userId ? desk.coupons.filter((c) => c.user_id === userId) : [];
  const coupon = coupons.find((c) => c.id === couponId) ?? null;

  const price = (kind: "service" | "product", id: string) =>
    (kind === "service" ? data.services : data.products).find((x) => x.id === id);
  const lines = [
    ...(appt
      ? [
          {
            key: "appt",
            kind: "service" as const,
            name: price("service", appt.serviceId)?.name ?? "Servicio",
            unitPrice: appt.price,
            qty: 1,
          },
        ]
      : []),
    ...extras.map((x) => ({
      key: x.key,
      kind: x.kind,
      name: price(x.kind, x.ref_id)?.name ?? x.ref_id,
      unitPrice: price(x.kind, x.ref_id)?.price ?? 0,
      qty: x.qty,
    })),
    ...reservations
      .filter((r) => reserved.includes(r.id))
      .map((r) => ({
        key: r.id,
        kind: "product" as const,
        name: `${price("product", r.productId)?.name ?? r.productId} (apartado)`,
        unitPrice: price("product", r.productId)?.price ?? 0,
        qty: r.quantity,
      })),
  ];
  const t = previewTotals(lines, coupon, num(tip));
  const iva = splitIva(t.subtotal - t.discount);
  const isCash = method === "efectivo";
  const change = isCash ? Math.max(0, num(received) - t.total) : 0;
  const canPay =
    !busy &&
    lines.length > 0 &&
    !!barberId &&
    (!isCash || num(received) >= t.total) &&
    (!coupon || userId);

  async function submit() {
    setBusy(true);
    try {
      const p = await charge({
        appointmentId: appt?.id ?? null,
        userId: appt ? null : userId,
        barberId: appt ? null : barberId,
        items: [
          ...extras.map((x) => ({ kind: x.kind, ref_id: x.ref_id, qty: x.qty })),
          ...reservations
            .filter((r) => reserved.includes(r.id))
            .map((r) => ({
              kind: "product" as const,
              ref_id: r.productId,
              qty: r.quantity,
              reservation_id: r.id,
            })),
        ],
        couponId: coupon?.id ?? null,
        tip: t.tip,
        method,
        received: isCash ? num(received) : t.total,
        notes,
      });
      toast.success(`Cobro ${p.folio} registrado`);
      await onPaid(p);
    } catch (e) {
      toast.error(errText(e));
      setBusy(false);
    }
  }

  return (
    <div className="bento p-5 sm:p-6">
      <div className="flex justify-between items-start gap-3 mb-4">
        <div>
          <Badge>{appt ? "COBRAR CITA" : "WALK-IN"}</Badge>
          <h3 className="text-xl font-extrabold mt-2">
            {appt ? names.client(appt.userId) : "Venta de mostrador"}
          </h3>
        </div>
        {appt && <span className="text-primary font-extrabold">{appt.time}</span>}
      </div>

      {!appt && (
        <div className="grid sm:grid-cols-2 gap-3 mb-4">
          <label className="form-label">
            Barbero que atendió
            <select
              className="form-field"
              value={barberId}
              onChange={(e) => setBarberId(e.target.value)}
            >
              {data.barbers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-label">
            Cliente (opcional, para cupones y apartados)
            <select
              className="form-field"
              value={clientId}
              onChange={(e) => {
                setClientId(e.target.value);
                setCouponId("");
                setReserved([]);
              }}
            >
              <option value="">Sin cliente registrado</option>
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.email}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <p className="text-[10px] font-bold tracking-wider text-muted-foreground mb-2">CONCEPTOS</p>
      <div className="grid gap-2 mb-3">
        {lines.map((l) => (
          <div key={l.key} className="flex justify-between gap-3 text-sm">
            <span>
              {l.qty} × {l.name}
              {l.key !== "appt" && !reserved.includes(l.key) && (
                <button
                  className="ml-2 text-xs text-destructive cursor-pointer"
                  onClick={() => setExtras((x) => x.filter((e) => e.key !== l.key))}
                >
                  quitar
                </button>
              )}
            </span>
            <strong>{m2(l.unitPrice * l.qty)}</strong>
          </div>
        ))}
        {!lines.length && (
          <p className="text-xs text-muted-foreground">Agrega al menos un concepto.</p>
        )}
      </div>
      <div className="flex gap-2 mb-4">
        <select className="form-field" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Agregar servicio o producto…</option>
          <optgroup label="Servicios">
            {data.services.map((s) => (
              <option key={s.id} value={`service:${s.id}`}>
                {s.name} · {m2(s.price)}
              </option>
            ))}
          </optgroup>
          <optgroup label="Productos">
            {data.products.map((p) => (
              <option key={p.id} value={`product:${p.id}`} disabled={p.stock < 1}>
                {p.name} · {m2(p.price)} ({p.stock} en stock)
              </option>
            ))}
          </optgroup>
        </select>
        <Button
          variant="goldOutline"
          disabled={!pick}
          onClick={() => {
            const [kind, ...rest] = pick.split(":");
            const ref_id = rest.join(":");
            setExtras((x) => {
              const same = x.find((e) => e.kind === kind && e.ref_id === ref_id);
              return same
                ? x.map((e) => (e === same ? { ...e, qty: Math.min(100, e.qty + 1) } : e))
                : [...x, { key: crypto.randomUUID(), kind: kind as Extra["kind"], ref_id, qty: 1 }];
            });
            setPick("");
          }}
        >
          Agregar
        </Button>
      </div>

      {reservations.length > 0 && (
        <div className="mb-4">
          <p className="text-[10px] font-bold tracking-wider text-muted-foreground mb-2">
            PRODUCTOS APARTADOS DEL CLIENTE
          </p>
          {reservations.map((r) => (
            <label key={r.id} className="flex items-center gap-2 text-sm py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={reserved.includes(r.id)}
                onChange={(e) =>
                  setReserved((x) =>
                    e.target.checked ? [...x, r.id] : x.filter((i) => i !== r.id),
                  )
                }
              />
              {r.quantity} × {data.products.find((p) => p.id === r.productId)?.name ?? r.productId}{" "}
              — entregar y cobrar
            </label>
          ))}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3 mb-4">
        <label className="form-label">
          Cupón
          <select
            className="form-field"
            value={couponId}
            onChange={(e) => setCouponId(e.target.value)}
            disabled={!coupons.length}
          >
            <option value="">
              {coupons.length ? "Sin cupón" : "El cliente no tiene cupones activos"}
            </option>
            {coupons.map((c) => (
              <option key={c.id} value={c.id}>
                {couponLabel(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="form-label">
          Propina
          <div className="flex gap-2">
            <input
              className="form-field"
              inputMode="decimal"
              placeholder="0.00"
              value={tip}
              onChange={(e) => setTip(e.target.value)}
            />
            {[10, 15, 20].map((p) => (
              <Button
                key={p}
                type="button"
                variant="goldOutline"
                size="sm"
                className="h-auto"
                onClick={() => setTip(String(Math.round(((t.subtotal - t.discount) * p) / 100)))}
              >
                {p}%
              </Button>
            ))}
          </div>
        </label>
      </div>
      {userId && <BirthdayCoupon userId={userId} pct={data.settings.birthdayDiscount} />}

      <div className="rounded-2xl border border-border p-4 grid gap-1.5 text-sm mb-4">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{m2(t.subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>− Descuento</span>
          <span>{m2(t.discount)}</span>
        </div>
        <div className="flex justify-between">
          <span>+ Propina</span>
          <span>{m2(t.tip)}</span>
        </div>
        <div className="flex justify-between text-xl font-extrabold text-primary border-t border-border pt-2 mt-1">
          <span>TOTAL</span>
          <span>{m2(t.total)}</span>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Precios con IVA incluido. Informativo: base {m2(iva.base)} + IVA 16% {m2(iva.iva)} (la
          propina no causa IVA).
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 mb-4">
        <label className="form-label">
          Método de pago
          <select className="form-field" value={method} onChange={(e) => setMethod(e.target.value)}>
            {desk.methods.map((m) => (
              <option key={m.code} value={m.code}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        {isCash && (
          <label className="form-label">
            Monto recibido
            <input
              className="form-field"
              inputMode="decimal"
              placeholder={String(t.total)}
              value={received}
              onChange={(e) => setReceived(e.target.value)}
            />
            <span className="text-sm font-bold text-primary">Cambio: {m2(change)}</span>
          </label>
        )}
      </div>
      <label className="form-label mb-4">
        Notas (opcional)
        <input
          className="form-field"
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      <Button
        variant="gold"
        size="lg"
        className="w-full h-12 text-base font-extrabold tracking-wide"
        disabled={!canPay}
        onClick={submit}
      >
        {busy ? "COBRANDO…" : `COBRAR ${m2(t.total)}`}
      </Button>
    </div>
  );
}

function BirthdayCoupon({ userId, pct }: { userId: string; pct: number }) {
  const { issueCoupon } = useCashActions();
  const qc = useQueryClient();
  return (
    <button
      type="button"
      className="text-xs text-primary underline mb-4 cursor-pointer"
      onClick={async () => {
        try {
          await issueCoupon(userId, "cumple", pct);
          await qc.invalidateQueries({ queryKey: ["cash"] });
          toast.success(`Cupón de cumpleaños ${pct}% emitido`);
        } catch (e) {
          toast.error(errText(e));
        }
      }}
    >
      Emitir cupón de cumpleaños ({pct}%) a este cliente
    </button>
  );
}

/* ───────────────────────── 2 · HISTORIAL ───────────────────────── */
function Historial({
  data,
  desk,
  period,
  setPeriod,
  names,
  onDone,
}: {
  data: Dash;
  desk: CashDesk;
  period: "dia" | "semana" | "mes";
  setPeriod: (p: "dia" | "semana" | "mes") => void;
  names: Names;
  onDone: () => Promise<void>;
}) {
  const { setCommission } = useCashActions();
  const [barber, setBarber] = useState("");
  const [method, setMethod] = useState("");
  const [open, setOpen] = useState<Payment | null>(null);
  const rows = desk.payments.filter(
    (p) => (!barber || p.barber_id === barber) && (!method || p.payment_method === method),
  );
  const s = summarize(rows);
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-5 items-center">
        {(["dia", "semana", "mes"] as const).map((p) => (
          <Button
            key={p}
            variant={period === p ? "gold" : "goldOutline"}
            size="sm"
            onClick={() => setPeriod(p)}
          >
            {p === "dia" ? "Día" : p === "semana" ? "Semana" : "Mes"}
          </Button>
        ))}
        <select
          className="form-field !w-auto"
          value={barber}
          onChange={(e) => setBarber(e.target.value)}
        >
          <option value="">Todos los barberos</option>
          {data.barbers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          className="form-field !w-auto"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
        >
          <option value="">Todos los métodos</option>
          {desk.methods.map((m) => (
            <option key={m.code} value={m.code}>
              {m.label}
            </option>
          ))}
        </select>
        <Button
          variant="goldOutline"
          size="sm"
          className="ml-auto"
          disabled={!rows.length}
          onClick={() => {
            const csv = paymentsToCsv(rows, names);
            const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = `ventas-knights-${period}-${cdmxDate()}.csv`;
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Exportar CSV
        </Button>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-6">
        {[
          ["TOTAL COBRADO", m2(s.total)],
          ["# DE CORTES", String(s.cuts)],
          ["TICKET PROMEDIO", m2(s.average)],
          ["PROPINAS", m2(s.tips)],
        ].map(([title, value]) => (
          <div className="bento stat" key={title}>
            <strong>{value}</strong>
            <small>{title}</small>
          </div>
        ))}
      </div>

      <SectionHeading title="Comisiones por barbero" />
      <div className="bento p-4 mb-6 overflow-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1">Barbero</th>
              <th>Cobros</th>
              <th>Ventas (sin propina)</th>
              <th>Propinas</th>
              <th>% comisión</th>
              <th>Comisión</th>
            </tr>
          </thead>
          <tbody>
            {data.barbers.map((b) => {
              const mine = rows.filter((p) => p.barber_id === b.id);
              const sales = mine.reduce((n, p) => n + p.total - p.tip, 0);
              const pct = desk.commissions[b.id] ?? 50;
              return (
                <tr key={b.id} className="border-t border-border">
                  <td className="py-2 font-bold">{b.name}</td>
                  <td>{mine.length}</td>
                  <td>{m2(sales)}</td>
                  <td>{m2(mine.reduce((n, p) => n + p.tip, 0))}</td>
                  <td>
                    <input
                      key={`${b.id}-${pct}`}
                      className="form-field !w-20 !py-1"
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={pct}
                      aria-label={`Comisión de ${b.name}`}
                      onBlur={async (e) => {
                        const v = Number(e.target.value);
                        if (!Number.isFinite(v) || v === pct) return;
                        try {
                          await setCommission(b.id, v);
                          await onDone();
                          toast.success("Comisión actualizada");
                        } catch (err) {
                          toast.error(errText(err));
                        }
                      }}
                    />
                  </td>
                  <td className="text-primary font-bold">{m2((sales * pct) / 100)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <SectionHeading title="Cobros" count={`${rows.length}`} />
      {rows.length ? (
        <div className="bento p-4 overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1">Folio</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Barbero</th>
                <th>Método</th>
                <th className="text-right">Total</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <td className="py-2 font-bold">{p.folio}</td>
                  <td>{cdmxDateTime(p.paid_at)}</td>
                  <td>{names.client(p.user_id)}</td>
                  <td>{names.barber(p.barber_id)}</td>
                  <td>{names.method(p.payment_method)}</td>
                  <td className="text-right font-bold">{m2(p.total)}</td>
                  <td className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => setOpen(p)}>
                      <Printer /> Ticket
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">No hay cobros con estos filtros.</div>
      )}
      <Modal
        open={!!open}
        onOpenChange={() => setOpen(null)}
        title={`Ticket ${open?.folio ?? ""}`}
        description="Reimpresión."
      >
        {open && <TicketView p={open} names={names} />}
      </Modal>
    </div>
  );
}

/* ───────────────────────── 3 · CORTE + FACTURAS ───────────────────────── */
function Corte({
  desk,
  names,
  onDone,
}: {
  desk: CashDesk;
  names: Names;
  onDone: () => Promise<void>;
}) {
  const { openCash, closeCash, addMovement, requestInvoice, generateInvoice } = useCashActions();
  const [initial, setInitial] = useState("");
  const [counted, setCounted] = useState("");
  const [closeNotes, setCloseNotes] = useState("");
  const [mv, setMv] = useState({ type: "egreso" as "ingreso" | "egreso", amount: "", reason: "" });
  const [result, setResult] = useState<{
    expected: number;
    counted: number;
    difference: number;
  } | null>(null);
  const [inv, setInv] = useState({
    paymentId: "",
    rfc: "",
    nombre: "",
    email: "",
    regimen: "616",
    uso: "G03",
    cp: "",
  });
  const s = desk.session;
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      await onDone();
      toast.success(ok);
    } catch (e) {
      toast.error(errText(e));
    }
  };
  const invoiced = new Set(desk.invoices.map((i) => i.payment_id));
  const invoiceable = desk.payments.filter((p) => !invoiced.has(p.id));
  const pending = desk.invoices.filter((i) => i.status === "pendiente");
  const counted$ = num(counted);

  return (
    <div className="grid gap-8">
      <div>
        <SectionHeading title="Turno de caja" />
        {!s ? (
          <div className="bento p-5 grid gap-3 max-w-md">
            <p className="text-sm text-muted-foreground">
              No hay caja abierta. Registra el fondo inicial para empezar.
            </p>
            {result && (
              <p className="text-sm">
                Último corte: esperado {m2(result.expected)} · contado {m2(result.counted)} ·{" "}
                <strong className={result.difference === 0 ? "text-primary" : "text-destructive"}>
                  diferencia {m2(result.difference)}
                </strong>
              </p>
            )}
            <label className="form-label">
              Fondo inicial (efectivo en caja)
              <input
                className="form-field"
                inputMode="decimal"
                placeholder="0.00"
                value={initial}
                onChange={(e) => setInitial(e.target.value)}
              />
            </label>
            <Button
              variant="gold"
              onClick={() =>
                run(async () => {
                  await openCash(num(initial));
                  setInitial("");
                  setResult(null);
                }, "Caja abierta")
              }
            >
              Abrir caja
            </Button>
          </div>
        ) : (
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="bento p-5 grid gap-2 text-sm content-start">
              <Badge solid>ABIERTA desde {cdmxDateTime(s.opened_at)}</Badge>
              <div className="flex justify-between mt-2">
                <span>Fondo inicial</span>
                <span>{m2(s.initial_cash)}</span>
              </div>
              <div className="flex justify-between">
                <span>Cobros en efectivo</span>
                <span>
                  {m2(
                    desk.expectedCash -
                      s.initial_cash -
                      desk.movements.reduce(
                        (n, x) => n + (x.type === "ingreso" ? x.amount : -x.amount),
                        0,
                      ),
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Ingresos / egresos</span>
                <span>
                  {m2(
                    desk.movements.reduce(
                      (n, x) => n + (x.type === "ingreso" ? x.amount : -x.amount),
                      0,
                    ),
                  )}
                </span>
              </div>
              <div className="flex justify-between text-lg font-extrabold text-primary border-t border-border pt-2">
                <span>Esperado en caja</span>
                <span>{m2(desk.expectedCash)}</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Solo efectivo: tarjeta y transferencia no entran al cajón.
              </p>
              <label className="form-label mt-3">
                Efectivo contado
                <input
                  className="form-field"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={counted}
                  onChange={(e) => setCounted(e.target.value)}
                />
              </label>
              {counted && (
                <p className="text-sm">
                  Diferencia:{" "}
                  <strong
                    className={counted$ === desk.expectedCash ? "text-primary" : "text-destructive"}
                  >
                    {m2(counted$ - desk.expectedCash)}
                  </strong>
                </p>
              )}
              <input
                className="form-field"
                placeholder="Notas del corte (opcional)"
                maxLength={1000}
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
              />
              <Button
                variant="gold"
                disabled={!counted}
                onClick={() =>
                  confirm("¿Cerrar la caja? Ya no podrás cobrar hasta abrir otro turno.") &&
                  run(async () => {
                    const r = await closeCash(counted$, closeNotes);
                    setResult({
                      expected: Number(r?.expected_total ?? desk.expectedCash),
                      counted: counted$,
                      difference: Number(r?.difference ?? 0),
                    });
                    setCounted("");
                    setCloseNotes("");
                  }, "Caja cerrada")
                }
              >
                Cerrar caja
              </Button>
            </div>
            <div className="bento p-5 grid gap-3 content-start">
              <p className="text-[10px] font-bold tracking-wider text-muted-foreground">
                REGISTRAR MOVIMIENTO / GASTO
              </p>
              <div className="flex gap-2">
                <select
                  className="form-field !w-auto"
                  value={mv.type}
                  onChange={(e) => setMv({ ...mv, type: e.target.value as "ingreso" | "egreso" })}
                >
                  <option value="egreso">Egreso (gasto)</option>
                  <option value="ingreso">Ingreso</option>
                </select>
                <input
                  className="form-field"
                  inputMode="decimal"
                  placeholder="Monto"
                  value={mv.amount}
                  onChange={(e) => setMv({ ...mv, amount: e.target.value })}
                />
              </div>
              <input
                className="form-field"
                placeholder="Motivo (ej. compra de cera)"
                maxLength={300}
                value={mv.reason}
                onChange={(e) => setMv({ ...mv, reason: e.target.value })}
              />
              <Button
                variant="goldOutline"
                disabled={!num(mv.amount) || !mv.reason.trim()}
                onClick={() =>
                  run(async () => {
                    await addMovement(mv.type, num(mv.amount), mv.reason);
                    setMv({ ...mv, amount: "", reason: "" });
                  }, "Movimiento registrado")
                }
              >
                Registrar
              </Button>
              {desk.movements.map((m) => (
                <div
                  key={m.id}
                  className="flex justify-between text-sm border-t border-border pt-2"
                >
                  <span>{m.reason}</span>
                  <strong className={m.type === "ingreso" ? "text-primary" : "text-destructive"}>
                    {m.type === "ingreso" ? "+" : "−"}
                    {m2(m.amount)}
                  </strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div>
        <SectionHeading title="Facturas" count={`${pending.length} PENDIENTES`} />
        <div className="grid lg:grid-cols-2 gap-4">
          <form
            className="bento p-5 grid gap-3 content-start"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await requestInvoice(inv);
                setInv({ ...inv, paymentId: "", rfc: "", nombre: "", email: "", cp: "" });
              }, "Solicitud guardada como pendiente");
            }}
          >
            <p className="text-[10px] font-bold tracking-wider text-muted-foreground">
              NUEVA SOLICITUD (últimos 30 días)
            </p>
            <select
              className="form-field"
              required
              value={inv.paymentId}
              onChange={(e) => setInv({ ...inv, paymentId: e.target.value })}
            >
              <option value="">Cobro a facturar…</option>
              {invoiceable.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.folio} · {m2(p.total - p.tip)} · {names.client(p.user_id)}
                </option>
              ))}
            </select>
            <input
              className="form-field"
              required
              placeholder="RFC"
              maxLength={13}
              value={inv.rfc}
              onChange={(e) => setInv({ ...inv, rfc: e.target.value.toUpperCase() })}
            />
            <input
              className="form-field"
              required
              placeholder="Nombre o razón social"
              maxLength={250}
              value={inv.nombre}
              onChange={(e) => setInv({ ...inv, nombre: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                className="form-field"
                type="email"
                placeholder="Correo"
                value={inv.email}
                onChange={(e) => setInv({ ...inv, email: e.target.value })}
              />
              <input
                className="form-field"
                required
                placeholder="C.P. fiscal"
                inputMode="numeric"
                maxLength={5}
                pattern="\d{5}"
                value={inv.cp}
                onChange={(e) => setInv({ ...inv, cp: e.target.value })}
              />
            </div>
            <select
              className="form-field"
              value={inv.regimen}
              onChange={(e) => setInv({ ...inv, regimen: e.target.value })}
            >
              {REGIMENES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select
              className="form-field"
              value={inv.uso}
              onChange={(e) => setInv({ ...inv, uso: e.target.value })}
            >
              {USOS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <Button variant="gold" type="submit">
              Guardar solicitud
            </Button>
          </form>
          <div className="grid gap-3 content-start">
            {desk.invoices.length ? (
              desk.invoices.map((i) => (
                <div key={i.id} className="bento p-4 text-sm">
                  <div className="flex justify-between gap-2">
                    <strong>
                      {i.payments?.folio ?? "—"} · {i.rfc}
                    </strong>
                    <Badge solid={i.status === "facturada"}>{i.status.toUpperCase()}</Badge>
                  </div>
                  <p className="text-muted-foreground text-xs mt-1">
                    {i.nombre_fiscal} ·{" "}
                    {m2((i.payments?.subtotal ?? 0) - (i.payments?.discount ?? 0))}
                  </p>
                  <div className="flex gap-2 mt-3">
                    <Button
                      variant="goldOutline"
                      size="sm"
                      onClick={() => {
                        try {
                          printHtml(`Pre-factura ${i.payments?.folio ?? ""}`, preInvoiceHtml(i));
                        } catch (e) {
                          toast.error(errText(e));
                        }
                      }}
                    >
                      <FileText /> Generar pre-factura PDF
                    </Button>
                    {i.status === "pendiente" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          try {
                            const r = await generateInvoice(i.id);
                            await onDone();
                            toast[r.status === "facturada" ? "success" : "info"](r.message);
                          } catch (e) {
                            toast.error(errText(e));
                          }
                        }}
                      >
                        Timbrar
                      </Button>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state text-sm">Sin solicitudes de factura.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
