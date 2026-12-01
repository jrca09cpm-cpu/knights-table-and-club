import { Link } from "@tanstack/react-router";
import { useDashboard } from "@/hooks/use-dashboard";
import { useStudioActions } from "@/lib/api";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShoppingBag, Check, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { money } from "@/lib/api";
import { Page, Badge, Modal } from "./knights-ui";
import { Button } from "./ui/button";
export function ProductsPage() {
  const { data } = useDashboard();
  const { reserveProduct } = useStudioActions(data);
  const qc = useQueryClient();
  const [id, setId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [reserved, setReserved] = useState(false);
  const [busy, setBusy] = useState(false);
  const product = data.products.find((p) => p.id === id);
  return (
    <Page>
      <Badge>TIENDA DE LA CASA</Badge>
      <h1 className="page-title">
        Productos <span className="text-primary">de barbería</span>
      </h1>
      <p className="page-description">
        Lo mismo que aplicamos en la silla, para mantener el estilo en casa. Apártalo aquí y
        recógelo cuando vengas.
      </p>
      <div className="product-grid">
        {data.products.map((p) => (
          <article className="bento product-card" key={p.id}>
            <div className="product-photo">
              <img src={p.photo} alt={p.name} />
              <span className="absolute top-3 left-3">
                <Badge>{p.category}</Badge>
              </span>
              {p.stock === 0 && (
                <span className="absolute bottom-3 right-3">
                  <Badge>AGOTADO</Badge>
                </span>
              )}
            </div>
            <div className="p-3 sm:p-4">
              <h2 className="text-sm font-extrabold">{p.name}</h2>
              <p className="text-[10px] text-muted-foreground leading-relaxed mt-2 min-h-10">
                {p.description}
              </p>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 mt-4">
                <strong className="text-xl font-extrabold text-primary">{money(p.price)}</strong>
                <Button
                  variant="goldOutline"
                  size="sm"
                  className="!px-2 text-[10px]"
                  disabled={!p.stock}
                  onClick={() => {
                    setId(p.id);
                    setQuantity(1);
                    setReserved(false);
                  }}
                >
                  Apartar
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <Modal
        open={!!product}
        onOpenChange={() => setId("")}
        title={reserved ? "Producto apartado" : (product?.name ?? "Apartar producto")}
        description={
          reserved
            ? "Recógelo cuando vengas al estudio."
            : "Paga y recoge tu producto directamente en la barbería."
        }
      >
        {reserved ? (
          <>
            <div className="size-16 grid place-items-center rounded-full bg-accent text-primary mx-auto">
              <Check size={30} />
            </div>
            <p className="text-center text-sm">
              {quantity} × {product?.name}
            </p>
            <Button variant="gold" onClick={() => setId("")}>
              Listo
            </Button>
          </>
        ) : (
          <>
            <img
              src={product?.photo}
              alt={product?.name}
              className="w-full h-48 object-cover rounded-2xl"
            />
            <div className="flex items-center justify-between">
              <span className="text-sm">Cantidad</span>
              <div className="flex items-center gap-4">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Menos piezas"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity(quantity - 1)}
                >
                  <Minus />
                </Button>
                <span>{quantity}</span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Más piezas"
                  disabled={quantity >= (product?.stock ?? 0)}
                  onClick={() => setQuantity(quantity + 1)}
                >
                  <Plus />
                </Button>
              </div>
            </div>
            <div className="flex justify-between font-bold">
              <span>Total</span>
              <span className="text-primary">{money((product?.price ?? 0) * quantity)}</span>
            </div>
            {!data.profile.signedIn ? (
              <Button variant="gold" asChild>
                <Link to="/auth" search={{ redirect: "/productos" }}>
                  Inicia sesión para apartar
                </Link>
              </Button>
            ) : (
              <Button
                variant="gold"
                disabled={busy}
                onClick={async () => {
                  if (!product) return;
                  setBusy(true);
                  try {
                    await reserveProduct(product.id, quantity);
                    await qc.invalidateQueries({ queryKey: ["dashboard"] });
                    setReserved(true);
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "No se pudo apartar");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <ShoppingBag />
                {busy ? "Apartando…" : "Confirmar apartado"}
              </Button>
            )}
          </>
        )}
      </Modal>
    </Page>
  );
}
