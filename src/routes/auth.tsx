import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth-provider";
import { Page, Badge } from "@/components/knights-ui";
import { Button } from "@/components/ui/button";
import { safeDestination, authError } from "@/lib/auth-navigation";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({ redirect: safeDestination(s["redirect"]) }),
  head: () => ({
    meta: [
      { title: "Acceso y registro | The Knights" },
      {
        name: "description",
        content:
          "Entra a tu cuenta The Knights o regístrate para reservar y reunir tus sellos VIP.",
      },
      { property: "og:title", content: "Tu cuenta | The Knights" },
      {
        property: "og:description",
        content: "Reserva tu silla y forma parte del Club VIP de The Knights.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});
function AuthPage() {
  const { user, ready } = useAuth();
  const navigate = Route.useNavigate();
  const search = Route.useSearch();
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  useEffect(() => {
    if (ready && user) void navigate({ href: safeDestination(search.redirect), replace: true });
  }, [ready, user, search.redirect, navigate]);
  return (
    <Page>
      <section className="max-w-md mx-auto py-8 sm:py-12">
        <Badge>THE KNIGHTS · CLUB VIP</Badge>
        <h1 className="page-title">
          {mode === "signup"
            ? "Crea tu cuenta"
            : mode === "forgot"
              ? "Recupera tu acceso"
              : "Bienvenido, Knight"}
        </h1>
        {sent ? (
          <div className="grid gap-5">
            <p role="status" className="text-sm text-muted-foreground">
              {sent}
            </p>
            <Button
              variant="gold"
              onClick={() => {
                setSent("");
                setMode("login");
              }}
            >
              Volver a iniciar sesión
            </Button>
          </div>
        ) : (
          <>
            {mode !== "forgot" && (
              <div className="flex gap-2 mb-6">
                <Button
                  variant={mode === "login" ? "gold" : "outline"}
                  onClick={() => {
                    setMode("login");
                    setError("");
                  }}
                >
                  Iniciar sesión
                </Button>
                <Button
                  variant={mode === "signup" ? "gold" : "outline"}
                  onClick={() => {
                    setMode("signup");
                    setError("");
                  }}
                >
                  Registrarme
                </Button>
              </div>
            )}
            <form
              className="grid gap-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const email = String(form.get("email")).trim();
                const password = String(form.get("password") ?? "");
                setBusy(true);
                setError("");
                try {
                  if (mode === "forgot") {
                    const r = await supabase.auth.resetPasswordForEmail(email, {
                      redirectTo: `${window.location.origin}/reset-password`,
                    });
                    if (r.error) throw r.error;
                    setSent(
                      "Si ese correo tiene una cuenta, recibirás un enlace para cambiar tu contraseña.",
                    );
                  } else if (mode === "signup") {
                    const r = await supabase.auth.signUp({
                      email,
                      password,
                      options: {
                        emailRedirectTo: window.location.origin,
                        data: { name: String(form.get("name")).trim() },
                      },
                    });
                    if (r.error) throw r.error;
                    if (!r.data.session)
                      setSent("Revisa tu correo y confirma tu cuenta antes de iniciar sesión.");
                  } else {
                    const r = await supabase.auth.signInWithPassword({ email, password });
                    if (r.error) throw r.error;
                    await navigate({ href: safeDestination(search.redirect), replace: true });
                  }
                } catch (e) {
                  setError(authError(e instanceof Error ? e.message : ""));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {mode === "signup" && (
                <label className="form-label">
                  Nombre
                  <input
                    className="form-field"
                    name="name"
                    autoComplete="name"
                    required
                    maxLength={100}
                  />
                </label>
              )}
              <label className="form-label">
                Correo electrónico
                <input
                  className="form-field"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
              {mode !== "forgot" && (
                <label className="form-label">
                  Contraseña
                  <input
                    className="form-field"
                    name="password"
                    type="password"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    required
                    minLength={8}
                  />
                </label>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button variant="gold" type="submit" disabled={busy}>
                {busy
                  ? "Un momento…"
                  : mode === "signup"
                    ? "Crear cuenta"
                    : mode === "forgot"
                      ? "Enviar enlace"
                      : "Entrar"}
              </Button>
            </form>
            <Button
              variant="link"
              className="mt-4"
              onClick={() => {
                setMode(mode === "forgot" ? "login" : "forgot");
                setError("");
              }}
            >
              {mode === "forgot" ? "Volver a iniciar sesión" : "Olvidé mi contraseña"}
            </Button>
          </>
        )}
        <Button variant="ghost" className="mt-5" asChild>
          <Link to="/">Volver a agendar</Link>
        </Button>
      </section>
    </Page>
  );
}
