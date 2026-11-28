import { describe, it, expect } from "vitest";
import { services, initialSettings } from "@/data/catalog";
import {
  canChangeAppointment,
  studioStatus,
  availableTimes,
  bookAppointment,
  getDashboard,
  setAppointmentStatus,
  rescheduleAppointment,
  saveWeeklyHours,
  submitReview,
} from "@/lib/api";
describe("Reglas de The Knights", () => {
  it.each([
    ["vip", 350, 80],
    ["beard", 180, 30],
    ["classic", 250, 45],
    ["combo", 380, 70],
    ["brows", 90, 15],
    ["kid", 180, 30],
  ])("respeta precio y duración de %s", (id, price, duration) => {
    const service = services.find((s) => s.id === id);
    expect(service?.price).toBe(price);
    expect(service?.duration).toBe(duration);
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
  it("no muestra horas ocupadas ni permite que una cita termine después de las 20", async () => {
    const vip = services.find((s) => s.id === "vip");
    if (!vip) throw Error("Servicio VIP faltante");
    const date = "2099-11-28";
    expect(availableTimes(vip, "mateo", date)).toContain("18:30");
    expect(availableTimes(vip, "mateo", date)).not.toContain("19:00");
    const appointment = await bookAppointment("vip", "mateo", date, "10:00");
    expect(availableTimes(vip, "mateo", date)).not.toContain("10:00");
    expect(availableTimes(vip, "mateo", date)).not.toContain("11:00");
    expect(availableTimes(vip, "diego", date)).toContain("10:00");
    await setAppointmentStatus(appointment.id, "completada", true);
    const after = await getDashboard();
    expect(after.profile.stamps).toBe(1);
    await setAppointmentStatus(appointment.id, "completada", true);
    expect((await getDashboard()).profile.stamps).toBe(1);
  });
  it("reprograma una cita y deja solo una reserva activa", async () => {
    const a = await bookAppointment("classic", "diego", "2099-12-01", "10:00");
    const replacement = await rescheduleAppointment(a.id, "2099-12-01", "12:00");
    const data = await getDashboard();
    expect(data.appointments.find((v) => v.id === a.id)?.status).toBe("cancelada");
    expect(data.appointments.find((v) => v.id === replacement.id)?.time).toBe("12:00");
  });
  it("respeta los horarios semanales de cada Knight", async () => {
    const service = services.find((s) => s.id === "classic");
    if (!service) throw Error("Servicio faltante");
    const date = "2099-12-02";
    const day = new Date(`${date}T12:00:00-06:00`).getUTCDay();
    await saveWeeklyHours({ barberId: "ivan", day, open: 12, close: 18, enabled: true });
    expect(availableTimes(service, "ivan", date)).not.toContain("10:00");
    expect(availableTimes(service, "ivan", date)).toContain("12:00");
    expect(availableTimes(service, "ivan", date)).not.toContain("17:30");
  });
  it("solo permite reseñas después de una cita completada", async () => {
    const a = await bookAppointment("classic", "mateo", "2099-12-03", "10:00");
    await expect(submitReview(a.id, 5, "Excelente corte")).rejects.toThrow();
    await setAppointmentStatus(a.id, "completada", true);
    await submitReview(a.id, 5, "Excelente corte");
    expect((await getDashboard()).reviews[0]?.text).toBe("Excelente corte");
    await expect(submitReview(a.id, 5, "Segunda reseña")).rejects.toThrow();
  });
});
