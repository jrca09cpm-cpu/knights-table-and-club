import { describe, it, expect } from "vitest";
import { services, barbers, initialSettings, weeklyHours } from "@/data/catalog";
import {
  canChangeAppointment,
  studioStatus,
  availableTimes,
  type Availability,
  profileDataSchema,
  settingsSchema,
} from "@/lib/knights-model";
import { safeDestination } from "@/lib/auth-navigation";
const availability = (): Availability => ({
  barbers,
  settings: initialSettings,
  weeklyHours,
  blocks: [],
  busySlots: [],
});
describe("Reglas de The Knights", () => {
  it.each([
    ["vip", 350, 80],
    ["beard", 180, 30],
    ["classic", 250, 45],
    ["combo", 380, 70],
    ["brows", 90, 15],
    ["kid", 180, 30],
  ])("respeta precio y duración de %s", (id, price, duration) => {
    const s = services.find((s) => s.id === id);
    expect(s?.price).toBe(price);
    expect(s?.duration).toBe(duration);
  });
  it("permite cambiar hasta dos horas antes y no después", () => {
    expect(canChangeAppointment("2026-11-28", "12:00", new Date("2026-11-28T10:00:00-06:00"))).toBe(
      true,
    );
    expect(canChangeAppointment("2026-11-28", "12:00", new Date("2026-11-28T10:00:01-06:00"))).toBe(
      false,
    );
  });
  it("abre a las 10 y cierra a las 20 en CDMX", () => {
    expect(studioStatus(new Date("2026-11-28T09:59:00-06:00")).isOpen).toBe(false);
    expect(studioStatus(new Date("2026-11-28T10:00:00-06:00")).isOpen).toBe(true);
    expect(studioStatus(new Date("2026-11-28T19:59:00-06:00")).isOpen).toBe(true);
    expect(studioStatus(new Date("2026-11-28T20:00:00-06:00")).isOpen).toBe(false);
  });
  it("el corte gratis requiere ocho sellos", () => {
    expect(initialSettings.vipGoal).toBe(8);
  });
  it("no muestra horas ocupadas ni permite terminar después del cierre", () => {
    const s = services.find((s) => s.id === "vip");
    if (!s) throw Error("Falta servicio");
    const data = availability();
    expect(availableTimes(s, "mateo", "2099-11-28", data)).toContain("18:30");
    expect(availableTimes(s, "mateo", "2099-11-28", data)).not.toContain("19:00");
    data.busySlots.push({ barberId: "mateo", date: "2099-11-28", time: "10:00", duration: 80 });
    expect(availableTimes(s, "mateo", "2099-11-28", data)).not.toContain("11:00");
    expect(availableTimes(s, "diego", "2099-11-28", data)).toContain("10:00");
  });
  it("respeta horarios por Knight", () => {
    const s = services.find((s) => s.id === "classic");
    if (!s) throw Error("Falta servicio");
    const data = availability();
    const date = "2099-12-02";
    const day = new Date(`${date}T12:00:00-06:00`).getUTCDay();
    data.weeklyHours = [{ barberId: "ivan", day, open: 12, close: 18, enabled: true }];
    expect(availableTimes(s, "ivan", date, data)).not.toContain("10:00");
    expect(availableTimes(s, "ivan", date, data)).toContain("12:00");
    expect(availableTimes(s, "ivan", date, data)).not.toContain("17:30");
  });
  it("un bloqueo no permite citas que lo crucen", () => {
    const s = services.find((s) => s.id === "vip");
    if (!s) throw Error("Falta servicio");
    const data = availability();
    data.blocks.push({ id: "block", barberId: "mateo", date: "2099-11-28", time: "11:00" });
    expect(availableTimes(s, "mateo", "2099-11-28", data)).not.toContain("10:00");
    expect(availableTimes(s, "mateo", "2099-11-28", data)).toContain("11:30");
  });
  it("el perfil editable no permite roles ni sellos", () => {
    const result = profileDataSchema.partial().parse({ name: "Jero", stamps: 100, role: "admin" });
    expect(result).toEqual({ name: "Jero" });
  });
  it("rechaza redirecciones externas al entrar", () => {
    expect(safeDestination("https://evil.example")).toBe("/mi-cuenta");
    expect(safeDestination("//evil.example")).toBe("/mi-cuenta");
    expect(safeDestination("/\\evil.example")).toBe("/mi-cuenta");
    expect(safeDestination("/admin?tab=agenda")).toBe("/admin?tab=agenda");
  });
  it("valida la meta VIP y apertura antes de guardar", () => {
    expect(settingsSchema.safeParse({ ...initialSettings, vipGoal: 0 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...initialSettings, close: 10 }).success).toBe(false);
    expect(settingsSchema.safeParse(initialSettings).success).toBe(true);
  });
});
