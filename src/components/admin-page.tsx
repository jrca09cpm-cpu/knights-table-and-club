import { useDashboard } from "@/hooks/use-dashboard";
import { useStudioActions } from "@/lib/api";
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  TrendingUp,
  Users,
  Scissors,
  ShoppingBag,
  Image,
  Clock,
  Crown,
  Settings,
  Plus,
  Pencil,
  Trash2,
  Check,
  ArrowLeft,
  LayoutDashboard,
} from "lucide-react";
import { toast } from "sonner";
import {
  money,
} from "@/lib/api";
import type { Service, Barber, Product } from "@/data/catalog";
import { Page, Badge, SectionHeading, Modal } from "./knights-ui";
import { Button } from "./ui/button";
import { WeeklySchedule } from "./weekly-schedule";
export type AdminSearch = {
  tab?: string | undefined;
  period?: string | undefined;
  start?: string | undefined;
  end?: string | undefined;
};
const sections = [
  { id: "resumen", label: "Resumen", icon: LayoutDashboard },
  { id: "agenda", label: "Agenda del día", icon: CalendarDays },
  { id: "reportes", label: "Historial y reportes", icon: TrendingUp },
  { id: "services", label: "Servicios", icon: Scissors },
  { id: "barbers", label: "Knights", icon: Users },
  { id: "horarios", label: "Horarios", icon: Clock },
  { id: "products", label: "Productos", icon: ShoppingBag },
  { id: "feed", label: "Feed", icon: Image },
  { id: "vip", label: "Club VIP y promociones", icon: Crown },
  { id: "clientes", label: "Clientes", icon: Users },
  { id: "ajustes", label: "Ajustes", icon: Settings },
];
function Field({
  label,
  name,
  value = "",
  type = "text",
  required = false,
}: {
  label: string;
  name: string;
  value?: string | number;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="form-label">
      {label}
      <input
        className="form-field"
        name={name}
        defaultValue={value}
        type={type}
        required={required}
        min={type === "number" ? 0 : undefined}
      />
    </label>
  );
}
export function AdminPage({
  search,
  onSearch,
}: {
  search: AdminSearch;
  onSearch: (s: AdminSearch) => void;
}) {
  const { data } = useDashboard();
  const { saveItem, deleteItem, setAppointmentStatus, updateSettings, addBlock, removeBlock, addPost } = useStudioActions(data);
  const qc = useQueryClient();
  const tab = search.tab ?? "resumen";
  const [edit, setEdit] = useState<Service | Barber | Product | null>(null);
  const [create, setCreate] = useState(false);
  const [deleting, setDeleting] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(
    new Date(),
  );
  const todayAppointments = data.appointments.filter((a) => a.date === today);
  const complete = data.appointments.filter((a) => a.status === "completada");
  const income = complete.reduce(
    (n, a) => n + (data.services.find((s) => s.id === a.serviceId)?.price ?? 0),
    0,
  );
  const kind = tab === "services" ? "services" : tab === "barbers" ? "barbers" : "products";
  const catalog = data[kind];
  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["dashboard"] });
  }
  async function handle(action: () => Promise<unknown>, message = "Cambios guardados") {
    try {
      await action();
      await refresh();
      toast.success(message);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    }
  }
  function editor(item: Service | Barber | Product | null) {
    setEdit(item);
    setCreate(!item);
    setPhoto(item && "photo" in item ? item.photo : "");
  }
  function filterDate(date: string) {
    if (search.start && date < search.start) return false;
    if (search.end && date > search.end) return false;
    const period = search.period ?? "semana";
    const past = new Date();
    past.setDate(past.getDate() - (period === "hoy" ? 0 : period === "mes" ? 30 : 7));
    return date >= past.toISOString().slice(0, 10) && date <= today;
  }
  const filtered = complete.filter((a) => filterDate(a.date));
  const filteredIncome = filtered.reduce(
    (n, a) => n + (data.services.find((s) => s.id === a.serviceId)?.price ?? 0),
    0,
  );
  function AppointmentRows({ onlyToday = false }: { onlyToday?: boolean }) {
    const rows = onlyToday ? todayAppointments : data.appointments;
    return rows.length ? (
      <div className="grid gap-3">
        {rows.map((a) => (
          <div className="bento p-5" key={a.id}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div>
                <h3 className="font-bold text-sm">
                  {data.services.find((s) => s.id === a.serviceId)?.name} · {data.clients.find((c) => c.id === a.userId)?.name ?? "Cliente"}
                </h3>
                <p className="text-xs text-muted-foreground mt-2">
                  {a.date} · {a.time} · {data.barbers.find((b) => b.id === a.barberId)?.name}
                </p>
              </div>
              <Badge>{a.status.toUpperCase()}</Badge>
            </div>
            {a.status === "confirmada" && (
              <div className="flex gap-2 mt-4">
                <Button
                  variant="gold"
                  size="sm"
                  onClick={() =>
                    handle(
                      () => setAppointmentStatus(a.id, "completada", true),
                      "Corte terminado. Sello agregado al Club VIP.",
                    )
                  }
                >
                  <Check />
                  Terminar corte
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    handle(
                      () => setAppointmentStatus(a.id, "no asistió", true),
                      "Cita marcada como no asistió",
                    )
                  }
                >
                  No asistió
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
    ) : (
      <div className="empty-state">No hay citas {onlyToday ? "para hoy" : "registradas"}.</div>
    );
  }
  return (
    <Page>
      <div className="flex items-center gap-2 mb-6">
        <Button variant="circle" size="icon" asChild>
          <Link to="/" aria-label="Volver a Agendar">
            <ArrowLeft />
          </Link>
        </Button>
        <div>
          <Badge>PANEL DEL ESTUDIO</Badge>
          <h1 className="text-3xl font-extrabold mt-2">El estudio, en tus manos.</h1>
        </div>
      </div>
      <div className="admin-layout">
        <nav className="admin-menu">
          {sections.map((s) => (
            <Button
              key={s.id}
              variant={tab === s.id ? "gold" : "ghost"}
              className="justify-start text-xs"
              asChild
            >
              <Link to="/admin" search={{ ...search, tab: s.id }}>
                <s.icon />
                {s.label}
              </Link>
            </Button>
          ))}
        </nav>
        <section className="min-w-0">
          <h2 className="text-2xl font-extrabold mb-6">
            {sections.find((s) => s.id === tab)?.label ?? "Resumen"}
          </h2>
          {tab === "resumen" ? (
            <>
              <div className="grid sm:grid-cols-3 gap-3 mb-6">
                {[
                  { title: "CITAS DE HOY", value: todayAppointments.length, icon: CalendarDays },
                  {
                    title: "INGRESOS DE LA SEMANA",
                    value: money(
                      complete
                        .filter((a) => {
                          const d = new Date();
                          d.setDate(d.getDate() - 7);
                          return a.date >= d.toISOString().slice(0, 10);
                        })
                        .reduce(
                          (n, a) =>
                            n + (data.services.find((s) => s.id === a.serviceId)?.price ?? 0),
                          0,
                        ),
                    ),
                    icon: TrendingUp,
                  },
                  { title: "CLIENTES NUEVOS", value: data.clients.length, icon: Users },
                ].map((s) => (
                  <div className="bento stat" key={s.title}>
                    <s.icon />
                    <strong>{s.value}</strong>
                    <small>{s.title}</small>
                  </div>
                ))}
              </div>
              <SectionHeading title="Agenda del día" />
              <AppointmentRows onlyToday />
              <SectionHeading title="Actividad del estudio" />
              <div className="bento p-5 text-sm text-muted-foreground">
                {data.services.length} servicios · {data.barbers.length} Knights ·{" "}
                {data.products.length} productos · {data.reservations.length} apartados
              </div>
            </>
          ) : tab === "agenda" ? (
            <AppointmentRows />
          ) : tab === "reportes" ? (
            <>
              <div className="flex gap-2 mb-4">
                {["hoy", "semana", "mes"].map((p) => (
                  <Button
                    variant={(search.period ?? "semana") === p ? "gold" : "outline"}
                    key={p}
                    asChild
                  >
                    <Link to="/admin" search={{ ...search, period: p }}>
                      {p === "hoy" ? "Hoy" : p === "semana" ? "Semana" : "Mes"}
                    </Link>
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 mb-5">
                <label className="form-label">
                  Desde
                  <input
                    type="date"
                    className="form-field"
                    value={search.start ?? ""}
                    onChange={(e) => onSearch({ ...search, start: e.target.value })}
                  />
                </label>
                <label className="form-label">
                  Hasta
                  <input
                    type="date"
                    className="form-field"
                    value={search.end ?? ""}
                    onChange={(e) => onSearch({ ...search, end: e.target.value })}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="bento stat">
                  <Scissors />
                  <strong>{filtered.length}</strong>
                  <small>CORTES TOTALES</small>
                </div>
                <div className="bento stat">
                  <TrendingUp />
                  <strong>{money(filteredIncome)}</strong>
                  <small>INGRESOS</small>
                </div>
              </div>
              <SectionHeading title="Por Knight" />
              <div className="bento p-5">
                {data.barbers.map((b) => (
                  <div
                    key={b.id}
                    className="flex justify-between py-3 border-b border-border text-xs"
                  >
                    <span>{b.name}</span>
                    <span className="text-primary">
                      {filtered.filter((a) => a.barberId === b.id).length} cortes ·{" "}
                      {money(
                        filtered
                          .filter((a) => a.barberId === b.id)
                          .reduce(
                            (n, a) =>
                              n + (data.services.find((s) => s.id === a.serviceId)?.price ?? 0),
                            0,
                          ),
                      )}
                    </span>
                  </div>
                ))}
              </div>
              <SectionHeading title="Por servicio" />
              <div className="bento p-5">
                {data.services.map((s) => (
                  <div
                    key={s.id}
                    className="flex justify-between py-3 border-b border-border text-xs"
                  >
                    <span>{s.name}</span>
                    <span className="text-primary">
                      {filtered.filter((a) => a.serviceId === s.id).length} cortes ·{" "}
                      {money(filtered.filter((a) => a.serviceId === s.id).length * s.price)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : ["services", "barbers", "products"].includes(tab) ? (
            <>
              <Button variant="gold" className="mb-5" onClick={() => editor(null)}>
                <Plus />
                Agregar{" "}
                {tab === "services" ? "servicio" : tab === "barbers" ? "Knight" : "producto"}
              </Button>
              <div className="grid gap-3">
                {catalog.map((item) => (
                  <div
                    className="bento p-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"
                    key={item.id}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {"photo" in item && (
                        <img
                          className="size-12 rounded-xl object-cover shrink-0"
                          src={item.photo}
                          alt={item.name}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-sm">{item.name}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {"price" in item ? money(item.price) : item.nickname}{" "}
                          {"duration" in item ? `· ${item.duration} min` : ""}
                          {"stock" in item ? ` · ${item.stock} en stock` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="circle"
                        size="icon"
                        aria-label={`Editar ${item.name}`}
                        onClick={() => editor(item)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="circle"
                        size="icon"
                        aria-label={`Borrar ${item.name}`}
                        onClick={() => setDeleting(item.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : tab === "horarios" ? (
            <>
              <form
                className="bento p-5 grid gap-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const f = new FormData(form);
                  await handle(
                    () =>
                      addBlock(
                        String(f.get("barber")),
                        String(f.get("date")),
                        String(f.get("time")),
                      ),
                    "Horario bloqueado",
                  );
                  form.reset();
                }}
              >
                <h3 className="font-bold">Bloquear un día u horario</h3>
                <label className="form-label">
                  Knight
                  <select className="form-field" name="barber">
                    {data.barbers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Field label="Fecha" name="date" type="date" required />
                <Field label="Hora (vacío para bloquear todo el día)" name="time" type="time" />
                <Button variant="gold" type="submit">
                  <Plus />
                  Bloquear horario
                </Button>
              </form>
              <SectionHeading title="Bloqueos activos" />
              {data.blocks.length ? (
                data.blocks.map((b, i) => (
                  <div className="bento p-4 flex justify-between items-center mb-3" key={i}>
                    <span className="text-xs">
                      {data.barbers.find((v) => v.id === b.barberId)?.name} · {b.date} ·{" "}
                      {b.time || "Todo el día"}
                    </span>
                    <Button
                      variant="circle"
                      size="icon"
                      aria-label="Eliminar bloqueo"
                      onClick={() => handle(() => removeBlock(b.id))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))
              ) : (
                <div className="empty-state">No hay horarios bloqueados.</div>
              )}
              <SectionHeading title="Horario general" />
              <p className="text-xs text-muted-foreground">
                Lunes a domingo · {data.settings.open}:00 a {data.settings.close}:00
              </p>
              <WeeklySchedule />
            </>
          ) : tab === "feed" ? (
            <>
              <form
                className="bento p-5 grid gap-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const f = new FormData(form);
                  const file = f.get("file");
                  if (!(file instanceof File) || !file.size) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === "string") {
                      void handle(
                        () =>
                          addPost(
                            String(f.get("title")),
                            String(reader.result),
                            file.type.startsWith("video/") ? "video" : "image",
                          ),
                        "Publicación agregada",
                      );
                      form.reset();
                    }
                  };
                  reader.readAsDataURL(file);
                }}
              >
                <Field label="Título" name="title" required />
                <label className="form-label">
                  Foto o video
                  <input
                    className="form-field"
                    type="file"
                    name="file"
                    accept="image/*,video/*"
                    required
                  />
                </label>
                <Button variant="gold" type="submit">
                  <Plus />
                  Publicar
                </Button>
              </form>
              <div className="grid grid-cols-2 gap-3 mt-5">
                {data.posts.map((p) => (
                  <div className="bento" key={p.id}>
                    {p.mediaType === "video" ? (
                      <video src={p.image} className="h-40 w-full object-cover" controls />
                    ) : (
                      <img src={p.image} alt={p.title} className="h-40 w-full object-cover" />
                    )}
                    <p className="p-3 text-xs font-bold">{p.title}</p>
                  </div>
                ))}
              </div>
            </>
          ) : tab === "vip" || tab === "ajustes" ? (
            <form
              className="bento p-5 grid gap-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const settings =
                  tab === "vip"
                    ? {
                        vipGoal: Math.max(1, Number(f.get("vipGoal"))),
                        birthdayDiscount: Number(f.get("birthdayDiscount")),
                        birthdayText: String(f.get("birthdayText")),
                        referralBenefit: String(f.get("referralBenefit")),
                      }
                    : {
                        name: String(f.get("name")),
                        address: String(f.get("address")),
                        open: Number(f.get("open")),
                        close: Number(f.get("close")),
                        whatsapp: String(f.get("whatsapp")),
                      };
                await handle(() => updateSettings(settings));
              }}
            >
              {tab === "vip" ? (
                <>
                  <Field
                    label="Cortes para el gratis"
                    name="vipGoal"
                    type="number"
                    value={data.settings.vipGoal}
                    required
                  />
                  <Field
                    label="Descuento de cumpleaños (%)"
                    name="birthdayDiscount"
                    type="number"
                    value={data.settings.birthdayDiscount}
                  />
                  <Field
                    label="Mensaje de cumpleaños"
                    name="birthdayText"
                    value={data.settings.birthdayText}
                  />
                  <Field
                    label="Beneficio por referido"
                    name="referralBenefit"
                    value={data.settings.referralBenefit}
                  />
                </>
              ) : (
                <>
                  <Field
                    label="Nombre del estudio"
                    name="name"
                    value={data.settings.name}
                    required
                  />
                  <Field label="Dirección" name="address" value={data.settings.address} required />
                  <div className="grid grid-cols-2 gap-3">
                    <Field
                      label="Hora de apertura"
                      name="open"
                      type="number"
                      value={data.settings.open}
                      required
                    />
                    <Field
                      label="Hora de cierre"
                      name="close"
                      type="number"
                      value={data.settings.close}
                      required
                    />
                  </div>
                  <Field
                    label="WhatsApp (con código de país)"
                    name="whatsapp"
                    value={data.settings.whatsapp}
                    type="tel"
                  />
                </>
              )}
              <Button variant="gold" type="submit">
                Guardar ajustes
              </Button>
            </form>
          ) : tab === "clientes" ? (
            <div className="bento p-5">
              <div className="grid gap-4">
                <h3 className="font-bold">{data.clients.find((c) => c.id === a.userId)?.name ?? "Cliente"}</h3>
                <p className="text-xs text-muted-foreground">{data.profile.email}</p>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <p>Teléfono: {data.profile.phone || "Sin registrar"}</p>
                  <p>Cumpleaños: {data.profile.birthday || "Sin registrar"}</p>
                  <p>Cortes: {complete.length}</p>
                  <p>Última visita: {complete.at(-1)?.date ?? "Sin visitas"}</p>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </div>
      <Modal
        open={create || !!edit}
        onOpenChange={() => {
          setCreate(false);
          setEdit(null);
        }}
        title={`${edit ? "Editar" : "Agregar"} ${tab === "services" ? "servicio" : tab === "barbers" ? "Knight" : "producto"}`}
        description="Actualiza el catálogo del estudio."
      >
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const str = (k: string) => String(f.get(k) ?? "");
            const num = (k: string) => Number(f.get(k));
            const base = { id: edit?.id ?? crypto.randomUUID(), name: str("name") };
            const item =
              kind === "services"
                ? {
                    ...base,
                    price: num("price"),
                    duration: num("duration"),
                    description: str("description"),
                    featured: f.get("featured") === "on",
                    badge: f.get("featured") === "on" ? "MÁS POPULAR" : "",
                  }
                : kind === "barbers"
                  ? {
                      ...base,
                      nickname: str("nickname"),
                      specialty: str("specialty"),
                      bio: str("bio"),
                      photo: photo || str("photo"),
                      instagram: str("instagram"),
                      tiktok: str("tiktok"),
                      rating: edit && "rating" in edit ? edit.rating : 5,
                      reviews: edit && "reviews" in edit ? edit.reviews : 0,
                    }
                  : {
                      ...base,
                      description: str("description"),
                      category: str("category"),
                      price: num("price"),
                      stock: num("stock"),
                      photo: photo || str("photo"),
                    };
            setBusy(true);
            await handle(() => saveItem(kind, item));
            setBusy(false);
            setEdit(null);
            setCreate(false);
          }}
        >
          <Field label="Nombre" name="name" value={edit?.name ?? ""} required />
          {kind !== "barbers" ? (
            <>
              <Field
                label="Precio (MXN)"
                name="price"
                type="number"
                value={edit && "price" in edit ? edit.price : 0}
                required
              />
              <Field
                label="Descripción"
                name="description"
                value={edit && "description" in edit ? edit.description : ""}
              />
            </>
          ) : (
            <>
              <Field
                label="Apodo"
                name="nickname"
                value={edit && "nickname" in edit ? edit.nickname : ""}
                required
              />
              <Field
                label="Especialidad"
                name="specialty"
                value={edit && "specialty" in edit ? edit.specialty : ""}
              />
              <Field label="Biografía" name="bio" value={edit && "bio" in edit ? edit.bio : ""} />
              <Field
                label="Instagram"
                name="instagram"
                value={edit && "instagram" in edit ? edit.instagram : ""}
                type="url"
              />
              <Field
                label="TikTok"
                name="tiktok"
                value={edit && "tiktok" in edit ? edit.tiktok : ""}
                type="url"
              />
            </>
          )}
          {kind === "services" ? (
            <>
              <Field
                label="Duración (minutos)"
                name="duration"
                type="number"
                value={edit && "duration" in edit ? edit.duration : 30}
                required
              />
              <label className="flex gap-2 items-center text-xs">
                <input
                  name="featured"
                  type="checkbox"
                  defaultChecked={edit && "featured" in edit ? edit.featured : false}
                />
                Servicio destacado
              </label>
            </>
          ) : (
            <>
              {kind === "products" && (
                <>
                  <Field
                    label="Stock"
                    name="stock"
                    type="number"
                    value={edit && "stock" in edit ? edit.stock : 1}
                  />
                  <Field
                    label="Categoría"
                    name="category"
                    value={edit && "category" in edit ? edit.category : "STYLING"}
                  />
                </>
              )}
              <label className="form-label">
                Fotografía
                <input
                  className="form-field"
                  type="file"
                  accept="image/*"
                  required={!photo}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") setPhoto(reader.result);
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              {photo && (
                <img src={photo} alt="Vista previa" className="size-24 rounded-xl object-cover" />
              )}
            </>
          )}
          <Button variant="gold" type="submit" disabled={busy}>
            {busy ? "Guardando…" : "Guardar"}
          </Button>
        </form>
      </Modal>
      <Modal
        open={!!deleting}
        onOpenChange={() => setDeleting("")}
        title="¿Eliminar del catálogo?"
        description="Este elemento dejará de mostrarse en el estudio."
      >
        <Button
          variant="gold"
          onClick={async () => {
            await handle(() => deleteItem(kind, deleting), "Elemento eliminado");
            setDeleting("");
          }}
        >
          Sí, eliminar
        </Button>
      </Modal>
    </Page>
  );
}
