import studio from "@/assets/studio.webp.asset.json";
import tools from "@/assets/tools.webp.asset.json";
import mateo from "@/assets/mateo.webp.asset.json";
import diego from "@/assets/diego.webp.asset.json";
import ivan from "@/assets/ivan.webp.asset.json";
import wax from "@/assets/wax.webp.asset.json";
import oil from "@/assets/oil.webp.asset.json";
import shampoo from "@/assets/shampoo.webp.asset.json";
import balm from "@/assets/balm.webp.asset.json";
import fade from "@/assets/fade.webp.asset.json";
import shave from "@/assets/shave.webp.asset.json";
export const images = { studio: studio.url, tools: tools.url };
export type Service = {
  id: string;
  name: string;
  price: number;
  duration: number;
  description: string;
  featured: boolean;
  badge: string;
};
export type Barber = {
  id: string;
  name: string;
  nickname: string;
  specialty: string;
  rating: number;
  reviews: number;
  bio: string;
  photo: string;
  instagram: string;
  tiktok: string;
};
export type Product = {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  photo: string;
};
export type Appointment = {
  id: string;
  serviceId: string;
  barberId: string;
  date: string;
  time: string;
  status: "confirmada" | "completada" | "cancelada" | "no asistió";
};
export const services: Service[] = [
  {
    id: "vip",
    name: "Paquete VIP",
    price: 350,
    duration: 80,
    description: "Lavado de cabello, corte, barba y cejas",
    featured: true,
    badge: "MÁS POPULAR",
  },
  {
    id: "beard",
    name: "Barba & toalla caliente",
    price: 180,
    duration: 30,
    description: "Perfilado de barba y ritual de toalla caliente",
    featured: false,
    badge: "",
  },
  {
    id: "classic",
    name: "Corte clásico",
    price: 250,
    duration: 45,
    description: "Tu estilo, con un acabado impecable",
    featured: false,
    badge: "",
  },
  {
    id: "combo",
    name: "Corte + Barba",
    price: 380,
    duration: 70,
    description: "El look completo, de principio a fin",
    featured: false,
    badge: "COMBO",
  },
  {
    id: "brows",
    name: "Diseño de cejas",
    price: 90,
    duration: 15,
    description: "Los detalles hacen la diferencia",
    featured: false,
    badge: "",
  },
  {
    id: "kid",
    name: "Corte niño",
    price: 180,
    duration: 30,
    description: "Un gran estilo para los pequeños Knights",
    featured: false,
    badge: "",
  },
];
export const barbers: Barber[] = [
  {
    id: "mateo",
    name: "Mateo Ríos",
    nickname: "El Rey del Fade",
    specialty: "Fades & Diseño",
    rating: 5,
    reviews: 24,
    bio: "Nueve años detrás de la silla. Especialista en fades limpios y diseños que hacen la diferencia. Cada corte tiene su propia identidad.",
    photo: mateo.url,
    instagram: "https://www.instagram.com/",
    tiktok: "https://www.tiktok.com/",
  },
  {
    id: "diego",
    name: "Diego Salas",
    nickname: "La Navaja de Oro",
    specialty: "Barba clásica",
    rating: 4.5,
    reviews: 18,
    bio: "La barba es su firma: navaja, toalla caliente y paciencia. Un apasionado de los rituales clásicos y los acabados perfectos.",
    photo: diego.url,
    instagram: "https://www.instagram.com/",
    tiktok: "https://www.tiktok.com/",
  },
  {
    id: "ivan",
    name: "Iván Cruz",
    nickname: "El Alquimista",
    specialty: "Texturizados y color",
    rating: 4.5,
    reviews: 16,
    bio: "Texturizados, rizos y cortes modernos para cabello difícil. Le encanta transformar ideas en un estilo que se sienta tuyo.",
    photo: ivan.url,
    instagram: "https://www.instagram.com/",
    tiktok: "https://www.tiktok.com/",
  },
];
export const products: Product[] = [
  {
    id: "wax",
    name: "Cera mate texturizante",
    description: "Fijación fuerte, acabado sin brillo. 100 g.",
    category: "STYLING",
    price: 320,
    stock: 12,
    photo: wax.url,
  },
  {
    id: "oil",
    name: "Aceite para barba",
    description: "Cedro y argán. Suaviza y da brillo sin grasa. 30 ml.",
    category: "BARBA",
    price: 280,
    stock: 8,
    photo: oil.url,
  },
  {
    id: "shampoo",
    name: "Shampoo anticaída",
    description: "Limpieza profunda con cafeína y biotina. 250 ml.",
    category: "CABELLO",
    price: 260,
    stock: 6,
    photo: shampoo.url,
  },
  {
    id: "balm",
    name: "Bálsamo para barba",
    description: "Manteca de karité y abeto. Control y nutrición. 60 g.",
    category: "BARBA",
    price: 240,
    stock: 4,
    photo: balm.url,
  },
];
export type Post = {
  id: string;
  title: string;
  author: string;
  image: string;
  likes: number;
  mediaType: "image" | "video";
};
export const posts: Post[] = [
  {
    id: "fade",
    title: "Un fade a otro nivel",
    author: "Mateo",
    image: fade.url,
    likes: 128,
    mediaType: "image",
  },
  {
    id: "ritual",
    title: "El ritual de la navaja",
    author: "Diego",
    image: shave.url,
    likes: 96,
    mediaType: "image",
  },
  {
    id: "tools",
    title: "Herramientas de la casa",
    author: "The Knights",
    image: tools.url,
    likes: 74,
    mediaType: "image",
  },
  {
    id: "studio",
    title: "Tu próxima silla",
    author: "Iván",
    image: studio.url,
    likes: 112,
    mediaType: "image",
  },
];
export const reviews = [
  {
    name: "Luis M.",
    text: "El mejor fade que me han hecho. Mateo se rifó, vuelvo seguro.",
    stars: 5,
  },
  {
    name: "Carlos R.",
    text: "El ritual de barba vale cada peso. Gran atención y buen ambiente.",
    stars: 5,
  },
  {
    name: "Andrés G.",
    text: "Justo el corte que quería. La experiencia está a otro nivel.",
    stars: 5,
  },
];
export const initialSettings = {
  name: "The Knights",
  address: "Av. Álvaro Obregón 128, Roma Norte, CDMX",
  open: 10,
  close: 20,
  whatsapp: "",
  vipGoal: 8,
  birthdayDiscount: 15,
  birthdayText: "Celebra tu cumpleaños con un corte a tu estilo",
  referralBenefit: "Un sello extra para ti y tu amigo",
};
export const initialProfile = {
  name: "Jero",
  email: "jero@ejemplo.com",
  phone: "",
  birthday: "",
  stamps: 0,
  signedIn: true,
  referral: "KNIGHT-JERO",
  emailNotifications: true,
  whatsappNotifications: true,
  appNotifications: true,
};

export const weekDays = [
  { id: 0, label: "Domingo" },
  { id: 1, label: "Lunes" },
  { id: 2, label: "Martes" },
  { id: 3, label: "Miércoles" },
  { id: 4, label: "Jueves" },
  { id: 5, label: "Viernes" },
  { id: 6, label: "Sábado" },
];
export type WeeklyHours = {
  barberId: string;
  day: number;
  open: number;
  close: number;
  enabled: boolean;
};
export const weeklyHours: WeeklyHours[] = barbers.flatMap((b) =>
  weekDays.map((d) => ({ barberId: b.id, day: d.id, open: 10, close: 20, enabled: true })),
);
