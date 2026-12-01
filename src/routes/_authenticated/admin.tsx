import { checkAdminAccess } from "@/lib/studio.functions";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { AdminPage, type AdminSearch } from "@/components/admin-page";
import { dashboardQuery, privateDashboardQuery } from "@/lib/api";
export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (s: Record<string, unknown>): AdminSearch => ({
    ...(typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
    ...(typeof s["period"] === "string" ? { period: s["period"] } : {}),
    ...(typeof s["start"] === "string" ? { start: s["start"] } : {}),
    ...(typeof s["end"] === "string" ? { end: s["end"] } : {}),
  }),
  beforeLoad: async () => {
    if (!(await checkAdminAccess())) throw redirect({ to: "/unauthorized" });
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(dashboardQuery()),
      context.queryClient.ensureQueryData(privateDashboardQuery()),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Panel del estudio | The Knights" },
      {
        name: "description",
        content:
          "Panel de administración de The Knights: agenda, servicios, Knights, productos y promociones del Club VIP.",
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
