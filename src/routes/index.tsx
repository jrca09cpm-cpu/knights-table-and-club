import { createFileRoute } from "@tanstack/react-router";
import { Booking, type BookingSearch } from "@/components/booking";
import { dashboardQuery } from "@/lib/api";
export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): BookingSearch => ({
    ...(typeof s["service"] === "string" ? { service: s["service"] } : {}),
    ...(typeof s["barber"] === "string" ? { barber: s["barber"] } : {}),
    ...(s["step"] ? { step: Number(s["step"]) } : {}),
    ...(typeof s["reschedule"] === "string" ? { reschedule: s["reschedule"] } : {}),
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery()),
  head: () => ({
    meta: [
      { title: "The Knights | Agenda tu próximo corte" },
      {
        name: "description",
        content:
          "Cortes de autor con actitud urbana. Reserva tu servicio, elige a tu Knight y encuentra tu próxima silla en Roma Norte, CDMX.",
      },
      { property: "og:title", content: "The Knights | Agenda tu próximo corte" },
      {
        property: "og:description",
        content: "Sube a la silla. Sal como un Knight. Reserva tu cita en tres pasos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});
function Index() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <Booking
      search={search}
      onSearch={(s) => {
        void navigate({ to: ".", search: s, resetScroll: false });
      }}
    />
  );
}
