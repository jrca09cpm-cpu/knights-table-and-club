import { createFileRoute } from "@tanstack/react-router";
import { ProductsPage } from "@/components/products-page";
import { dashboardQuery } from "@/lib/api";
export const Route = createFileRoute("/productos")({
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery()),
  head: () => ({
    meta: [
      { title: "Productos de barbería | The Knights" },
      {
        name: "description",
        content:
          "Cera, aceite, shampoo y bálsamo para mantener tu estilo. Aparta tus productos y recógelos en The Knights.",
      },
      { property: "og:title", content: "Productos de barbería | The Knights" },
      {
        property: "og:description",
        content:
          "Lo que aplicamos en la silla, para tu estilo en casa. Aparta y recoge en el estudio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProductsPage,
});
