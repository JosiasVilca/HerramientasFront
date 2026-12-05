// app/(store)/carrito/page.tsx
"use client";

import { useSyncExternalStore, useEffect, useState } from "react";
import Link from "next/link";
import { EMPTY_CART, readCart, subscribeToCart, writeCart, changeQuantity, removeFromCart, MAX_CART_QUANTITY, isCatalogId } from "@/lib/cart";
import { refreshCartStock } from "@/lib/cart-catalog";
import { productPath } from "@/lib/catalog";
import { useAuth } from "@/context/auth-context";
import { orderService } from "@/services/order.service";
import type { OrderResponse } from "@/types/order";
import {
  FiArrowLeft,
  FiMessageCircle,
  FiMinus,
  FiPlus,
  FiTrash2,
} from "react-icons/fi";
import ProductCard from "@/components/store/ProductCard";
import Reveal from "@/components/ui/reveal";
import { useCombinedProducts } from "@/lib/use-combined-products";

export default function CarritoPage() {
  const carrito = useSyncExternalStore(
    subscribeToCart,
    readCart,
    () => EMPTY_CART,
  );
  const { allProducts, isLoaded } = useCombinedProducts();
  const { user, loading: authLoading } = useAuth();

  const idsEnCarrito = new Set(carrito.map((item) => item.id));
  const recomendados = isLoaded
    ? allProducts.filter((product) => !idsEnCarrito.has(product.id)).slice(0, 4)
    : [];

  const [error, setError] = useState("");
  const [stockError, setStockError] = useState("");
  const [checking, setChecking] = useState(true);
  const [customerPhone, setCustomerPhone] = useState<string | undefined>();
  const [shippingAddress, setShippingAddress] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [notes, setNotes] = useState("");
  const [orderError, setOrderError] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<OrderResponse | null>(null);
  const ids = carrito.map((item) => item.id).sort().join(",");
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      setChecking(true); setStockError("");
      try { await refreshCartStock(); }
      catch { if (!cancelled) setStockError("No se pudo consultar el stock. Recarga la página para volver a intentarlo."); }
      finally { if (!cancelled) setChecking(false); }
    };
    void check();
    const onFocus = () => { void check(); };
    window.addEventListener("focus", onFocus);
    return () => { cancelled = true; window.removeEventListener("focus", onFocus); };
  }, [ids]);

  const actualizar = (operation: () => void) => {
    setError("");
    try { operation(); }
    catch (err) { setError(err instanceof Error ? err.message : "No se pudo actualizar el carrito."); }
  };
  const cambiarCantidad = (id: string, delta: number) => actualizar(() => changeQuantity(id, delta));
  const eliminarProducto = (id: string) => actualizar(() => removeFromCart(id));
  const vaciarCarrito = () => {
    if (window.confirm("¿Vaciar el carrito?")) actualizar(() => writeCart([]));
  };
  const unavailable = carrito.some((item) => item.stock === undefined || item.stock < item.cantidad || item.precio <= 0);
  const containsDemoProducts = carrito.some((item) => !isCatalogId(item.id));
  const canContinue = !checking && !stockError && !unavailable && !containsDemoProducts;

  const totalItems = carrito.reduce((acc, item) => acc + item.cantidad, 0);
  const subtotal = carrito.reduce(
    (acc, item) => acc + item.precio * item.cantidad,
    0,
  );

  const whatsappHref = placedOrder
    ? `https://wa.me/51969088192?text=${encodeURIComponent(
        `Hola NEXORA, registré el pedido ${placedOrder.orderNumber} por S/ ${placedOrder.total.toFixed(2)}. Quiero coordinar el pago manual.`,
      )}`
    : undefined;

  const confirmarPedido = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setOrderError("");
    if (!user) {
      setOrderError("Inicia sesión para registrar tu pedido.");
      return;
    }
    if (!canContinue || !carrito.length || submittingOrder) return;

    const requestedItems = carrito.map((item) => ({
      productId: item.id,
      quantity: item.cantidad,
    }));
    setSubmittingOrder(true);
    try {
      const order = await orderService.create({
        items: requestedItems,
        customerPhone: customerPhone ?? user.phone ?? "",
        shippingAddress,
        shippingCity,
        notes: notes.trim() || undefined,
      });
      setPlacedOrder(order);
      const purchased = new Map(requestedItems.map((item) => [item.productId, item.quantity]));
      const remaining = readCart().flatMap((item) => {
        const quantity = item.cantidad - (purchased.get(item.id) ?? 0);
        return quantity > 0 ? [{ ...item, cantidad: quantity }] : [];
      });
      try {
        writeCart(remaining);
      } catch {
        setOrderError("El pedido se registró, pero no se pudo actualizar el carrito de este navegador.");
      }
    } catch (submitError) {
      setOrderError(
        submitError instanceof Error ? submitError.message : "No se pudo registrar el pedido.",
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-5 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-10">
      <nav
        aria-label="Migas de pan"
        className="hero-rise flex items-center gap-2 text-base text-muted-foreground"
      >
        <Link href="/" className="transition-colors hover:text-foreground">
          Inicio
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-foreground">Carrito</span>
      </nav>

      <h1 className="hero-rise mt-5 text-[clamp(2.75rem,6vw,4.75rem)] font-extrabold leading-[0.95] tracking-[-0.04em] text-foreground [animation-delay:60ms]">
        Carrito
      </h1>
      <p className="hero-rise mt-4 max-w-xl text-lg leading-relaxed text-muted-foreground [animation-delay:120ms]">
        Revisa tu carrito y registra un pedido. El pago se coordina manualmente;
        todavía no hay cobro en línea.
      </p>

      {error && <p role="alert" className="mt-4 text-destructive">{error}</p>}
      {orderError && <p role="alert" className="mt-4 text-destructive">{orderError}</p>}
      {carrito.length > 0 && <div className="mt-5 space-y-2">
        {(checking || stockError) && <p role="status" className="text-sm text-muted-foreground">{checking ? "Consultando stock..." : stockError}</p>}
      </div>}
      {placedOrder ? (
        <section className="hero-rise mt-8 max-w-2xl rounded-xl bg-card p-8 sm:p-10" aria-live="polite">
          <h2 className="text-2xl font-semibold text-foreground">Pedido registrado</h2>
          <p className="mt-3 text-lg text-foreground">
            Número de pedido: <strong>{placedOrder.orderNumber}</strong>
          </p>
          <p className="mt-2 text-base leading-relaxed text-muted-foreground">
            Total de productos: S/ {placedOrder.total.toFixed(2)}. El pago está pendiente
            de coordinación manual. Cuando se confirme, el equipo podrá generar la guía
            de envío ingresando el peso del paquete.
          </p>
          {whatsappHref && (
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer"
              className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
              <FiMessageCircle className="h-5 w-5" aria-hidden="true" />
              Coordinar pago por WhatsApp
            </a>
          )}
          <Link href="/productos" className="mt-4 block text-base font-medium text-primary underline underline-offset-4">
            Seguir comprando
          </Link>
        </section>
      ) : carrito.length === 0 ? (
        <div className="hero-rise mt-8 rounded-xl bg-card p-10 sm:p-14 [animation-delay:180ms]">
          <h2 className="text-2xl font-semibold text-foreground">
            Tu carrito está vacío
          </h2>
          <p className="mt-2 max-w-md text-base text-muted-foreground">
            Explora el catálogo y agrega los periféricos que quieras sumar a tu
            setup.
          </p>
          <Link
            href="/productos"
            className="mt-6 inline-flex min-h-12 items-center justify-center rounded-lg bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Ver catálogo
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-3 text-lg text-muted-foreground">
            {totalItems} {totalItems === 1 ? "unidad" : "unidades"} en{" "}
            {carrito.length} {carrito.length === 1 ? "producto" : "productos"}.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-14">
            <ul className="space-y-6">
              {carrito.map((item, index) => (
                <li
                  key={item.id}
                  className="hero-rise flex flex-wrap items-start gap-4 sm:flex-nowrap sm:gap-6"
                  style={{ animationDelay: `${120 + index * 70}ms` }}
                >
                  <Link
                    href={productPath(allProducts.find((p) => p.id === item.id) ?? item)}
                    className="block h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-[#f1f4fa] sm:h-28 sm:w-28"
                    aria-label={`Ver ${item.nombre}`}
                  >
                    <img
                      src={item.imagen || "/producto-placeholder.svg"}
                      alt={item.nombre}
                      className="h-full w-full object-contain p-2 mix-blend-multiply"
                    />
                  </Link>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <div className="min-w-0">
                        <Link
                          href={productPath(allProducts.find((p) => p.id === item.id) ?? item)}
                          className="text-lg font-semibold text-foreground transition-colors hover:text-primary"
                        >
                          {item.nombre}
                        </Link>
                        {item.especificacion && (
                          <p className="mt-0.5 text-base text-muted-foreground">
                            {item.especificacion}
                          </p>
                        )}
                        <p className="mt-1 text-base text-muted-foreground">
                          {item.precio > 0
                            ? `S/ ${item.precio.toFixed(2)} por unidad`
                            : "Precio por confirmar"}
                        </p>
                      </div>

                      <p className="text-lg font-semibold text-secondary tabular-nums">
                        {item.precio > 0
                          ? `S/ ${(item.precio * item.cantidad).toFixed(2)}`
                          : "Por confirmar"}
                      </p>
                    </div>

                    <p className="mt-2 text-sm text-muted-foreground">
                      {item.stock === undefined ? "Stock pendiente de consulta" : item.stock === 0 ? "Producto no disponible. Elimínalo para continuar." : `Stock consultado: ${item.stock} unidades`}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-4">
                      <div className="inline-flex items-center rounded-lg bg-muted">
                        <button
                          onClick={() => cambiarCantidad(item.id, -1)}
                          disabled={item.cantidad <= 1}
                          className="flex h-10 w-10 items-center justify-center rounded-l-lg text-foreground transition-colors hover:bg-accent"
                          aria-label={`Quitar una unidad de ${item.nombre}`}
                        >
                          <FiMinus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <span className="w-9 text-center text-base font-semibold text-foreground tabular-nums">
                          {item.cantidad}
                        </span>
                        <button
                          onClick={() => cambiarCantidad(item.id, 1)}
                          disabled={checking || !!stockError || item.stock === undefined || item.cantidad >= Math.min(item.stock, MAX_CART_QUANTITY)}
                          className="flex h-10 w-10 items-center justify-center rounded-r-lg text-foreground transition-colors hover:bg-accent"
                          aria-label={`Agregar una unidad de ${item.nombre}`}
                        >
                          <FiPlus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        onClick={() => eliminarProducto(item.id)}
                        className="inline-flex min-h-10 items-center gap-2 text-base font-medium text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-destructive"
                      >
                        <FiTrash2 className="h-4 w-4" aria-hidden="true" />
                        Eliminar
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <aside className="hero-rise rounded-xl bg-card p-6 [animation-delay:260ms] lg:sticky lg:top-8">
              <h2 className="text-xl font-semibold text-foreground">
                Resumen del pedido
              </h2>

              <dl className="mt-5 space-y-3 text-base">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">
                    Artículos ({totalItems})
                  </dt>
                  <dd className="font-medium text-foreground tabular-nums">
                    S/ {subtotal.toFixed(2)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">Envío</dt>
                  <dd className="font-medium text-foreground">
                    A coordinar
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 pt-3 text-lg font-semibold">
                  <dt className="text-foreground">Total</dt>
                  <dd className="text-secondary tabular-nums">
                    S/ {subtotal.toFixed(2)}
                  </dd>
                </div>
              </dl>

              <form onSubmit={confirmarPedido} className="mt-6 space-y-3">
                <h3 className="text-base font-semibold text-foreground">Datos de entrega</h3>
                {user ? (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Pedido a nombre de {user.fullName} ({user.email})
                    </p>
                    <label className="block text-sm font-medium text-foreground">
                      Teléfono
                      <input value={customerPhone ?? user?.phone ?? ""} onChange={(event) => setCustomerPhone(event.target.value)}
                        maxLength={20} required pattern="^\+?[0-9][0-9\s-]{5,19}$"
                        className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base"
                        autoComplete="tel" />
                    </label>
                    <label className="block text-sm font-medium text-foreground">
                      Ciudad
                      <input value={shippingCity} onChange={(event) => setShippingCity(event.target.value)}
                        maxLength={100} required
                        className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base"
                        autoComplete="address-level2" />
                    </label>
                    <label className="block text-sm font-medium text-foreground">
                      Dirección
                      <input value={shippingAddress} onChange={(event) => setShippingAddress(event.target.value)}
                        maxLength={255} required
                        className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base"
                        autoComplete="street-address" />
                    </label>
                    <label className="block text-sm font-medium text-foreground">
                      Nota (opcional)
                      <textarea value={notes} onChange={(event) => setNotes(event.target.value)}
                        maxLength={2000} rows={2}
                        className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-base" />
                    </label>
                    {containsDemoProducts && (
                      <p role="alert" className="text-sm text-destructive">
                        El carrito contiene productos de demostración que no se pueden comprar.
                        Elimínalos y agrega productos del catálogo real.
                      </p>
                    )}
                    <button type="submit" disabled={!canContinue || submittingOrder || authLoading}
                      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
                      {submittingOrder ? "Registrando pedido..." : canContinue ? "Confirmar pedido" : "Revisa el stock para continuar"}
                    </button>
                  </>
                ) : authLoading ? (
                  <p role="status" className="text-sm text-muted-foreground">Comprobando sesión...</p>
                ) : (
                  <div className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
                    Inicia sesión para guardar el pedido a tu nombre.
                    <Link href="/login" className="ml-1 font-semibold text-primary underline underline-offset-4">
                      Iniciar sesión
                    </Link>
                  </div>
                )}
              </form>

              <button
                onClick={vaciarCarrito}
                className="mt-3 flex min-h-11 w-full items-center justify-center rounded-lg bg-muted text-base font-medium text-foreground transition-colors hover:bg-accent"
              >
                Vaciar carrito
              </button>

              <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-muted-foreground">
                No se realiza ningún cobro en esta web. El pedido queda pendiente
                hasta que el equipo coordine y confirme el pago manualmente.
              </p>

              <Link
                href="/productos"
                className="mt-4 inline-flex items-center gap-2 text-base font-medium text-primary underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-primary"
              >
                <FiArrowLeft className="h-4 w-4" aria-hidden="true" />
                Seguir comprando
              </Link>
            </aside>
          </div>

          {recomendados.length > 0 && (
            <section className="mt-20">
              <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <h2 className="text-3xl font-bold tracking-[-0.02em] text-foreground sm:text-4xl">
                  Suma algo más a tu setup
                </h2>
                <Link
                  href="/productos"
                  className="inline-flex min-h-11 items-center whitespace-nowrap text-base font-semibold text-primary underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-primary"
                >
                  Ver todo el catálogo
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4">
                {recomendados.map((product, index) => (
                  <Reveal key={product.id} delay={(index % 4) * 70}>
                    <ProductCard product={product} />
                  </Reveal>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
