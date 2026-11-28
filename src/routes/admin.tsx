import { createFileRoute } from "@tanstack/react-router";
import { AdminPage, type AdminSearch } from "@/components/admin-page";
import { dashboardQuery } from "@/lib/api";
export const Route = createFileRoute("/admin")({
  validateSearch: (s: Record<string, unknown>): AdminSearch => ({
    ...(typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
    ...(typeof s["period"] === "string" ? { period: s["period"] } : {}),
    ...(typeof s["start"] === "string" ? { start: s["start"] } : {}),
    ...(typeof s["end"] === "string" ? { end: s["end"] } : {}),
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery()),
  head: () => ({
    meta: [
      { title: "Panel del estudio | The Knights" },
      {
        name: "description",
        content:
          "Panel de ejemplo de The Knights: agenda, servicios, Knights, productos y promociones del Club VIP.",
      },
      { property: "og:title", content: "Panel del estudio | The Knights" },
      {
        property: "og:description",
        content: "La agenda y el catálogo de tu estudio en un solo lugar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Admin,
});
function Admin() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <AdminPage
      search={search}
      onSearch={(s) => {
        void navigate({ to: ".", search: s, resetScroll: false });
      }}
    />
  );
}
