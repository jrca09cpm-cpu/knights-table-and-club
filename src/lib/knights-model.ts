import { z } from "zod";
import type { Appointment, Barber, Product, Service, WeeklyHours } from "@/data/catalog";

const text = z.string().max(2000);
const media = z
  .string()
  .max(28_000_000)
  .refine(
    (v) =>
      v === "" ||
      v.startsWith("/__l5e/assets-v1/") ||
      /^https:\/\//.test(v) ||
      /^data:(image\/(jpeg|png|webp|gif)|video\/(mp4|webm));base64,/.test(v),
    "Archivo no válido",
  );
export const serviceSchema = z.object({
  id: text,
  name: text.min(1),
  price: z.number().nonnegative(),
  duration: z.number().int().positive(),
  description: text,
  featured: z.boolean(),
  badge: text,
});
export const barberSchema = z.object({
  id: text,
  name: text.min(1),
  nickname: text,
  specialty: text,
  rating: z.number().min(0).max(5),
  reviews: z.number().int().nonnegative(),
  bio: text,
  photo: media,
  instagram: text,
  tiktok: text,
});
export const productSchema = z.object({
  id: text,
  name: text.min(1),
  description: text,
  category: text,
  price: z.number().nonnegative(),
  stock: z.number().int().nonnegative(),
  photo: media,
});
export const postSchema = z.object({
  id: text,
  title: text.min(1),
  author: text,
  image: media,
  likes: z.number().int().nonnegative(),
  mediaType: z.enum(["image", "video"]),
});
export const settingsSchema = z
  .object({
    name: text.min(1),
    address: text,
    open: z.number().int().min(0).max(23),
    close: z.number().int().min(1).max(24),
    whatsapp: text,
    vipGoal: z.number().int().positive(),
    birthdayDiscount: z.number().min(0).max(100),
    birthdayText: text,
    referralBenefit: text,
  })
  .refine((v) => v.close > v.open, "El cierre debe ser después de la apertura");
export const profileDataSchema = z.object({
  name: text.min(1),
  phone: text,
  birthday: text,
  emailNotifications: z.boolean(),
  whatsappNotifications: z.boolean(),
  appNotifications: z.boolean(),
});
export type Profile = z.infer<typeof profileDataSchema> & {
  id: string;
  email: string;
  stamps: number;
  signedIn: boolean;
  referral: string;
};
export type BusySlot = { barberId: string; date: string; time: string; duration: number };
export type StudioAppointment = Appointment & { userId: string; duration: number; price: number };
export type PrivateDashboard = {
  profile: Profile;
  isAdmin: boolean;
  clients: Profile[];
  appointments: StudioAppointment[];
  reservations: { id: string; userId: string; productId: string; quantity: number }[];
  coupons: { id: string; kind: "corte_gratis" | "cumple"; discountPct: number }[];
  ratedAppointments: string[];
  likedPosts: string[];
  notifications: string[];
};
export const guestProfile: Profile = {
  id: "",
  email: "",
  name: "Knight",
  phone: "",
  birthday: "",
  stamps: 0,
  signedIn: false,
  referral: "",
  emailNotifications: true,
  whatsappNotifications: true,
  appNotifications: true,
};
export const guestDashboard: PrivateDashboard = {
  profile: guestProfile,
  isAdmin: false,
  clients: [],
  appointments: [],
  reservations: [],
  coupons: [],
  ratedAppointments: [],
  likedPosts: [],
  notifications: [],
};
export type Availability = {
  barbers: Barber[];
  settings: z.infer<typeof settingsSchema>;
  weeklyHours: WeeklyHours[];
  blocks: { id: string; barberId: string; date: string; time: string }[];
  busySlots: BusySlot[];
};
export function canChangeAppointment(date: string, time: string, now = new Date()) {
  return new Date(`${date}T${time}:00-06:00`).getTime() - now.getTime() >= 2 * 60 * 60 * 1000;
}
export function studioStatus(now = new Date(), open = 10, close = 20) {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "America/Mexico_City",
    }).format(now),
  );
  const isOpen = hour >= open && hour < close;
  return {
    isOpen,
    label: isOpen ? "Abierto ahora" : "Cerrado ahora",
    detail: isOpen ? `Cierra ${close}:00` : `Abrimos ${open}:00`,
  };
}
export function availableTimes(
  service: Service,
  barberId: string,
  date: string,
  data: Availability,
  now = new Date(),
) {
  const ids = data.barbers.filter((b) => barberId === "any" || b.id === barberId).map((b) => b.id);
  const day = new Date(`${date}T12:00:00-06:00`).getUTCDay();
  const result: string[] = [];
  const minutesOf = (time: string) => {
    const [h, m] = time.split(":").map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  };
  for (
    let minutes = data.settings.open * 60;
    minutes + service.duration <= data.settings.close * 60;
    minutes += 30
  ) {
    const time =
      `${Math.floor(minutes / 60)}`.padStart(2, "0") + ":" + `${minutes % 60}`.padStart(2, "0");
    if (new Date(`${date}T${time}:00-06:00`) <= now) continue;
    if (
      ids.some((id) => {
        const hours = data.weeklyHours.find((h) => h.barberId === id && h.day === day);
        return (
          (!hours ||
            (hours.enabled &&
              minutes >= hours.open * 60 &&
              minutes + service.duration <= hours.close * 60)) &&
          !data.blocks.some(
            (b) =>
              b.barberId === id &&
              b.date === date &&
              (!b.time ||
                (minutesOf(b.time) < minutes + service.duration &&
                  minutesOf(b.time) + 30 > minutes)),
          ) &&
          !data.busySlots.some(
            (a) =>
              a.barberId === id &&
              a.date === date &&
              minutes < minutesOf(a.time) + a.duration &&
              minutes + service.duration > minutesOf(a.time),
          )
        );
      })
    )
      result.push(time);
  }
  return result;
}
