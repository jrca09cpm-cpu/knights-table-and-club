import { cdmxDateTime, splitIva, type InvoiceRequest, type Payment } from "./cash-model";

export const STUDIO_ADDRESS = "Av. Álvaro Obregón 128, Roma Norte, CDMX";
const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const mxn = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);

// Escudo del logo (mismo icono Shield de la cabecera), en SVG para que imprima sin depender de la app.
const LOGO =
  '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/></svg>';

export function ticketHtml(p: Payment, ctx: { barber: string; method: string; client: string }) {
  const iva = splitIva(p.total - p.tip);
  const rows = p.payment_items
    .map(
      (i) =>
        `<tr><td>${esc(i.qty)} x ${esc(i.name)}</td><td class="r">${mxn(i.qty * i.unit_price)}</td></tr>`,
    )
    .join("");
  return `<div class="t">
  <div class="c">${LOGO}<h1>THE KNIGHTS</h1><small>BARBERÍA</small></div>
  <p class="c">${esc(STUDIO_ADDRESS)}</p><hr/>
  <p><b>Folio:</b> ${esc(p.folio)}<br/><b>Fecha:</b> ${esc(cdmxDateTime(p.paid_at))}<br/>
  <b>Barbero:</b> ${esc(ctx.barber)}<br/><b>Cliente:</b> ${esc(ctx.client)}</p><hr/>
  <table>${rows}
  <tr><td>Subtotal</td><td class="r">${mxn(p.subtotal)}</td></tr>
  ${p.discount ? `<tr><td>Descuento</td><td class="r">-${mxn(p.discount)}</td></tr>` : ""}
  ${p.tip ? `<tr><td>Propina</td><td class="r">${mxn(p.tip)}</td></tr>` : ""}
  <tr class="tot"><td>TOTAL</td><td class="r">${mxn(p.total)}</td></tr></table>
  <p class="s">IVA incluido (16%) de lo facturable: ${mxn(iva.iva)}</p><hr/>
  <p><b>Método:</b> ${esc(ctx.method)}<br/>
  ${p.payment_method === "efectivo" ? `<b>Recibido:</b> ${mxn(p.amount_received)} · <b>Cambio:</b> ${mxn(p.change)}` : ""}</p>
  <p class="c">¡Gracias por tu visita, Knight!</p></div>`;
}

export function preInvoiceHtml(inv: InvoiceRequest) {
  const p = inv.payments;
  const total = p ? p.subtotal - p.discount : 0;
  const { base, iva } = splitIva(total);
  const rows = (p?.payment_items ?? [])
    .map(
      (i) =>
        `<tr><td>${esc(i.name)}</td><td class="r">${esc(i.qty)}</td><td class="r">${mxn(i.unit_price)}</td></tr>`,
    )
    .join("");
  return `<div class="f"><h1>PRE-FACTURA</h1>
  <p class="s">Documento informativo. No es un CFDI ni tiene validez fiscal hasta su timbrado.</p>
  <p><b>Emisor:</b> The Knights · ${esc(STUDIO_ADDRESS)}<br/><b>Cobro:</b> ${esc(p?.folio ?? "")} · ${esc(p ? cdmxDateTime(p.paid_at) : "")}</p>
  <p><b>Receptor:</b> ${esc(inv.nombre_fiscal)}<br/><b>RFC:</b> ${esc(inv.rfc)} · <b>C.P.:</b> ${esc(inv.cp || "—")}<br/>
  <b>Régimen:</b> ${esc(inv.regimen || "—")} · <b>Uso CFDI:</b> ${esc(inv.uso_cfdi)}<br/><b>Correo:</b> ${esc(inv.email || "—")}</p>
  <table><tr><th>Concepto</th><th class="r">Cant.</th><th class="r">P. unit. (IVA incl.)</th></tr>${rows}</table>
  <table class="sum"><tr><td>Subtotal</td><td class="r">${mxn(base)}</td></tr><tr><td>IVA 16%</td><td class="r">${mxn(iva)}</td></tr>
  <tr class="tot"><td>Total</td><td class="r">${mxn(total)}</td></tr></table>
  <p class="s">La propina no se factura. Estado: ${esc(inv.status)}.</p></div>`;
}

const STYLE = `body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0;padding:12px}
.t{width:300px;margin:0 auto;font-size:12px}.f{max-width:720px;margin:0 auto;font-size:13px}
h1{font-size:18px;margin:4px 0}.c{text-align:center}.r{text-align:right}small,.s{font-size:10px;color:#444}
hr{border:0;border-top:1px dashed #000;margin:8px 0}table{width:100%;border-collapse:collapse}
td,th{padding:3px 0;text-align:left}th.r{text-align:right}.tot td{font-weight:bold;font-size:14px;border-top:1px solid #000}
.sum{width:50%;margin-left:auto;margin-top:12px}@page{margin:8mm}`;

/** Abre una ventana solo con el documento y lanza el diálogo de impresión (Guardar como PDF disponible). */
export function printHtml(title: string, body: string) {
  const w = window.open("", "_blank", "width=420,height=700");
  if (!w)
    throw new Error("El navegador bloqueó la ventana de impresión. Permite ventanas emergentes.");
  w.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`,
  );
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 400);
}
