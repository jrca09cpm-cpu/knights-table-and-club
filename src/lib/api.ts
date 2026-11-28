import { queryOptions } from "@tanstack/react-query";
import {
  services,
  barbers,
  products,
  posts,
  reviews,
  initialProfile,
  initialSettings,
  weeklyHours,
  type WeeklyHours,
  type Service,
  type Barber,
  type Product,
  type Appointment,
} from "@/data/catalog";
let state = {
  services: [...services],
  barbers: [...barbers],
  products: [...products],
  posts: [...posts],
  reviews: [...reviews],
  profile: { ...initialProfile },
  settings: { ...initialSettings },
  appointments: [] as Appointment[],
  reservations: [] as { productId: string; quantity: number }[],
  blocks: [] as { barberId: string; date: string; time: string }[],
  weeklyHours: [...weeklyHours],
  ratedAppointments: [] as string[],
  notifications: ["Bienvenido a The Knights. Tu próximo estilo empieza aquí."],
};
export const getServices = async () => state.services;
export const getBarbers = async () => state.barbers;
export const getProducts = async () => state.products;
export const getDashboard = async () => ({ ...state });
export const dashboardQuery = () =>
  queryOptions({ queryKey: ["dashboard"], queryFn: getDashboard });
export const money = (n: number) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(n);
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
  return {
    isOpen: hour >= open && hour < close,
    label: hour >= open && hour < close ? "Abierto ahora" : "Cerrado ahora",
    detail: hour >= open && hour < close ? `Cierra ${close}:00` : `Abrimos ${open}:00`,
  };
}
export function availableTimes(service: Service, barberId: string, date: string, now = new Date()) {
  const ids = barberId === "any" ? state.barbers.map((b) => b.id) : [barberId];
  const result: string[] = [];
  const day = new Date(`${date}T12:00:00-06:00`).getUTCDay();
  for (
    let minutes = state.settings.open * 60;
    minutes + service.duration <= state.settings.close * 60;
    minutes += 30
  ) {
    const time =
      `${Math.floor(minutes / 60)}`.padStart(2, "0") + ":" + `${minutes % 60}`.padStart(2, "0");
    if (new Date(`${date}T${time}:00-06:00`) <= now) continue;
    if (
      ids.some((id) => {
        const hours = state.weeklyHours.find((h) => h.barberId === id && h.day === day);
        return (
          (!hours ||
            (hours.enabled &&
              minutes >= hours.open * 60 &&
              minutes + service.duration <= hours.close * 60)) &&
          !state.blocks.some(
            (b) => b.barberId === id && b.date === date && (b.time === "" || b.time === time),
          ) &&
          !state.appointments.some((a) => {
            if (a.barberId !== id || a.date !== date || a.status !== "confirmada") return false;
            const [h, m] = a.time.split(":").map(Number);
            const start = (h ?? 0) * 60 + (m ?? 0);
            const duration = state.services.find((s) => s.id === a.serviceId)?.duration ?? 30;
            return minutes < start + duration && minutes + service.duration > start;
          })
        );
      })
    )
      result.push(time);
  }
  return result;
}
export async function bookAppointment(
  serviceId: string,
  barberId: string,
  date: string,
  time: string,
) {
  const service = state.services.find((s) => s.id === serviceId);
  if (!service || !availableTimes(service, barberId, date).includes(time))
    throw Error("Ese horario ya no está disponible. Elige otro.");
  const resolved =
    barberId === "any"
      ? state.barbers.find((b) => availableTimes(service, b.id, date).includes(time))?.id
      : barberId;
  if (!resolved) throw Error("No hay Knights disponibles.");
  const appointment: Appointment = {
    id: crypto.randomUUID(),
    serviceId,
    barberId: resolved,
    date,
    time,
    status: "confirmada",
  };
  state = {
    ...state,
    appointments: [...state.appointments, appointment],
    notifications: [
      `Cita confirmada: ${service.name}, ${date} a las ${time}.`,
      ...state.notifications,
    ],
  };
  return appointment;
}
export async function setAppointmentStatus(
  id: string,
  status: Appointment["status"],
  admin = false,
) {
  const a = state.appointments.find((a) => a.id === id);
  if (!a) throw Error("Cita no encontrada");
  if (!admin && !canChangeAppointment(a.date, a.time))
    throw Error("Solo puedes cambiar tu cita hasta 2 horas antes.");
  if (a.status === "completada") return;
  state = {
    ...state,
    appointments: state.appointments.map((a) => (a.id === id ? { ...a, status } : a)),
    profile:
      status === "completada"
        ? { ...state.profile, stamps: state.profile.stamps + 1 }
        : state.profile,
  };
}
export async function reserveProduct(productId: string, quantity = 1) {
  const p = state.products.find((p) => p.id === productId);
  if (!p || p.stock < quantity) throw Error("No hay suficientes piezas disponibles.");
  state = {
    ...state,
    products: state.products.map((p) =>
      p.id === productId ? { ...p, stock: p.stock - quantity } : p,
    ),
    reservations: [...state.reservations, { productId, quantity }],
    notifications: [`${p.name}: apartado para recoger en el estudio.`, ...state.notifications],
  };
}
export async function updateProfile(profile: Partial<typeof initialProfile>) {
  state = { ...state, profile: { ...state.profile, ...profile } };
}
export async function updateSettings(settings: Partial<typeof initialSettings>) {
  state = { ...state, settings: { ...state.settings, ...settings } };
}
export async function saveItem(
  kind: "services" | "barbers" | "products",
  item: Service | Barber | Product,
) {
  if (kind === "services") {
    const i = item as Service;
    state = { ...state, services: [...state.services.filter((v) => v.id !== i.id), i] };
  } else if (kind === "barbers") {
    const i = item as Barber;
    state = { ...state, barbers: [...state.barbers.filter((v) => v.id !== i.id), i] };
  } else {
    const i = item as Product;
    state = { ...state, products: [...state.products.filter((v) => v.id !== i.id), i] };
  }
}
export async function deleteItem(kind: "services" | "barbers" | "products", id: string) {
  state = { ...state, [kind]: state[kind].filter((v) => v.id !== id) };
}
export async function addBlock(barberId: string, date: string, time: string) {
  state = { ...state, blocks: [...state.blocks, { barberId, date, time }] };
}
export async function removeBlock(index: number) {
  state = { ...state, blocks: state.blocks.filter((_, i) => i !== index) };
}
export async function addPost(
  title: string,
  image: string,
  mediaType: "image" | "video" = "image",
) {
  state = {
    ...state,
    posts: [
      { id: crypto.randomUUID(), title, image, mediaType, author: "The Knights", likes: 0 },
      ...state.posts,
    ],
  };
}
export async function likePost(id: string) {
  state = {
    ...state,
    posts: state.posts.map((p) => (p.id === id ? { ...p, likes: p.likes + 1 } : p)),
  };
}

