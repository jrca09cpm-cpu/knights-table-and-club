import { createFileRoute } from "@tanstack/react-router";
import { AccountPage } from "@/components/account-page";
import { dashboardQuery } from "@/lib/api";
export const Route = createFileRoute("/mi-cuenta")({
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery()),
  head: () => ({
    meta: [
      { title: "Mi cuenta y Club VIP | The Knights" },
      {
        name: "description",
        content:
          "Consulta tus citas, actualiza tu perfil y reúne los ocho sellos para tu corte gratis en el Club VIP de The Knights.",
      },
      { property: "og:title", content: "Mi cuenta y Club VIP | The Knights" },
      {
        property: "og:description",
        content: "Tus citas, tu estilo y tus recompensas, en un solo lugar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AccountPage,
});
