import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  invoiceInput,
  paymentInput,
  type CashDesk,
  type CashMovement,
  type CashSession,
  type Coupon,
  type InvoiceRequest,
  type Payment,
  type PaymentItem,
  type PaymentMethod,
} from "./cash-model";

// Las tablas de caja aún no están en types.ts (archivo generado): cliente sin tipos.
// La seguridad NO depende de esto: RLS + RPC SECURITY DEFINER validan el rol admin en la base.
type Db = SupabaseClient;
const raw = (c: { supabase: unknown }) => c.supabase as Db;
function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}
async function requireAdmin(db: Db, userId: string) {
  const r = await db.rpc("has_role", { _user_id: userId, _role: "admin" });
  check(r.error);
  if (r.data !== true) throw new Error("Solo administradores");
}
const num = (v: unknown) => Number(v ?? 0);
function normalizePayment(p: Record<string, unknown>): Payment {
  const items = (p["payment_items"] as Record<string, unknown>[] | null) ?? [];
  return {
    ...(p as unknown as Payment),
    subtotal: num(p["subtotal"]),
    discount: num(p["discount"]),
    tip: num(p["tip"]),
    total: num(p["total"]),
    amount_received: num(p["amount_received"]),
    change: num(p["change"]),
    payment_items: items.map(
      (i) =>
        ({ ...i, qty: num(i["qty"]), unit_price: num(i["unit_price"]) }) as unknown as PaymentItem,
    ),
  };
}

export const getCashDesk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ from: z.iso.datetime(), to: z.iso.datetime() }))
  .handler(async ({ data, context }): Promise<CashDesk> => {
    const db = raw(context);
    await requireAdmin(db, context.userId);
    const [session, methods, coupons, invoices, commissions, payments] = await Promise.all([
      db.from("cash_sessions").select("*").eq("status", "abierta").maybeSingle(),
      db.from("payment_methods").select("code,label,sat_code").eq("active", true).order("sort"),
      db.from("coupons").select("id,user_id,kind,discount_pct").is("used_at", null).limit(1000),
      db
        .from("invoice_requests")
        .select(
          "*, payments(folio,total,subtotal,discount,paid_at,payment_items(name,qty,unit_price))",
        )
        .order("created_at", { ascending: false })
        .limit(200),
      db.rpc("get_barber_commissions"),
      db
        .from("payments")
        .select("*, payment_items(*)")
        .gte("paid_at", data.from)
        .lt("paid_at", data.to)
        .order("paid_at", { ascending: false })
        .limit(5000),
    ]);
    for (const r of [session, methods, coupons, invoices, commissions, payments]) check(r.error);
    const open = session.data as (CashSession & Record<string, unknown>) | null;
    let movements: CashMovement[] = [];
    let expectedCash = 0;
    if (open) {
      const [m, p] = await Promise.all([
        db
          .from("cash_movements")
          .select("id,type,amount,reason,created_at")
          .eq("cash_session_id", open.id)
          .order("created_at"),
        db
          .from("payments")
          .select("total")
          .eq("cash_session_id", open.id)
          .eq("payment_method", "efectivo"),
      ]);
      check(m.error);
      check(p.error);
      movements = (m.data ?? []).map((x) => ({ ...x, amount: num(x.amount) }) as CashMovement);
      expectedCash =
        num(open.initial_cash) +
        (p.data ?? []).reduce((n, x) => n + num(x.total), 0) +
        movements.reduce((n, x) => n + (x.type === "ingreso" ? x.amount : -x.amount), 0);
    }
    return {
      session: open ? { ...open, initial_cash: num(open.initial_cash) } : null,
      movements,
      expectedCash: Math.round(expectedCash * 100) / 100,
      payments: (payments.data ?? []).map(normalizePayment),
      methods: (methods.data ?? []) as PaymentMethod[],
      coupons: (coupons.data ?? []).map((c) => ({
        ...c,
        discount_pct: num(c.discount_pct),
      })) as Coupon[],
      invoices: (invoices.data ?? []) as unknown as InvoiceRequest[],
      commissions: Object.fromEntries(
        ((commissions.data ?? []) as { barber_id: string; commission_pct: number }[]).map((c) => [
          c.barber_id,
          num(c.commission_pct),
        ]),
      ),
    };
  });

export const processStudioPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(paymentInput)
  .handler(async ({ data, context }): Promise<Payment> => {
    const db = raw(context);
    const r = await db.rpc("process_payment", {
      _appointment: data.appointmentId,
      _user: data.userId,
      _barber: data.barberId,
      _items: data.items,
      _coupon: data.couponId,
      _tip: data.tip,
      _method: data.method,
      _received: data.received,
      _notes: data.notes,
    });
    check(r.error);
    const id = (r.data as { id: string }).id;
    const p = await db.from("payments").select("*, payment_items(*)").eq("id", id).single();
    check(p.error);
    return normalizePayment(p.data as Record<string, unknown>);
  });