export async function saveWeeklyHours(hours: WeeklyHours) {
  if (hours.close <= hours.open) throw Error("El cierre debe ser después de la apertura.");
  state = {
    ...state,
    weeklyHours: [
      ...state.weeklyHours.filter((h) => h.barberId !== hours.barberId || h.day !== hours.day),
      hours,
    ],
  };
}
export async function rescheduleAppointment(id: string, date: string, time: string) {
  const original = state.appointments.find((a) => a.id === id);
  if (
    !original ||
    original.status !== "confirmada" ||
    !canChangeAppointment(original.date, original.time)
  )
    throw Error("Solo puedes reprogramar hasta 2 horas antes.");
  const service = state.services.find((s) => s.id === original.serviceId);
  if (!service) throw Error("Servicio no disponible");
  const prior = state;
  state = { ...state, appointments: state.appointments.filter((a) => a.id !== id) };
  try {
    const replacement = await bookAppointment(original.serviceId, original.barberId, date, time);
    state = {
      ...state,
      appointments: [...state.appointments, { ...original, status: "cancelada" }],
    };
    return replacement;
  } catch (e) {
    state = prior;
    throw e;
  }
}
export async function submitReview(appointmentId: string, stars: number, text: string) {
  const appointment = state.appointments.find((a) => a.id === appointmentId);
  if (
    !appointment ||
    appointment.status !== "completada" ||
    state.ratedAppointments.includes(appointmentId)
  )
    throw Error("Solo puedes calificar una vez una cita terminada.");
  if (stars < 1 || stars > 5 || !text.trim())
    throw Error("Selecciona tus estrellas y escribe una reseña.");
  state = {
    ...state,
    ratedAppointments: [...state.ratedAppointments, appointmentId],
    reviews: [{ name: state.profile.name, text, stars }, ...state.reviews],
    barbers: state.barbers.map((b) =>
      b.id === appointment.barberId
        ? {
            ...b,
            reviews: b.reviews + 1,
            rating: Math.round(((b.rating * b.reviews + stars) / (b.reviews + 1)) * 10) / 10,
          }
        : b,
    ),
  };
}
