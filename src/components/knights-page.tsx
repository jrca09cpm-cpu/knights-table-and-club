import { useDashboard } from "@/hooks/use-dashboard";
import { useStudioActions } from "@/lib/api";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Instagram, Music2, CalendarDays, Heart, Star } from "lucide-react";

import { Page, Badge, Stars, SectionHeading, Modal } from "./knights-ui";
import { Button } from "./ui/button";
import { toast } from "sonner";
export function KnightsPage() {
  const { data } = useDashboard();
  const { likePost, submitReview } = useStudioActions(data);
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState<string[]>([]);
  const [postId, setPostId] = useState("");
  const [liked, setLiked] = useState<string[]>([]);
  const post = data.posts.find((p) => p.id === postId);
  const [rating, setRating] = useState(5);
  const [reviewOpen, setReviewOpen] = useState(false);
  const eligible = data.appointments.filter(
    (a) =>
      a.userId === data.profile.id &&
      a.status === "completada" &&
      !data.ratedAppointments.includes(a.id),
  );
  return (
    <Page>
      <Badge>EL ESCUADRÓN</Badge>
      <h1 className="page-title">
        Conoce a los <span className="text-primary">Knights</span>
      </h1>
      <p className="page-description">
        Cada barbero con su estilo y su apodo. Mira el trabajo reciente y califica a quien te
        atendió.
      </p>
      <div className="barber-grid">
        {data.barbers.map((b) => (
          <article className="bento barber-card" key={b.id}>
            <img className="barber-photo" src={b.photo} alt={b.name} />
            <div className="flex items-start justify-between gap-2 mt-3">
              <div className="min-w-0">
                <h3 className="!mt-0">{b.name}</h3>
                <p className="text-primary text-xs font-bold mt-1">{b.nickname}</p>
              </div>
            </div>
            <div className="flex gap-2 items-center mt-3">
              <Stars rating={b.rating} />
              <span className="text-[10px] text-muted-foreground">· {b.reviews} reseñas</span>
            </div>
            <div className="mt-3">
              <Badge>{b.specialty.toUpperCase()}</Badge>
            </div>
            <p
              className={`text-xs text-muted-foreground leading-relaxed mt-3 ${expanded.includes(b.id) ? "" : "line-clamp-2"}`}
            >
              {b.bio}
            </p>
            <Button
              variant="link"
              className="!p-0 !h-6 text-[10px]"
              onClick={() =>
                setExpanded(
                  expanded.includes(b.id)
                    ? expanded.filter((id) => id !== b.id)
                    : [...expanded, b.id],
                )
              }
            >
              {expanded.includes(b.id) ? "Ver menos" : "Ver más"}
            </Button>
            <div className="flex gap-2 mb-4 mt-1">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="rounded-full text-muted-foreground text-[10px]"
              >
                <a href={b.instagram} target="_blank" rel="noreferrer">
                  <Instagram />
                  Instagram
                </a>
              </Button>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="rounded-full text-muted-foreground text-[10px]"
              >
                <a href={b.tiktok} target="_blank" rel="noreferrer">
                  <Music2 />
                  TikTok
                </a>
              </Button>
            </div>
            <Button variant="gold" className="w-full" asChild>
              <Link to="/" search={{ barber: b.id, step: 1 }}>
                <CalendarDays />
                Agendar con {b.name.split(" ")[0]}
              </Link>
            </Button>
          </article>
        ))}
      </div>
      <SectionHeading label="FEED" title="Trabajo reciente" count={`${data.posts.length} POSTS`} />
      <div className="feed-grid">
        {data.posts.map((p) => (
          <article className="bento feed-item" key={p.id}>
            <Button
              variant="ghost"
              className="!p-0 !h-full !w-full !block"
              aria-label={`Ver ${p.title}`}
              onClick={() => setPostId(p.id)}
            >
              {p.mediaType === "video" ? (
                <video
                  src={p.image}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-cover"
                />
              ) : (
                <img src={p.image} alt={p.title} />
              )}
              <div className="image-shade" />
              <div className="absolute bottom-4 left-4 right-4 text-left">
                <h3 className="text-sm font-bold">{p.title}</h3>
                <p className="text-[10px] text-muted-foreground mt-1">{p.author}</p>
              </div>
            </Button>
            <Button
              variant="circle"
              size="sm"
              className={`absolute right-3 top-3 bg-overlay !h-7 text-[10px] ${liked.includes(p.id) || data.likedPosts.includes(p.id) ? "text-primary" : ""}`}
              disabled={liked.includes(p.id) || data.likedPosts.includes(p.id)}
              onClick={async () => {
                try {
                  await likePost(p.id);
                  setLiked([...liked, p.id]);
                  await qc.invalidateQueries({ queryKey: ["dashboard"] });
                } catch {
                  toast.error("Inicia sesión para dar me gusta");
                }
              }}
              aria-label={`Me gusta ${p.title}`}
            >
              <Heart />
              {p.likes}
            </Button>
          </article>
        ))}
      </div>
      <SectionHeading label="LO QUE DICEN EN LA SILLA" title="Knights de corazón" />
      {eligible.length > 0 && (
        <Button variant="goldOutline" className="mb-4" onClick={() => setReviewOpen(true)}>
          <Star />
          Calificar mi corte
        </Button>
      )}
      <div className="grid sm:grid-cols-3 gap-4">
        {data.reviews.map((r) => (
          <article className="bento p-5" key={r.name}>
            <Stars rating={r.stars} />
            <p className="text-xs leading-relaxed text-muted-foreground my-4">“{r.text}”</p>
            <p className="font-bold text-sm">{r.name}</p>
          </article>
        ))}
      </div>
      <Modal
        open={!!post}
        onOpenChange={() => setPostId("")}
        title={post?.title ?? "Trabajo reciente"}
        description={post?.author}
      >
        {post?.mediaType === "video" ? (
          <video src={post.image} className="w-full rounded-xl" controls autoPlay />
        ) : (
          <img src={post?.image} alt={post?.title} className="w-full rounded-xl" />
        )}
      </Modal>
      <Modal
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        title="¿Qué tal tu corte?"
        description="Tu opinión forma parte del escuadrón."
      >
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            try {
              await submitReview(String(f.get("appointment")), rating, String(f.get("text")));
              await qc.invalidateQueries({ queryKey: ["dashboard"] });
              setReviewOpen(false);
              toast.success("Gracias por tu reseña");
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "No se pudo publicar");
            }
          }}
        >
          <label className="form-label">
            Tu cita
            <select name="appointment" className="form-field">
              {eligible.map((a) => (
                <option key={a.id} value={a.id}>
                  {data.barbers.find((b) => b.id === a.barberId)?.name} · {a.date}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <Button
                key={n}
                variant="circle"
                size="icon"
                aria-label={`${n} estrellas`}
                onClick={() => setRating(n)}
                className={n <= rating ? "text-primary" : ""}
              >
                <Star className={n <= rating ? "fill-current" : ""} />
              </Button>
            ))}
          </div>
          <label className="form-label">
            Tu reseña
            <textarea name="text" required className="form-field" rows={3} />
          </label>
          <Button variant="gold" type="submit">
            Publicar reseña
          </Button>
        </form>
      </Modal>
    </Page>
  );
}