export const cashAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("open"), initial: z.number().min(0).max(1_000_000) }),
      z.object({
        action: z.literal("close"),
        counted: z.number().min(0).max(100_000_000),
        notes: z.string().max(1000),
      }),
      z.object({
        action: z.literal("movement"),
        type: z.enum(["ingreso", "egreso"]),
        amount: z.number().gt(0).max(1_000_000),
        reason: z.string().trim().min(1).max(300),
      }),
      z.object({
        action: z.literal("commission"),
        barberId: z.string().max(100),
        pct: z.number().min(0).max(100),
      }),
      z.object({
        action: z.literal("coupon"),
        userId: z.uuid(),
        kind: z.enum(["corte_gratis", "cumple"]),
        pct: z.number().gt(0).max(100),
      }),
    ]),
  )
  .handler(async ({ data, context }) => {
    const db = raw(context);
    let r;
    switch (data.action) {
      case "open":
        r = await db.rpc("open_cash_session", { _initial: data.initial });
        break;
      case "close":
        r = await db.rpc("close_cash_session", { _counted: data.counted, _notes: data.notes });
        break;
      case "movement":
        r = await db.rpc("add_cash_movement", {
          _type: data.type,
          _amount: data.amount,
          _reason: data.reason,
        });
        break;
      case "commission":
        r = await db.rpc("set_barber_commission", { _barber: data.barberId, _pct: data.pct });
        break;
      case "coupon":
        r = await db.rpc("admin_issue_coupon", {
          _user: data.userId,
          _kind: data.kind,
          _pct: data.pct,
        });
        break;
    }
    check(r.error);
    return (r.data ?? null) as { difference?: number; expected_total?: number } | null;
  });

export const requestInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(invoiceInput)
  .handler(async ({ data, context }) => {
    const r = await raw(context).rpc("create_invoice_request", {
      _payment: data.paymentId,
      _rfc: data.rfc,
      _nombre: data.nombre,
      _email: data.email,
      _regimen: data.regimen,
      _uso: data.uso,
      _cp: data.cp,
    });
    check(r.error);
  });

/**
 * Timbrado con Facturapi. FACTURAPI_KEY vive SOLO en el servidor (nunca en el navegador).
 * Sin la variable, la solicitud se queda 'pendiente' (se puede imprimir la pre-factura).
 */
export const generateInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ id: z.uuid() }))
  .handler(
    async ({ data, context }): Promise<{ status: "pendiente" | "facturada"; message: string }> => {
      const db = raw(context);
      await requireAdmin(db, context.userId);
      const key = process.env["FACTURAPI_KEY"];
      if (!key)
        return { status: "pendiente", message: "Sin FACTURAPI_KEY: la solicitud queda pendiente." };
      const inv = await db
        .from("invoice_requests")
        .select("*, payments(subtotal,discount,total,payment_method, payment_items(*))")
        .eq("id", data.id)
        .single();
      check(inv.error);
      const req = inv.data as InvoiceRequest & {
        payments: {
          subtotal: number;
          discount: number;
          payment_method: string;
          payment_items: { name: string; qty: number; unit_price: number }[];
        };
      };
      if (req.status === "facturada")
        return { status: "facturada", message: "Ya estaba facturada." };
      if (!req.cp) throw new Error("Falta el código postal fiscal del cliente");
      const methods = await db.from("payment_methods").select("code,sat_code");
      check(methods.error);
      const form =
        (methods.data ?? []).find((m) => m.code === req.payments.payment_method)?.sat_code ?? "99";
      const subtotal = num(req.payments.subtotal);
      const ratio = subtotal > 0 ? (subtotal - num(req.payments.discount)) / subtotal : 1;
      // Precios con IVA incluido; el descuento se reparte proporcionalmente. La propina no se factura.
      const items = req.payments.payment_items.map((i) => ({
        quantity: i.qty,
        product: {
          description: i.name,
          product_key: process.env["FACTURAPI_PRODUCT_KEY"] ?? "91111502",
          price: Math.round(num(i.unit_price) * ratio * 100) / 100,
          tax_included: true,
        },
      }));
      const res = await fetch("https://www.facturapi.io/v2/invoices", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: {
            legal_name: req.nombre_fiscal,
            tax_id: req.rfc,
            tax_system: req.regimen,
            email: req.email || undefined,
            address: { zip: req.cp },
          },
          items,
          payment_form: form,
          use: req.uso_cfdi,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok || !body.id) throw new Error(`Facturapi: ${body.message ?? res.statusText}`);
      const mark = await db.rpc("mark_invoice_facturada", { _id: data.id, _facturapi_id: body.id });
      check(mark.error);
      return { status: "facturada", message: "Factura timbrada con Facturapi." };
    },
  );
