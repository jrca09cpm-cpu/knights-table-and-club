import { queryOptions } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { Appointment, Barber, Product, Service, WeeklyHours } from "@/data/catalog";
import {
  serviceSchema,
  barberSchema,
  productSchema,
  type Profile,
  type Availability,
} from "./knights-model";
import {
  getPublicStudio,
  getPrivateStudio,
  bookStudioAppointment,
  changeStudioAppointment,
  reserveStudioProduct,
  updateStudioProfile,
  reviewStudioAppointment,
  likeStudioPost,
  manageStudio,
} from "./studio.functions";
import {
  getCashDesk,
  processStudioPayment,
  cashAction,
  requestInvoice,
  generateInvoice,
} from "./cash.functions";
import type { InvoiceInput, PaymentInput } from "./cash-model";
export { canChangeAppointment, studioStatus, availableTimes } from "./knights-model";
export const getDashboard = getPublicStudio;
export const dashboardQuery = () =>
  queryOptions({
    queryKey: ["dashboard", "public"],
    queryFn: () => getPublicStudio(),
    staleTime: 15_000,
  });
export const privateDashboardQuery = () =>
  queryOptions({
    queryKey: ["dashboard", "private"],
    queryFn: () => getPrivateStudio(),
    staleTime: 0,
    retry: false,
  });
export const money = (n: number) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(n);
export function useStudioActions(data: Availability) {
  const book = useServerFn(bookStudioAppointment);
  const change = useServerFn(changeStudioAppointment);
  const reserve = useServerFn(reserveStudioProduct);
  const profile = useServerFn(updateStudioProfile);
  const review = useServerFn(reviewStudioAppointment);
  const like = useServerFn(likeStudioPost);
  const manage = useServerFn(manageStudio);
  return {
    bookAppointment: (serviceId: string, barberId: string, date: string, time: string) =>
      book({ data: { serviceId, barberId, date, time } }),
    rescheduleAppointment: (id: string, date: string, time: string) =>
      book({ data: { serviceId: "", barberId: "", date, time, rescheduleId: id } }),
    setAppointmentStatus: (id: string, status: Appointment["status"], _admin = false) => {
      if (status === "confirmada") throw Error("Cambio no permitido");
      return change({ data: { id, status } });
    },
    reserveProduct: (productId: string, quantity = 1) => reserve({ data: { productId, quantity } }),
    updateProfile: (value: Partial<Profile>) => profile({ data: value }),
    updateSettings: (settings: Partial<Availability["settings"]>) =>
      manage({ data: { action: "settings", settings: { ...data.settings, ...settings } } }),
    saveItem: (kind: "services" | "barbers" | "products", item: Service | Barber | Product) =>
      kind === "services"
        ? manage({ data: { action: "saveService", item: serviceSchema.parse(item) } })
        : kind === "barbers"
          ? manage({ data: { action: "saveBarber", item: barberSchema.parse(item) } })
          : manage({ data: { action: "saveProduct", item: productSchema.parse(item) } }),
    deleteItem: (kind: "services" | "barbers" | "products", id: string) =>
      manage({ data: { action: "delete", kind, id } }),
    addBlock: (barberId: string, date: string, time: string) =>
      manage({ data: { action: "block", barberId, date, time } }),
    removeBlock: (id: string) => manage({ data: { action: "removeBlock", id } }),
    addPost: (title: string, image: string, mediaType: "image" | "video" = "image") =>
      manage({
        data: {
          action: "savePost",
          item: {
            id: crypto.randomUUID(),
            title,
            image,
            mediaType,
            author: "The Knights",
            likes: 0,
          },
        },
      }),
    likePost: (id: string) => like({ data: id }),
    saveWeeklyHours: (hours: WeeklyHours) => manage({ data: { action: "hours", hours } }),
    submitReview: (appointmentId: string, stars: number, text: string) =>
      review({ data: { appointmentId, stars, text } }),
  };
}

export const cashDeskQuery = (range: { from: string; to: string }) =>
  queryOptions({
    queryKey: ["cash", range.from, range.to],
    queryFn: () => getCashDesk({ data: range }),
    staleTime: 0,
    retry: false,
  });
export function useCashActions() {
  const pay = useServerFn(processStudioPayment);
  const act = useServerFn(cashAction);
  const invoice = useServerFn(requestInvoice);
  const stamp = useServerFn(generateInvoice);
  return {
    charge: (input: PaymentInput) => pay({ data: input }),
    openCash: (initial: number) => act({ data: { action: "open", initial } }),
    closeCash: (counted: number, notes: string) =>
      act({ data: { action: "close", counted, notes } }),
    addMovement: (type: "ingreso" | "egreso", amount: number, reason: string) =>
      act({ data: { action: "movement", type, amount, reason } }),
    setCommission: (barberId: string, pct: number) =>
      act({ data: { action: "commission", barberId, pct } }),
    issueCoupon: (userId: string, kind: "corte_gratis" | "cumple", pct: number) =>
      act({ data: { action: "coupon", userId, kind, pct } }),
    requestInvoice: (input: InvoiceInput) => invoice({ data: input }),
    generateInvoice: (id: string) => stamp({ data: { id } }),
  };
}
