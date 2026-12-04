// Prueba de extremo a extremo del módulo Caja / Cobros contra tu Supabase real.
// Uso (PowerShell):
//   $env:SUPABASE_URL="https://xxxx.supabase.co"
//   $env:SUPABASE_PUBLISHABLE_KEY="sb_publishable_..."
//   $env:ADMIN_EMAIL="..."; $env:ADMIN_PASS="..."          # cuenta con rol admin
//   $env:USER_EMAIL="..."; $env:USER_PASS="..."            # cuenta de CLIENTE de prueba (sin cita activa)
//   node scripts/cash-test.mjs
// Crea 1 cita de prueba (mañana+3 días), la cobra y verifica. NO borra el cobro (es un registro contable).
// Si no había caja abierta, la abre con $0 y la cierra al final; si ya había una, la deja como estaba.
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: KEY } = process.env;
if (!SUPABASE_URL || !KEY) throw new Error("Falta SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY");
const login = async (email, password) => {
  const c = createClient(SUPABASE_URL, KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Login ${email}: ${error.message}`);
  return { c, id: data.user.id };
};
const admin = await login(process.env.ADMIN_EMAIL, process.env.ADMIN_PASS);
const user = await login(process.env.USER_EMAIL, process.env.USER_PASS);

let failed = 0;
const ok = (name, cond, extra = "") => {
  console.log(`${cond ? "✅" : "❌"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failed++;
};
const expectFail = async (name, p, re) => {
  const r = await p;
  const msg = r.error?.message ?? "";
  ok(name, !!r.error && (!re || re.test(msg)), msg || "NO falló (debía fallar)");
};
const pay = (c, o = {}) =>
  c.rpc("process_payment", {
    _appointment: null,
    _user: null,
    _barber: null,
    _items: [],
    _coupon: null,
    _tip: 0,
    _method: "efectivo",
    _received: 0,
    _notes: "cash-test",
    ...o,
  });

// ---------- Seguridad: un cliente NO puede tocar la caja ----------
await expectFail(
  "Cliente no puede cobrar (RPC)",
  pay(user.c, {
    _barber: "mateo",
    _items: [{ kind: "service", ref_id: "classic", qty: 1 }],
    _received: 999,
  }),
  /administradores/i,
);
await expectFail(
  "Cliente no puede abrir caja",
  user.c.rpc("open_cash_session", { _initial: 1 }),
  /administradores/i,
);
await expectFail(
  "Cliente no puede insertar en payments",
  user.c.from("payments").insert({ folio: "KN-9999", folio_number: 9999 }),
);
await expectFail(
  "Cliente no puede emitirse un cupón",
  user.c.rpc("admin_issue_coupon", { _user: user.id, _kind: "corte_gratis", _pct: 100 }),
  /administradores/i,
);
const cs = await user.c.from("cash_sessions").select("id");
ok("Cliente no ve cash_sessions", !cs.error && cs.data.length === 0);
const cm = await user.c.from("barbers").select("commission_pct").limit(1);
ok("Cliente no puede leer la comisión de barberos", !!cm.error, cm.error?.message);

// ---------- Caja ----------
let session = (
  await admin.c.from("cash_sessions").select("*").eq("status", "abierta").maybeSingle()
).data;
const openedByTest = !session;
if (openedByTest) {
  const r = await admin.c.rpc("open_cash_session", { _initial: 0 });
  ok("Admin abre caja", !r.error, r.error?.message);
  session = r.data;
}
await expectFail(
  "Solo 1 caja abierta a la vez",
  admin.c.rpc("open_cash_session", { _initial: 0 }),
  /ya hay una caja abierta/i,
);

// ---------- Cita de prueba ----------
const service =
  (await admin.c.from("services").select("id,data").eq("id", "classic").maybeSingle()).data ??
  (await admin.c.from("services").select("id,data").limit(1)).data[0];
const barber = (await admin.c.from("barbers").select("id").limit(1)).data[0].id;
const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(
  new Date(Date.now() + 3 * 864e5),
);
const before = (await admin.c.from("profiles").select("stamps").eq("id", user.id).single()).data
  .stamps;
const booked = await user.c.rpc("book_knight", {
  _service: service.id,
  _barber: barber,
  _date: date,
  _time: "12:00",
});
if (booked.error) {
  console.log("No se pudo crear la cita de prueba:", booked.error.message);
  process.exit(1);
}
const apptId = booked.data.id;
ok("Cita de prueba creada (confirmada)", booked.data.status === "confirmada", `${date} 12:00`);

// El admin puede cobrar aunque el cliente tenga su cita activa (bloqueo de 1 cita).
await expectFail(
  "Efectivo insuficiente se rechaza",
  pay(admin.c, { _appointment: apptId, _received: 1 }),
  /no cubre/i,
);
await expectFail(
  "Método inválido se rechaza",
  pay(admin.c, { _appointment: apptId, _method: "bitcoin" }),
  /método/i,
);
await expectFail(
  "Cantidad inválida se rechaza",
  pay(admin.c, {
    _appointment: apptId,
    _received: 9999,
    _items: [{ kind: "product", ref_id: "wax", qty: 0 }],
  }),
  /cantidad/i,
);
const price = Number(service.data.price);
const tip = 20;
const r1 = await pay(admin.c, { _appointment: apptId, _tip: tip, _received: price + tip + 30 });
ok("Admin cobra la cita", !r1.error, r1.error?.message);
const p = r1.data;
if (p) {
  ok("Folio tipo KN-0001", /^KN-\d{4,}$/.test(p.folio), p.folio);
  ok(
    "Total = precio + propina (precio del servidor)",
    Number(p.total) === price + tip,
    `${p.total}`,
  );
  ok("Cambio correcto", Number(p.change) === 30, `${p.change}`);
  const a = (await admin.c.from("appointments").select("status").eq("id", apptId).single()).data;
  ok("Cita pasa a completada", a.status === "completada");
  const after = (await admin.c.from("profiles").select("stamps").eq("id", user.id).single()).data
    .stamps;
  ok(
    "Sello +1 (o reinicio con cupón al llegar a la meta)",
    after === before + 1 || after < before,
    `${before} → ${after}`,
  );
  const mine = await user.c.from("payments").select("id,folio").eq("id", p.id);
  ok("Cliente ve SU pago en su historial", mine.data?.length === 1);
  await expectFail(
    "No se puede cobrar la misma cita dos veces",
    pay(admin.c, { _appointment: apptId, _received: 9999 }),
    /ya fue cobrada|pendiente de cobro/i,
  );
  const nextBooking = await user.c.rpc("book_knight", {
    _service: service.id,
    _barber: barber,
    _date: date,
    _time: "15:00",
  });
  ok(
    "Libera el bloqueo: el cliente ya puede reservar otra",
    !nextBooking.error,
    nextBooking.error?.message,
  );
  if (!nextBooking.error)
    await user.c.rpc("change_knight_appointment", {
      _id: nextBooking.data.id,
      _status: "cancelada",
    });
}

// ---------- Cupón (corte gratis) ----------
const cp = await admin.c.rpc("admin_issue_coupon", {
  _user: user.id,
  _kind: "corte_gratis",
  _pct: 100,
});
ok("Admin emite cupón de corte gratis", !cp.error, cp.error?.message);
if (!cp.error) {
  const walk = await pay(admin.c, {
    _user: user.id,
    _barber: barber,
    _items: [{ kind: "service", ref_id: service.id, qty: 1 }],
    _coupon: cp.data.id,
    _received: 0,
    _method: "tarjeta_debito",
  });
  ok(
    "Cupón aplicado: total $0",
    !walk.error && Number(walk.data.discount) === price && Number(walk.data.total) === 0,
    walk.error?.message ?? `descuento ${walk.data?.discount}`,
  );
  await expectFail(
    "El cupón no se reutiliza",
    pay(admin.c, {
      _user: user.id,
      _barber: barber,
      _items: [{ kind: "service", ref_id: service.id, qty: 1 }],
      _coupon: cp.data.id,
      _method: "tarjeta_debito",
    }),
    /ya fue usado|no existe/i,
  );
  const used = (await admin.c.from("coupons").select("used_at").eq("id", cp.data.id).single()).data;
  ok("Cupón marcado como usado", !!used.used_at);
}

// ---------- Movimiento + corte ----------
const mv = await admin.c.rpc("add_cash_movement", {
  _type: "egreso",
  _amount: 10,
  _reason: "cash-test: compra de prueba",
});
ok("Registra egreso", !mv.error, mv.error?.message);
if (openedByTest) {
  const closed = await admin.c.rpc("close_cash_session", { _counted: 0, _notes: "cash-test" });
  ok(
    "Cierra caja y calcula esperado/diferencia",
    !closed.error && closed.data.status === "cerrada",
    closed.error?.message ??
      `esperado ${closed.data?.expected_total}, diferencia ${closed.data?.difference}`,
  );
  await expectFail(
    "Sin caja abierta no se puede cobrar",
    pay(admin.c, {
      _barber: barber,
      _items: [{ kind: "service", ref_id: service.id, qty: 1 }],
      _received: 999,
    }),
    /abre la caja/i,
  );
} else {
  console.log("ℹ️  La caja ya estaba abierta: no se cerró (hazlo tú desde Caja > Corte).");
}

console.log(
  failed
    ? `\n❌ FAIL: ${failed} comprobación(es) fallaron.`
    : "\n✅ PASS: cobro completo verificado.",
);
process.exit(failed ? 1 : 0);
