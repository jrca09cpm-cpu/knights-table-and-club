import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth-provider";
import { Page, Badge } from "@/components/knights-ui";
import { Button } from "@/components/ui/button";
import { authError } from "@/lib/auth-navigation";
export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nueva contraseña | The Knights" },
      {
        name: "description",
        content: "Restablece de forma segura la contraseña de tu cuenta The Knights.",
      },
      { property: "og:title", content: "Recupera tu cuenta | The Knights" },
      {
        property: "og:description",
        content: "Elige una nueva contraseña para volver al Club VIP.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});
function ResetPassword() {
  const { user, ready, recovery } = useAuth();
  const [recoveryLink, setRecoveryLink] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setRecoveryLink(new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery");
  }, []);
  return (
    <Page>
      <section className="max-w-md mx-auto py-12">
        <Badge>THE KNIGHTS</Badge>
        <h1 className="page-title">Nueva contraseña</h1>
        {done ? (
          <div className="grid gap-5">
            <p role="status">Tu contraseña se actualizó.</p>
            <Button variant="gold" asChild>
              <Link to="/mi-cuenta">Ir a mi cuenta</Link>
            </Button>
          </div>
        ) : !ready ? (
          <p>Validando enlace…</p>
        ) : !user || !(recovery || recoveryLink) ? (
          <div className="grid gap-5">
            <p role="alert" className="text-sm text-muted-foreground">
              El enlace no es válido o ya venció. Solicita uno nuevo.
            </p>
            <Button variant="gold" asChild>
              <Link to="/auth" search={{ redirect: "/mi-cuenta" }}>Recuperar acceso</Link>
            </Button>
          </div>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const password = String(f.get("password"));
              if (password !== f.get("confirm")) {
                setError("Las contraseñas no coinciden.");
                return;
              }
              setBusy(true);
              setError("");
              const r = await supabase.auth.updateUser({ password });
              setBusy(false);
              if (r.error) setError(authError(r.error.message));
              else setDone(true);
            }}
          >
            <label className="form-label">
              Nueva contraseña
              <input
                type="password"
                name="password"
                className="form-field"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>
            <label className="form-label">
              Confirmar contraseña
              <input
                type="password"
                name="confirm"
                className="form-field"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button variant="gold" disabled={busy} type="submit">
              {busy ? "Guardando…" : "Guardar contraseña"}
            </Button>
          </form>
        )}
      </section>
    </Page>
  );
}
