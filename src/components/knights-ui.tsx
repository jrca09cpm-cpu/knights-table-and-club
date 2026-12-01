import { motion, useReducedMotion } from "framer-motion";
import {
  Star,
  Scissors,
  Crown,
  Shield,
  CalendarDays,
  Users,
  ShoppingBag,
  UserRound,
  Bell,
  MessageCircle,
  LayoutDashboard,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { money } from "@/lib/api";
import { useDashboard } from "@/hooks/use-dashboard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
export function Page({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <motion.main
      className="page"
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      {children}
    </motion.main>
  );
}
export function Badge({ children, solid = false }: { children: ReactNode; solid?: boolean }) {
  return <span className={`badge-gold ${solid ? "badge-solid" : ""}`}>{children}</span>;
}
export function SectionHeading({
  label,
  title,
  count,
}: {
  label?: string;
  title: string;
  count?: string;
}) {
  return (
    <div className="section-heading">
      <div className="min-w-0">
        {label && <div className="eyebrow">{label}</div>}
        <h2>{title}</h2>
      </div>
      {count && <span className="count-badge shrink-0">{count}</span>}
    </div>
  );
}
export function Stars({ rating = 5 }: { rating?: number }) {
  return (
    <span className="stars" aria-label={`${rating} de 5 estrellas`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} />
      ))}
      <span className="ml-1 text-muted-foreground">{rating.toFixed(1)}</span>
    </span>
  );
}
export function StampRow({
  count,
  goal = 8,
  mini = false,
}: {
  count: number;
  goal?: number;
  mini?: boolean;
}) {
  const reduced = useReducedMotion();
  return (
    <div className={mini ? "flex gap-1.5 vip-mini" : "stamps"}>
      {Array.from({ length: goal }, (_, i) => (
        <motion.div
          key={i}
          initial={reduced ? false : { scale: 0.8 }}
          animate={{ scale: 1 }}
          transition={{ delay: i * 0.04, type: "spring" }}
          className={
            mini
              ? `grid size-7 place-items-center rounded-lg ${i < count ? "bg-accent text-primary" : "bg-secondary text-muted-foreground"}`
              : `stamp ${i < count ? "stamp-earned" : ""} ${i === goal - 1 ? "stamp-gift" : ""}`
          }
        >
          {i === goal - 1 ? (
            <Crown className={mini ? "size-3" : "size-5"} />
          ) : (
            <Scissors className={mini ? "size-3" : "size-5"} />
          )}
        </motion.div>
      ))}
    </div>
  );
}
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string | undefined;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-auto rounded-3xl">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description ?? ""}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}
const nav = [
  { to: "/" as const, label: "Agendar", icon: CalendarDays },
  { to: "/knights" as const, label: "Knights", icon: Users },
  { to: "/productos" as const, label: "Productos", icon: ShoppingBag },
  { to: "/mi-cuenta" as const, label: "Mi cuenta", icon: UserRound },
];
export function SiteHeader() {
  const { data } = useDashboard();
  const [notifications, setNotifications] = useState(false);
  const [contact, setContact] = useState(false);
  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="flex min-w-0 items-center gap-3" aria-label="The Knights, inicio">
            <div className="logo-mark shrink-0">
              <Shield size={22} />
            </div>
            <div className="min-w-0">
              <div className="brand-name truncate">THE KNIGHTS</div>
              <div className="brand-sub">BARBERÍA</div>
            </div>
          </Link>
          <nav className="desktop-nav flex items-center gap-1">
            {nav.map((n) => (
              <Link key={n.to} to={n.to} activeOptions={{ exact: true }} className="nav-link">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2 relative">
            <Button
              variant="circle"
              size="icon"
              className="relative"
              aria-label="Notificaciones"
              title="Notificaciones"
              onClick={() => setNotifications(!notifications)}
            >
              <Bell />
              <span className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" />
            </Button>
            {data.isAdmin && (
              <Button variant="goldOutline" size="sm" asChild className="hidden lg:inline-flex">
                <Link to="/admin">
                  <LayoutDashboard />
                  Panel
                </Link>
              </Button>
            )}
            <Button variant="avatar" size="icon" asChild>
              <Link
                to={data.profile.signedIn ? "/mi-cuenta" : "/auth"}
                aria-label={data.profile.signedIn ? "Mi cuenta" : "Iniciar sesión"}
              >
                {data.profile.signedIn ? data.profile.name.charAt(0) : <UserRound />}
              </Link>
            </Button>
            {notifications && (
              <div className="absolute right-0 top-12 w-72 rounded-2xl border border-border bg-popover p-5 shadow-lg">
                <h3 className="text-sm font-bold mb-3">Notificaciones</h3>
                {data.notifications.map((n, i) => (
                  <p className="text-xs text-muted-foreground py-3 border-t border-border" key={i}>
                    {n}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>
      <nav className="mobile-nav">
        {nav.map((n) => (
          <Link key={n.to} to={n.to} activeOptions={{ exact: true }} className="mobile-link">
            <n.icon />
            <span>{n.label}</span>
          </Link>
        ))}
      </nav>
      {data.settings.whatsapp ? (
        <a
          className="whatsapp"
          href={`https://wa.me/${data.settings.whatsapp.replace(/\D/g, "")}`}
          target="_blank"
          rel="noreferrer"
          aria-label="WhatsApp"
        >
          <MessageCircle size={26} />
        </a>
      ) : (
        <Button
          variant="gold"
          className="whatsapp"
          aria-label="Contactar al estudio"
          title="Contactar al estudio"
          onClick={() => setContact(true)}
        >
          <MessageCircle />
        </Button>
      )}
      <Modal
        open={contact}
        onOpenChange={setContact}
        title="Visita el estudio"
        description={data.settings.address}
      >
        <p className="text-sm text-muted-foreground">
          Te esperamos de {data.settings.open}:00 a {data.settings.close}:00.
        </p>
        <p className="text-xs text-muted-foreground">
          El número de WhatsApp aún no está configurado.
        </p>
        <Button variant="gold" asChild>
          <Link to="/" onClick={() => setContact(false)}>
            Agendar una cita
          </Link>
        </Button>
      </Modal>
    </>
  );
}
export function SiteFooter() {
  return (
    <footer>
      <span>© 2026 THE KNIGHTS · BARBERÍA</span>
      <span>Hecho para tu próximo estilo.</span>
    </footer>
  );
}
export function Price({ value }: { value: number }) {
  return <strong className="text-primary font-extrabold text-2xl">{money(value)}</strong>;
}
