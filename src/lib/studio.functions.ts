import { createServerFn } from "@tanstack/react-start";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Tables } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  serviceSchema,
  barberSchema,
  productSchema,
  postSchema,
  settingsSchema,
  profileDataSchema,
  type Profile,
  type PrivateDashboard,
  type StudioAppointment,
} from "./knights-model";

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}
function profile(row: Tables<"profiles">): Profile {
  return {
    ...profileDataSchema.parse(row.data),
    id: row.id,
    email: row.email,
    stamps: row.stamps,
    signedIn: true,
    referral: `KNIGHT-${row.id.slice(0, 8).toUpperCase()}`,
  };
}
function appointment(row: Tables<"appointments">): StudioAppointment {
  return {
    id: row.id,
    userId: row.user_id,
    serviceId: row.service_id,
    barberId: row.barber_id,
    date: row.date,
    time: row.time,
    duration: row.duration,
    price: row.price,
    status: z.enum(["confirmada", "completada", "cancelada", "no asistió"]).parse(row.status),
  };
}
// Ordinary reads always use the publishable client; RLS is the data boundary.
export const getPublicStudio = createServerFn({ method: "GET" }).handler(async () => {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("No se pudo conectar con el estudio");
  const db = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
  const [services, barbers, products, posts, settings, hours, blocks, busy, reviews] =
    await Promise.all([
      db.from("services").select("data").order("created_at"),
      db.from("barbers").select("data").order("created_at"),
      db.from("products").select("data").order("created_at"),
      db.from("posts").select("data").order("created_at", { ascending: false }),
      db.from("studio_settings").select("data").eq("id", 1).single(),
      db.from("weekly_hours").select("barber_id,day,open,close,enabled"),
      db.from("blocks").select("id,barber_id,date,time").order("created_at"),
      db.rpc("public_busy_slots"),
      db
        .from("reviews")
        .select("id,name,text,stars")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
  for (const r of [services, barbers, products, posts, settings, hours, blocks, busy, reviews])
    check(r.error);
  return {
    services: (services.data ?? []).map((r) => serviceSchema.parse(r.data)),
    barbers: (barbers.data ?? []).map((r) => barberSchema.parse(r.data)),
    products: (products.data ?? []).map((r) => productSchema.parse(r.data)),
    posts: (posts.data ?? []).map((r) => postSchema.parse(r.data)),
    settings: settingsSchema.parse(settings.data?.data),
    weeklyHours: (hours.data ?? []).map((h) => ({
      barberId: h.barber_id,
      day: h.day,
      open: h.open,
      close: h.close,
      enabled: h.enabled,
    })),
    blocks: (blocks.data ?? []).map((b) => ({
      id: b.id,
      barberId: b.barber_id,
      date: b.date,
      time: b.time,
    })),
    busySlots: (busy.data ?? []).map((b) => ({
      barberId: b.barber_id,
      date: b.date,
      time: b.time,
      duration: b.duration,
    })),
    reviews: reviews.data ?? [],
  };
});
export const getPrivateStudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PrivateDashboard> => {
    const db = context.supabase;
    const [own, role, appointments, reservations, ratings, likes, coupons] = await Promise.all([
      db.from("profiles").select("*").eq("id", context.userId).single(),
      db.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      db.from("appointments").select("*").order("date", { ascending: false }).limit(1000),
      db.from("reservations").select("id,user_id,product_id,quantity").limit(1000),
      db.from("review_ratings").select("appointment_id"),
      db.from("post_likes").select("post_id"),
      // Tabla nueva (aún fuera de types.ts); RLS ya limita a los cupones del usuario/admin.
      (db as unknown as SupabaseClient)
        .from("coupons")
        .select("id,kind,discount_pct")
        .eq("user_id", context.userId)
        .is("used_at", null),
    ]);
    for (const r of [own, role, appointments, reservations, ratings, likes, coupons]) check(r.error);
    if (!own.data) throw new Error("Perfil no disponible");
    const clients = role.data
      ? await db.from("profiles").select("*").order("created_at", { ascending: false }).limit(1000)
      : null;
    check(clients?.error ?? null);
    const rows = (appointments.data ?? []).map(appointment);
    return {
      profile: profile(own.data),
      isAdmin: role.data === true,
      clients: (clients?.data ?? []).map(profile),
      appointments: rows,
      coupons: (coupons.data ?? []).map((c) => ({
        id: String(c.id),
        kind: c.kind === "cumple" ? ("cumple" as const) : ("corte_gratis" as const),
        discountPct: Number(c.discount_pct),
      })),
      reservations: (reservations.data ?? []).map((r) => ({
        id: r.id,
        userId: r.user_id,
        productId: r.product_id,
        quantity: r.quantity,
      })),
      ratedAppointments: (ratings.data ?? []).map((r) => r.appointment_id),
      likedPosts: (likes.data ?? []).map((r) => r.post_id),
      notifications: rows
        .filter((a) => a.userId === context.userId)
        .slice(0, 10)
        .map((a) => `Cita ${a.status}: ${a.date} a las ${a.time}.`),
    };
  });
export const checkAdminAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const r = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    check(r.error);
    return r.data === true;
  });
