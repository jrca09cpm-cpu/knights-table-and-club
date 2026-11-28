import { createFileRoute } from "@tanstack/react-router";
import { KnightsPage } from "@/components/knights-page";
import { dashboardQuery } from "@/lib/api";
export const Route = createFileRoute("/knights")({
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery()),
  head: () => ({
    meta: [
      { title: "Los Knights | The Knights Barbería" },
      {
        name: "description",
        content:
          "Conoce a Mateo, Diego e Iván. Descubre su estilo, su trabajo reciente y reserva con tu Knight favorito.",
      },
      { property: "og:title", content: "Conoce al escuadrón de The Knights" },
      {
        property: "og:description",
        content: "Cada barbero con su estilo y su apodo. Fades, barbas y cortes de autor en CDMX.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: KnightsPage,
});
