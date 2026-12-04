import { describe, expect, it } from "vitest";
import {
  paymentsToCsv,
  periodRange,
  previewTotals,
  splitIva,
  summarize,
  invoiceInput,
  type Payment,
} from "@/lib/cash-model";

const pay = (o: Partial<Payment> = {}): Payment => ({
  id: "1",
  folio: "KN-0001",
  appointment_id: null,
  user_id: null,
  barber_id: "mateo",
  cash_session_id: "s",
  subtotal: 250,
  discount: 0,
  tip: 50,
  total: 300,
  payment_method: "efectivo",
  amount_received: 300,
  change: 0,
  paid_at: "2026-12-03T18:00:00Z",
  coupon_id: null,
  notes: "",
  payment_items: [
    { id: "i", kind: "service", ref_id: "classic", name: "Corte clásico", qty: 1, unit_price: 250 },
  ],
  ...o,
});

describe("caja", () => {
  it("desglosa el IVA incluido (16%)", () => {
    expect(splitIva(116)).toEqual({ base: 100, iva: 16 });
    const { base, iva } = splitIva(250);
    expect(base + iva).toBeCloseTo(250, 2);
  });
  it("calcula subtotal - descuento + propina", () => {
    const lines = [
      { kind: "service" as const, unitPrice: 250, qty: 1 },
      { kind: "product" as const, unitPrice: 320, qty: 1 },
    ];
    expect(previewTotals(lines, null, 30).total).toBe(600);
    expect(previewTotals(lines, { kind: "corte_gratis", discount_pct: 100 }, 0)).toMatchObject({
      discount: 250,
      total: 320,
    });
    expect(previewTotals(lines, { kind: "cumple", discount_pct: 20 }, 0).discount).toBe(50);
  });
  it("el rango 'día' cubre solo hoy en hora de CDMX", () => {
    const r = periodRange("dia", "2026-12-03");
    expect(r.from).toBe("2026-12-03T06:00:00.000Z");
    expect(r.to).toBe("2026-12-04T06:00:00.000Z");
  });
  it("resume ventas y exporta CSV seguro", () => {
    expect(summarize([pay(), pay({ total: 100, tip: 0, payment_items: [] })])).toMatchObject({
      total: 400,
      tips: 50,
      cuts: 1,
      average: 200,
    });
    const csv = paymentsToCsv([pay()], {
      barber: () => '=HYPERLINK("a")',
      method: () => "Efectivo",
    });
    expect(csv).toContain(`"'=HYPERLINK(""a"")"`);
  });
  it("valida RFC", () => {
    const base = {
      paymentId: crypto.randomUUID(),
      nombre: "X",
      email: "",
      regimen: "601",
      uso: "G03",
      cp: "06700",
    };
    expect(invoiceInput.safeParse({ ...base, rfc: "xaxx010101000" }).success).toBe(true);
    expect(invoiceInput.safeParse({ ...base, rfc: "123" }).success).toBe(false);
  });
});