const date = z.iso.date();
const time = z.string().regex(/^(0[0-9]|1[0-9]|2[0-3]):(00|30)$/);
export const bookStudioAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      serviceId: z.string(),
      barberId: z.string(),
      date,
      time,
      rescheduleId: z.uuid().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("book_knight", {
      _service: data.serviceId,
      _barber: data.barberId,
      _date: data.date,
      _time: data.time,
      ...(data.rescheduleId ? { _reschedule: data.rescheduleId } : {}),
    });
    check(r.error);
    if (!r.data) throw new Error("No se pudo reservar");
    return appointment(r.data);
  });
export const changeStudioAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ id: z.uuid(), status: z.enum(["cancelada", "completada", "no asistió"]) }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("change_knight_appointment", {
      _id: data.id,
      _status: data.status,
    });
    check(r.error);
  });
export const reserveStudioProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ productId: z.string(), quantity: z.number().int().min(1).max(100) }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("reserve_knight_product", {
      _product: data.productId,
      _quantity: data.quantity,
    });
    check(r.error);
  });
export const updateStudioProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(profileDataSchema.partial())
  .handler(async ({ data, context }) => {
    const old = await context.supabase
      .from("profiles")
      .select("data")
      .eq("id", context.userId)
      .single();
    check(old.error);
    const r = await context.supabase
      .from("profiles")
      .update({
        data: profileDataSchema.parse({ ...profileDataSchema.parse(old.data?.data), ...data }),
      })
      .eq("id", context.userId);
    check(r.error);
  });
export const reviewStudioAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      appointmentId: z.uuid(),
      stars: z.number().int().min(1).max(5),
      text: z.string().trim().min(1).max(2000),
    }),
  )
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("review_knight", {
      _appointment: data.appointmentId,
      _stars: data.stars,
      _text: data.text,
    });
    check(r.error);
  });
export const likeStudioPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.string())
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("like_knight_post", { _post: data });
    check(r.error);
  });
export const manageStudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("saveService"), item: serviceSchema }),
      z.object({ action: z.literal("saveBarber"), item: barberSchema }),
      z.object({ action: z.literal("saveProduct"), item: productSchema }),
      z.object({ action: z.literal("savePost"), item: postSchema }),
      z.object({
        action: z.literal("delete"),
        kind: z.enum(["services", "barbers", "products"]),
        id: z.string(),
      }),
      z.object({ action: z.literal("settings"), settings: settingsSchema }),
      z.object({
        action: z.literal("hours"),
        hours: z
          .object({
            barberId: z.string(),
            day: z.number().int().min(0).max(6),
            open: z.number().int().min(0).max(23),
            close: z.number().int().min(1).max(24),
            enabled: z.boolean(),
          })
          .refine((h) => h.close > h.open, "El cierre debe ser después de la apertura"),
      }),
      z.object({
        action: z.literal("block"),
        barberId: z.string(),
        date,
        time: z.union([z.literal(""), time]),
      }),
      z.object({ action: z.literal("removeBlock"), id: z.uuid() }),
    ]),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const role = await db.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    check(role.error);
    if (!role.data) throw new Error("Solo administradores pueden cambiar el estudio");
    switch (data.action) {
      case "saveService":
        check((await db.from("services").upsert({ id: data.item.id, data: data.item })).error);
        break;
      case "saveBarber":
        check((await db.from("barbers").upsert({ id: data.item.id, data: data.item })).error);
        break;
      case "saveProduct":
        check((await db.from("products").upsert({ id: data.item.id, data: data.item })).error);
        break;
      case "savePost":
        check((await db.from("posts").upsert({ id: data.item.id, data: data.item })).error);
        break;
      case "delete":
        check((await db.from(data.kind).delete().eq("id", data.id)).error);
        break;
      case "settings":
        check((await db.from("studio_settings").update({ data: data.settings }).eq("id", 1)).error);
        break;
      case "hours":
        check(
          (
            await db.from("weekly_hours").upsert({
              barber_id: data.hours.barberId,
              day: data.hours.day,
              open: data.hours.open,
              close: data.hours.close,
              enabled: data.hours.enabled,
            })
          ).error,
        );
        break;
      case "block":
        check(
          (
            await db
              .from("blocks")
              .insert({ barber_id: data.barberId, date: data.date, time: data.time })
          ).error,
        );
        break;
      case "removeBlock":
        check((await db.from("blocks").delete().eq("id", data.id)).error);
        break;
    }
  });
