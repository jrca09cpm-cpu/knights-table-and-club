import { signOut } from "./auth-provider";
import { useDashboard } from "@/hooks/use-dashboard";
import { useStudioActions } from "@/lib/api";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  Pencil,
  Crown,
  Gift,
  CalendarDays,
  Clock,
  Copy,
  LogOut,
  Mail,
  MessageCircle,
  Bell,
  LayoutDashboard,
} from "lucide-react";
import { toast } from "sonner";
import { canChangeAppointment, money } from "@/lib/api";
import { Page, Badge, StampRow, SectionHeading, Modal } from "./knights-ui";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";
export function AccountPage() {
  const { data, pending } = useDashboard();
  const navigate = useNavigate();
  const { updateProfile, setAppointmentStatus } = useStudioActions(data);
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [cancel, setCancel] = useState("");
  const profile = data.profile;
  const stamps = profile.stamps % data.settings.vipGoal;
  const upcoming = data.appointments.filter(
    (a) => a.userId === profile.id && a.status === "confirmada",
  );
  const history = data.appointments.filter(
    (a) => a.userId === profile.id && a.status !== "confirmada",
  );
  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["dashboard"] });
  }
  if (pending || !profile.signedIn)
    return (
      <Page>
        <p className="text-muted-foreground py-10">Cargando tu cuenta…</p>
      </Page>
    );
  return (
    <Page>
      <div className="bento p-5 sm:p-7 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4">
        <div className="logo-mark !size-16 text-2xl font-extrabold">{profile.name.charAt(0)}</div>
        <div className="min-w-0">
          <Badge>MI CUENTA</Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-2">Hola, {profile.name} 👋</h1>
          <p className="text-xs text-muted-foreground mt-1 break-all">{profile.email}</p>
        </div>
        <Button
          variant="circle"
          size="icon"
          aria-label="Editar perfil"
          onClick={() => setEdit(true)}
        >
          <Pencil />
        </Button>
      </div>
      <div className="bento p-5 sm:p-6 mt-6 border-primary/30">
        <div className="flex justify-between">
          <Badge solid>
            <Crown size={12} />
            CLUB VIP
          </Badge>
          <Gift size={20} className="text-primary" />
        </div>
        <p className="text-sm font-bold mt-4">
          {stamps} de {data.settings.vipGoal} cortes
        </p>
        <div className="flex gap-2 items-baseline mt-2 mb-4">
          <strong className="text-primary text-4xl font-extrabold">{stamps}</strong>
          <span className="text-[10px] text-muted-foreground font-bold tracking-wider">
            / {data.settings.vipGoal} SELLOS
          </span>
        </div>
        <StampRow count={stamps} goal={data.settings.vipGoal} />
        <div className="progress-track my-4">
          <motion.div
            className="progress-fill"
            animate={{ width: `${(stamps / data.settings.vipGoal) * 100}%` }}
          />
        </div>
        <p className="text-xs font-bold">
          Te faltan <span className="text-primary">{data.settings.vipGoal - stamps}</span> cortes
          para tu corte gratis.
        </p>
        <p className="text-[10px] text-muted-foreground mt-2">
          Los sellos se suman al terminar tu cita.
        </p>
      </div>
      <SectionHeading
        title="Mis cupones"
        count={`${data.coupons.length} ${data.coupons.length === 1 ? "ACTIVO" : "ACTIVOS"}`}
      />
      {data.coupons.length ? (
        <div className="grid gap-3">
          {data.coupons.map((c) => (
            <div className="bento p-5 flex justify-between items-center" key={c.id}>
              <div>
                <Badge>{c.kind === "corte_gratis" ? "CORTE GRATIS" : `CUMPLEAÑOS ${c.discountPct}%`}</Badge>
                <p className="text-lg font-bold mt-3">
                  {c.kind === "corte_gratis" ? "KNIGHT-VIP" : "KNIGHT-BDAY"}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">Se aplica al pagar en caja.</p>
              </div>
              <Gift className="text-primary" />
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          Aún no tienes cupones activos. Junta sellos en el Club VIP o registra tu cumpleaños.
        </div>
      )}
      <SectionHeading title="Próximas citas" count={`${upcoming.length} CITAS`} />
      {!upcoming.length ? (
        <div className="empty-state">
          <CalendarDays className="mx-auto mb-3 text-primary" />
          <p>Aún no tienes una silla reservada.</p>
          <Button variant="gold" className="mt-4" asChild>
            <Link to="/">Reservar ahora</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-3">
          {upcoming.map((a) => {
            const s = data.services.find((s) => s.id === a.serviceId);
            const b = data.barbers.find((b) => b.id === a.barberId);
            const changeable = canChangeAppointment(a.date, a.time);
            return (
              <div className="bento p-5" key={a.id}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                  <div>
                    <h3 className="font-extrabold">{s?.name}</h3>
                    <p className="text-xs text-muted-foreground mt-1">{b?.name}</p>
                  </div>
                  <Badge>CONFIRMADA</Badge>
                </div>
                <div className="flex gap-4 text-xs text-muted-foreground mt-4">
                  <span className="flex gap-2 items-center">
                    <CalendarDays size={14} />
                    {a.date}
                  </span>
                  <span className="flex gap-2 items-center">
                    <Clock size={14} />
                    {a.time} h
                  </span>
                  <strong className="text-primary">{money(s?.price ?? 0)}</strong>
                </div>
                <div className="flex gap-2 mt-5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!changeable}
                    onClick={() => setCancel(a.id)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    variant="goldOutline"
                    size="sm"
                    disabled={!changeable}
                    asChild={changeable}
                  >
                    {changeable ? (
                      <Link
                        to="/"
                        search={{
                          service: a.serviceId,
                          barber: a.barberId,
                          step: 3,
                          reschedule: a.id,
                        }}
                      >
                        Reprogramar
                      </Link>
                    ) : (
                      <span>Reprogramar</span>
                    )}
                  </Button>
                </div>
                {!changeable && (
                  <p className="text-xs text-muted-foreground mt-2">
                    Los cambios cierran 2 horas antes de tu cita.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
      <SectionHeading title="Historial" count={`${history.length} CITAS`} />
      {!history.length ? (
        <div className="empty-state">Tu historia como Knight está por empezar.</div>
      ) : (
        history.map((a) => (
          <div
            className="bento p-5 mb-3 grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center"
            key={a.id}
          >
            <div>
              <h3 className="font-bold text-sm">
                {data.services.find((s) => s.id === a.serviceId)?.name}
              </h3>
              <p className="text-xs text-muted-foreground mt-2">
                {a.date} · {a.status}
              </p>
            </div>
            <Button variant="goldOutline" size="sm" asChild>
              <Link to="/" search={{ service: a.serviceId, barber: a.barberId, step: 3 }}>
                Repetir cita
              </Link>
            </Button>
          </div>
        ))
      )}
      <div className="grid sm:grid-cols-2 gap-5 mt-6">
        <div className="bento p-5">
          <h2 className="font-bold mb-5">Notificaciones</h2>
          {(
            [
              { key: "emailNotifications", label: "Correo electrónico", icon: Mail },
              { key: "whatsappNotifications", label: "WhatsApp", icon: MessageCircle },
              { key: "appNotifications", label: "En la app", icon: Bell },
            ] as const
          ).map((n) => (
            <div
              className="flex justify-between items-center py-3 border-t border-border"
              key={n.key}
            >
              <span className="flex gap-2 items-center text-xs">
                <n.icon size={15} />
                {n.label}
              </span>
              <Switch
                checked={profile[n.key]}
                aria-label={n.label}
                onCheckedChange={async (value) => {
                  await updateProfile({ [n.key]: value });
                  await refresh();
                }}
              />
            </div>
          ))}
        </div>
        <div className="bento p-5">
          <Badge>INVITA A TU ESCUADRÓN</Badge>
          <h2 className="font-bold mt-4">Tu código de referido</h2>
          <p className="text-xs text-muted-foreground mt-2">{data.settings.referralBenefit}</p>
          <div className="flex justify-between items-center mt-5 bg-secondary rounded-xl p-3">
            <strong className="text-primary text-sm">{profile.referral}</strong>
            <Button
              variant="circle"
              size="icon"
              aria-label="Copiar código"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(profile.referral);
                  toast.success("Código copiado");
                } catch {
                  toast.error("No se pudo copiar el código");
                }
              }}
            >
              <Copy />
            </Button>
          </div>
        </div>
      </div>
      <div className="flex justify-between mt-7">
        {data.isAdmin && (
          <Button variant="outline" asChild>
            <Link to="/admin">
              <LayoutDashboard />
              Panel del estudio
            </Link>
          </Button>
        )}
        <Button
          variant="ghost"
          className="text-muted-foreground"
          onClick={async () => {
            try {
              await signOut(qc);
              await navigate({ to: "/auth", search: { redirect: "/mi-cuenta" }, replace: true });
            } catch {
              toast.error("No se pudo cerrar sesión");
            }
          }}
        >
          <LogOut />
          Cerrar sesión
        </Button>
      </div>
      <Modal
        open={edit}
        onOpenChange={setEdit}
        title="Editar perfil"
        description="Los detalles que hacen tu experiencia más personal."
      >
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            await updateProfile({
              name: String(f.get("name")),
              phone: String(f.get("phone")),
              birthday: String(f.get("birthday")),
            });
            await refresh();
            setEdit(false);
            toast.success("Perfil actualizado");
          }}
        >
          <label className="form-label">
            Nombre
            <input className="form-field" name="name" defaultValue={profile.name} required />
          </label>
          <label className="form-label">
            Teléfono
            <input className="form-field" name="phone" type="tel" defaultValue={profile.phone} />
          </label>
          <label className="form-label">
            Cumpleaños
            <input
              className="form-field"
              name="birthday"
              type="date"
              defaultValue={profile.birthday}
            />
          </label>
          <Button variant="gold" type="submit">
            Guardar cambios
          </Button>
        </form>
      </Modal>
      <Modal
        open={!!cancel}
        onOpenChange={() => setCancel("")}
        title="¿Cancelar tu cita?"
        description="Puedes volver a reservar cuando estés listo."
      >
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => setCancel("")}>
            Conservar cita
          </Button>
          <Button
            variant="gold"
            onClick={async () => {
              try {
                await setAppointmentStatus(cancel, "cancelada");
                await refresh();
                setCancel("");
                toast.success("Cita cancelada");
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "No se pudo cancelar");
              }
            }}
          >
            Sí, cancelar
          </Button>
        </div>
      </Modal>
    </Page>
  );
}
