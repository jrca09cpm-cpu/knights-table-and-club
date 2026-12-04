import { z } from "zod";

export const IVA_RATE = 0.16;
export const TZ = "America/Mexico_City";
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type PaymentItem = {
  id: string;
  kind: "service" | "product";
  ref_id: string;
  name: string;
  qty: number;
  unit_price: number;
};
export type Payment = {
  id: string;
  folio: string;
  appointment_id: string | null;
  user_id: string | null;
  barber_id: string;
  cash_session_id: string;
  subtotal: number;
  discount: number;
  tip: number;
  total: number;
  payment_method: string;
  amount_received: number;
  change: number;
  paid_at: string;
  coupon_id: string | null;
  notes: string;
  payment_items: PaymentItem[];
};
export type CashSession = {
  id: string;
  opened_at: string;
  initial_cash: number;
  status: "abierta" | "cerrada";
  closed_at: string | null;
  expected_total: number | null;
  counted_total: number | null;
  difference: number | null;
  notes: string;
};
export type CashMovement = {
  id: string;
  type: "ingreso" | "egreso";
  amount: number;
  reason: string;
  created_at: string;
};
export type PaymentMethod = { code: string; label: string; sat_code: string };
export type Coupon = {
  id: string;
  user_id: string;
  kind: "corte_gratis" | "cumple";
  discount_pct: number;
};
export type InvoiceRequest = {
  id: string;
  payment_id: string;
  rfc: string;
  nombre_fiscal: string;
  email: string;
  regimen: string;
  uso_cfdi: string;
  cp: string;
  status: "pendiente" | "facturada";
  facturapi_id: string | null;
  created_at: string;
  payments: {
    folio: string;
    total: number;
    subtotal: number;
    discount: number;
    paid_at: string;
    payment_items: Pick<PaymentItem, "name" | "qty" | "unit_price">[];
  } | null;
};
export type CashDesk = {
  session: CashSession | null;
  movements: CashMovement[];
  expectedCash: number;
  payments: Payment[];
  methods: PaymentMethod[];
  coupons: Coupon[];
  invoices: InvoiceRequest[];
  commissions: Record<string, number>;
};

export const couponLabel = (c: Pick<Coupon, "kind" | "discount_pct">) =>
  c.kind === "corte_gratis" ? "Corte gratis" : `Cumpleaños ${c.discount_pct}%`;

/** Precios con IVA incluido: desglose informativo. */
export function splitIva(total: number) {
  const base = round2(total / (1 + IVA_RATE));
  return { base, iva: round2(total - base) };
}

type Line = { kind: "service" | "product"; unitPrice: number; qty: number };
/** Espejo informativo de process_payment: la base de datos recalcula y valida todo. */
export function previewTotals(
  lines: Line[],
  coupon: Pick<Coupon, "kind" | "discount_pct"> | null,
  tip: number,
) {
  const subtotal = round2(lines.reduce((n, l) => n + l.unitPrice * l.qty, 0));
  const services = lines.filter((l) => l.kind === "service");
  const servicesSub = services.reduce((n, l) => n + l.unitPrice * l.qty, 0);
  let discount = 0;
  if (coupon && services[0])
    discount =
      coupon.kind === "corte_gratis"
        ? services[0].unitPrice
        : round2((servicesSub * coupon.discount_pct) / 100);
  discount = round2(Math.min(discount, subtotal));
  const tipValue = round2(Math.max(0, tip));
  return { subtotal, discount, tip: tipValue, total: round2(subtotal - discount + tipValue) };
}

/** YYYY-MM-DD en hora de Ciudad de México. */
export const cdmxDate = (d: Date | string = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(d));
export const cdmxDateTime = (d: Date | string) =>
  new Intl.DateTimeFormat("es-MX", {
    timeZone: TZ,
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(d));
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00-06:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return cdmxDate(d);
};
/** Rango [from, to) en ISO para "día" | "semana" (últimos 7 días) | "mes" (últimos 30). */
export function periodRange(period: "dia" | "semana" | "mes", today = cdmxDate()) {
  const days = period === "dia" ? 0 : period === "semana" ? 6 : 29;
  return {
    from: new Date(`${addDays(today, -days)}T00:00:00-06:00`).toISOString(),
    to: new Date(`${addDays(today, 1)}T00:00:00-06:00`).toISOString(),
  };
}

export function summarize(payments: Payment[]) {
  const total = round2(payments.reduce((n, p) => n + p.total, 0));
  const tips = round2(payments.reduce((n, p) => n + p.tip, 0));
  const cuts = payments.filter((p) => p.payment_items.some((i) => i.kind === "service")).length;
  return {
    total,
    tips,
    cuts,
    count: payments.length,
    average: payments.length ? round2(total / payments.length) : 0,
  };
}

const csvCell = (v: string | number) => {
  let s = String(v);
  // Evita inyección de fórmulas al abrir en Excel.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function paymentsToCsv(
  payments: Payment[],
  names: { barber: (id: string) => string; method: (code: string) => string },
) {
  const head = [
    "Folio",
    "Fecha",
    "Barbero",
    "Método",
    "Conceptos",
    "Subtotal",
    "Descuento",
    "Propina",
    "Total",
  ];
  const rows = payments.map((p) => [
    p.folio,
    cdmxDateTime(p.paid_at),
    names.barber(p.barber_id),
    names.method(p.payment_method),
    p.payment_items.map((i) => `${i.qty}x ${i.name}`).join(" + "),
    p.subtotal,
    p.discount,
    p.tip,
    p.total,
  ]);
  return "﻿" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

// ---- Validación de entradas de las funciones de servidor ----
const money = z.number().finite().min(0).max(1_000_000);
export const paymentInput = z.object({
  appointmentId: z.uuid().nullable(),
  userId: z.uuid().nullable(),
  barberId: z.string().min(1).max(100).nullable(),
  items: z
    .array(
      z.object({
        kind: z.enum(["service", "product"]),
        ref_id: z.string().min(1).max(100),
        qty: z.number().int().min(1).max(100),
        reservation_id: z.uuid().optional(),
      }),
    )
    .max(50),
  couponId: z.uuid().nullable(),
  tip: money,
  method: z.string().min(1).max(40),
  received: money,
  notes: z.string().max(500),
});
export type PaymentInput = z.infer<typeof paymentInput>;
export const invoiceInput = z.object({
  paymentId: z.uuid(),
  rfc: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/, "RFC no válido"),
  nombre: z.string().trim().min(1).max(250),
  email: z.union([z.literal(""), z.email()]),
  regimen: z.string().trim().max(10),
  uso: z.string().trim().min(2).max(10),
  cp: z.string().regex(/^(\d{5})?$/, "Código postal de 5 dígitos"),
});
export type InvoiceInput = z.infer<typeof invoiceInput>;
