import { useDashboard } from "@/hooks/use-dashboard";
import { useStudioActions } from "@/lib/api";
import { useState, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Star,
  Sparkles,
  Clock,
  MapPin,
  Shield,
  ArrowUpRight,
  ArrowLeft,
  Users,
  Check,
  CalendarDays,
  Scissors,
  Crown,
} from "lucide-react";
import { images } from "@/data/catalog";
import { studioStatus, money, availableTimes } from "@/lib/api";
import { Badge, SectionHeading, StampRow, Stars, Page } from "./knights-ui";
import { Button } from "./ui/button";
import { toast } from "sonner";
export type BookingSearch = {
  service?: string | undefined;
  barber?: string | undefined;
  step?: number | undefined;
  reschedule?: string | undefined;
};
export function Booking({
  search,
  onSearch,
}: {
  search: BookingSearch;
  onSearch: (s: BookingSearch) => void;
}) {
  const { data } = useDashboard();
  const { bookAppointment, rescheduleAppointment } = useStudioActions(data);
  const qc = useQueryClient();
  const reduced = useReducedMotion();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  const service = data.services.find((s) => s.id === search.service);
  const barber = data.barbers.find((b) => b.id === search.barber);
  const step = service ? (search.barber ? (search.step === 1 ? 1 : 3) : 2) : 1;
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [confirmedName, setConfirmedName] = useState("");
  const status = studioStatus(now, data.settings.open, data.settings.close);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const value = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Mexico_City",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
    return {
      value,
      day: new Intl.DateTimeFormat("es-MX", {
        weekday: "short",
        timeZone: "America/Mexico_City",
      }).format(d),
      number: new Intl.DateTimeFormat("es-MX", {
        day: "numeric",
        timeZone: "America/Mexico_City",
      }).format(d),
      month: new Intl.DateTimeFormat("es-MX", {
        month: "short",
        timeZone: "America/Mexico_City",
      }).format(d),
    };
  });
  const selectedDate = date || days[0]?.value || "";
  const times = service
    ? availableTimes(service, search.barber ?? "any", selectedDate, data, now)
    : [];
  async function confirm() {
    if (!service || !time) return;
    setPending(true);
    try {
      const appointment = search.reschedule
        ? await rescheduleAppointment(search.reschedule, selectedDate, time)
        : await bookAppointment(service.id, search.barber ?? "any", selectedDate, time);
      setConfirmedName(
        data.barbers.find((b) => b.id === appointment.barberId)?.name ?? "Tu Knight",
      );
      await qc.invalidateQueries({ queryKey: ["dashboard"] });
      setSuccess(true);
      toast.success("Tu cita está confirmada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo confirmar la cita");
    } finally {
      setPending(false);
    }
  }
  function change(s: BookingSearch) {
    setTime("");
    setSuccess(false);
    onSearch(s);
  }
  return (
    <Page>
      <div className="intro-grid">
        <div className="bento hero-photo">
          <img src={images.studio} alt="Un Knight trabajando en el estudio de barbería" />
          <div className="image-shade" />
          <div className="hero-copy">
            <div className="flex justify-between w-full">
              <Badge solid>RESERVA EN 3 PASOS</Badge>
              <Shield className="text-primary size-7" />
            </div>
            <div>
              <h1>
                Sube a la silla.
                <br />
                <span className="text-primary">Sal como un Knight.</span>
              </h1>
              <p>Cortes de autor con actitud urbana</p>
            </div>
          </div>
        </div>
        <div className="stat-grid min-w-0">
          <div className="bento stat">
            <Star />
            <strong>4.9</strong>
            <small>CALIFICACIÓN</small>
          </div>
          <div className="bento stat">
            <Sparkles />
            <strong>{data.barbers.length}</strong>
            <small>KNIGHTS</small>
          </div>
          <div className="bento stat min-w-0">
            <Clock />
            <strong className="!text-lg sm:!text-xl !leading-tight break-words max-w-full">
              {status.label}
            </strong>
            <small className="break-words max-w-full">{status.detail.toUpperCase()}</small>
          </div>
          <div className="bento stat">
            <MapPin />
            <p className="text-sm font-bold leading-snug">{data.settings.address}</p>
            <small>ESTUDIO</small>
          </div>
        </div>
      </div>
      <div className="bento vip-strip">
        <div>
          <Badge>CLUB VIP</Badge>
          <p className="text-xs font-bold mt-2">
            {data.profile.signedIn
              ? `Llevas ${data.profile.stamps % data.settings.vipGoal} de ${data.settings.vipGoal} · Te faltan ${data.settings.vipGoal - (data.profile.stamps % data.settings.vipGoal)} para el gratis`
              : "Únete al Club VIP"}
          </p>
        </div>
        <div className="flex items-center gap-5">
          <StampRow
            count={data.profile.stamps % data.settings.vipGoal}
            goal={data.settings.vipGoal}
            mini
          />
          <Button variant="goldOutline" size="sm" asChild>
            <Link to="/mi-cuenta">
              <Crown />
              <span className="hidden sm:inline">Mi Club VIP</span>
            </Link>
          </Button>
        </div>
      </div>
      <div className="bento progress-wrap">
        <div className="progress-labels">
          {["1. SERVICIO", "2. TU KNIGHT", "3. DÍA Y HORA"].map((s, i) => (
            <span key={s} className={step >= i + 1 ? "text-primary" : ""}>
              {s}
            </span>
          ))}
        </div>
        <div className="progress-lines">
          {[1, 2, 3].map((i) => (
            <div className="progress-track" key={i}>
              <motion.div
                className="progress-fill"
                initial={{ width: 0 }}
                animate={{ width: step >= i ? "100%" : "0%" }}
                transition={{ duration: reduced ? 0 : 0.4 }}
              />
            </div>
          ))}
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.section
          key={success ? "success" : step}
          initial={reduced ? false : { opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.22 }}
        >
          {success ? (
            <div className="bento py-12 px-6 text-center relative overflow-hidden">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring" }}
                className="mx-auto mb-5 size-20 rounded-full bg-accent grid place-items-center text-primary"
              >
                <Check size={38} />
              </motion.div>
              <Badge>YA ERES PARTE DEL RITUAL</Badge>
              <h2 className="text-3xl font-extrabold mt-4">Tu silla te espera.</h2>
              <p className="text-muted-foreground text-sm mt-3">
                {service?.name} con {confirmedName}
              </p>
              <p className="text-primary font-bold mt-3">
                {selectedDate} · {time} h
              </p>
              <div className="flex justify-center gap-3 mt-7">
                <Button variant="gold" asChild>
                  <Link to="/mi-cuenta">
                    <CalendarDays />
                    Ver mi cita
                  </Link>
                </Button>
                <Button variant="outline" onClick={() => change({})}>
                  Agendar otra
                </Button>
              </div>
              {!reduced &&
                Array.from({ length: 14 }, (_, i) => (
                  <motion.span
                    key={i}
                    className="absolute top-0 left-1/2 size-2 bg-primary rounded-sm"
                    initial={{ x: 0, y: 0, opacity: 1 }}
                    animate={{ x: (i - 7) * 40, y: 200 + (i % 4) * 40, rotate: i * 65, opacity: 0 }}
                    transition={{ duration: 1.4, delay: i * 0.025 }}
                  />
                ))}
            </div>
          ) : step === 1 ? (
            <>
              <SectionHeading
                label="PASO 1"
                title="Elige tu servicio"
                count={`${data.services.length} SERVICIOS`}
              />
              <div className="services-grid">
                {data.services.map((s, i) => (
                  <Button
                    key={s.id}
                    variant="service"
                    className={`bento service-card ${s.featured ? "featured-service" : ""} ${!s.featured && i === data.services.length - 1 ? `last-service regular-count-${data.services.filter((s) => !s.featured).length % 6}` : ""}`}
                    onClick={() =>
                      change({
                        service: s.id,
                        ...(search.barber ? { barber: search.barber } : {}),
                        ...(search.reschedule ? { reschedule: search.reschedule } : {}),
                        step: search.barber ? 3 : 2,
                      })
                    }
                  >
                    {s.featured ? (
                      <>
                        <img src={images.tools} alt="Herramientas para el ritual Paquete VIP" />
                        <div className="image-shade" />
                        <div className="featured-copy">
                          <Badge solid>{s.badge}</Badge>
                          <div>
                            <h3>{s.name}</h3>
                            <p>{s.description}</p>
                            <div className="service-price">
                              <strong>{money(s.price)}</strong>
                              <small>{s.duration} MIN</small>
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex gap-2">
                          <Badge>
                            <Clock className="size-3" />
                            {s.duration} MIN
                          </Badge>
                          {s.badge && <Badge>{s.badge}</Badge>}
                        </div>
                        <h3>{s.name}</h3>
                        <p>{s.description}</p>
                        <div className="service-price">
                          <strong>{money(s.price)}</strong>
                          <small>{s.duration} MIN</small>
                        </div>
                      </>
                    )}
                    <ArrowUpRight className="service-arrow" />
                  </Button>
                ))}
              </div>
            </>
          ) : step === 2 ? (
            <>
              <div className="flex items-center gap-3">
                <Button
                  variant="circle"
                  size="icon"
                  aria-label="Volver a servicios"
                  onClick={() => change({})}
                >
                  <ArrowLeft />
                </Button>
                <SectionHeading
                  label="PASO 2"
                  title="Elige a tu Knight"
                  count={`${data.barbers.length} KNIGHTS`}
                />
              </div>
              <div className="barber-grid">
                {data.barbers.map((b) => (
                  <Button
                    key={b.id}
                    variant="ghost"
                    className="bento barber-card !block !h-auto !whitespace-normal text-left"
                    onClick={() => change({ ...search, barber: b.id, step: 3 })}
                  >
                    <img className="barber-photo" src={b.photo} alt={b.name} />
                    <h3>{b.name}</h3>
                    <p className="text-primary text-sm mt-1 mb-3">{b.nickname}</p>
                    <Stars rating={b.rating} />
                    <p className="text-muted-foreground text-xs mt-3">{b.specialty}</p>
                  </Button>
                ))}
              </div>
              <Button
                variant="goldOutline"
                className="w-full mt-4 h-14"
                onClick={() => change({ ...search, barber: "any", step: 3 })}
              >
                <Users />
                Cualquier barbero disponible
                <ArrowUpRight />
              </Button>
            </>
          ) : (
            <>
              <div className="flex gap-3 items-center">
                <Button
                  variant="circle"
                  size="icon"
                  aria-label="Volver a Knights"
                  onClick={() => change({ service: search.service, step: 2 })}
                >
                  <ArrowLeft />
                </Button>
                <SectionHeading label="PASO 3" title="Día y hora" />
              </div>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <div className="bento p-5 sm:p-6">
                  <p className="text-sm font-bold mb-4">Elige tu día</p>
                  <div className="grid grid-cols-7 gap-1.5">
                    {days.map((d) => (
                      <Button
                        key={d.value}
                        variant={selectedDate === d.value ? "gold" : "secondary"}
                        className="!h-auto !px-1 py-3 flex-col rounded-xl gap-1"
                        onClick={() => {
                          setDate(d.value);
                          setTime("");
                        }}
                      >
                        <span className="text-[9px] uppercase">{d.day.replace(".", "")}</span>
                        <strong className="text-xl">{d.number}</strong>
                        <span className="text-[9px]">{d.month}</span>
                      </Button>
                    ))}
                  </div>
                  <p className="text-sm font-bold mt-7 mb-4">Horarios disponibles</p>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {times.map((t) => (
                      <Button
                        key={t}
                        variant={time === t ? "gold" : "outline"}
                        onClick={() => setTime(t)}
                      >
                        {t}
                      </Button>
                    ))}
                  </div>
                  {!times.length && (
                    <p className="text-muted-foreground text-sm py-5">
                      No hay horarios disponibles este día. Prueba con otra fecha.
                    </p>
                  )}
                </div>
                <div className="bento p-6">
                  <Badge>TU PRÓXIMO CORTE</Badge>
                  <h3 className="text-2xl font-extrabold mt-5">{service?.name}</h3>
                  <p className="text-muted-foreground text-sm mt-2">
                    {barber?.name ?? "Cualquier Knight disponible"}
                  </p>
                  <div className="flex gap-2 text-sm mt-5 text-muted-foreground">
                    <Clock size={17} />
                    {service?.duration} minutos
                  </div>
                  <div className="flex gap-2 text-sm mt-3 text-muted-foreground">
                    <CalendarDays size={17} />
                    {selectedDate} {time && `· ${time} h`}
                  </div>
                  <div className="border-t border-border mt-6 pt-5 flex justify-between items-center">
                    <span className="text-sm">Total</span>
                    <strong className="text-primary text-3xl font-extrabold">
                      {money(service?.price ?? 0)}
                    </strong>
                  </div>
                  {!data.profile.signedIn ? (
                    <Button variant="gold" className="w-full mt-6" asChild>
                      <Link
                        to="/auth"
                        search={{
                          redirect: `/?service=${service?.id ?? ""}&barber=${search.barber ?? "any"}&step=3`,
                        }}
                      >
                        Inicia sesión para reservar
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      variant="gold"
                      className="w-full mt-6"
                      size="lg"
                      disabled={!time || pending}
                      onClick={confirm}
                    >
                      {pending ? "Confirmando…" : "Confirmar cita"}
                      <ArrowUpRight />
                    </Button>
                  )}
                  <p className="text-[10px] leading-relaxed text-muted-foreground text-center mt-4">
                    Puedes cancelar o reprogramar hasta 2 horas antes de tu cita.
                  </p>
                </div>
              </div>
            </>
          )}
        </motion.section>
      </AnimatePresence>
    </Page>
  );
}
