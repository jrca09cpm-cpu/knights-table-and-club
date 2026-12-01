import { createFileRoute, Link } from "@tanstack/react-router";
import { Page, Badge } from "@/components/knights-ui";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/unauthorized")({
  head: () => ({
    meta: [
      { title: "Acceso restringido | The Knights" },
      {
        name: "description",
        content: "El panel de The Knights está reservado al equipo administrador.",
      },
      { property: "og:title", content: "Acceso restringido | The Knights" },
      {
        property: "og:description",
        content: "Tu cuenta de cliente conserva acceso a tus citas y Club VIP.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <Page>
      <Badge>PANEL DEL ESTUDIO</Badge>
      <h1 className="page-title">Acceso restringido</h1>
      <p className="page-description">Esta cuenta no tiene permiso para administrar el estudio.</p>
      <Button variant="gold" asChild>
        <Link to="/mi-cuenta">Mi cuenta</Link>
      </Button>
    </Page>
  ),
});
