// ============================================================
// NEXUSPLAY — Cart page
// ============================================================
import { cart, formatBDT } from "../services/cart";
import { escapeHtml } from "../utils/html";
import { products } from "../data/products";
import { api } from "../services/api";
import type { Product } from "../types";

const EMOJI: Record<string, string> = {
  controllers: "🎮",
  keyboards: "⌨️",
  mice: "🖱️",
  other: "🔌",
};

export function initCartPage(): void {
  const root = document.getElementById("cart-root");
  if (!root) return;
  const productImages = new Map(products.map((product) => [product.id, product.imageUrls?.find(Boolean) || product.image]));

  const render = (): void => {
    const lines = cart.all();

    if (lines.length === 0) {
      root.innerHTML = `
        <div class="page-message">
          <span style="font-size:3.5rem">🛒</span>
          <h2>Your cart is empty</h2>
          <p>Looks like you haven't added anything yet.</p>
          <a class="btn btn--dark" href="/shop.html">Shop Controllers</a>
        </div>`;
      return;
    }

    const subtotal = cart.subtotal();
    const delivery = cart.deliveryFee(subtotal);
    const remaining = Math.max(0, 5000 - subtotal);

    root.innerHTML = `
      <div class="cart-experience container">
        <div class="cart-hero">
          <div class="cart-hero__copy"><span class="cart-eyebrow">/// &nbsp; CART</span><h1>YOUR <span>LOADOUT</span></h1><p>Review your gear, fine-tune your loadout, and head to checkout.</p></div>
          <div class="cart-hero__art" aria-hidden="true"><span>✚</span><i>● &nbsp; ●<br>● &nbsp; ●</i></div>
        </div>
      <div class="cart-layout">
        <div class="cart-lines">
          <h2 class="cart-heading">Cart <span>(${cart.count()} ${cart.count() === 1 ? "item" : "items"})</span></h2>
          ${lines
            .map(
              (l) => `
            <div class="cart-line" data-id="${escapeHtml(l.id)}" data-colour="${escapeHtml(l.colour ?? "")}">
              <div class="cart-line__img">${l.imageUrl || productImages.get(l.id) ? `<img src="${escapeHtml(l.imageUrl || productImages.get(l.id) || "")}" alt="${escapeHtml(l.name)}" loading="lazy" />` : EMOJI[l.category] ?? "🎮"}</div>
              <div class="cart-line__info">
                <div class="cart-line__brand">${escapeHtml(l.brand)}</div>
                <div class="cart-line__name">${escapeHtml(l.name)}</div>
                ${l.colour ? `<div class="cart-line__meta">Colour: ${escapeHtml(l.colour)}</div>` : ""}
                <div class="cart-line__price">
                  <strong>${formatBDT(l.price)}</strong>
                  ${l.oldPrice > l.price ? `<s>${formatBDT(l.oldPrice)}</s>` : ""}
                </div>
              </div>
              <div class="cart-line__controls">
                <div class="qty-stepper">
                  <button type="button" data-action="minus" aria-label="Decrease quantity of ${escapeHtml(l.name)}">−</button>
                  <input type="number" value="${l.qty}" aria-label="Quantity of ${escapeHtml(l.name)}" readonly />
                  <button type="button" data-action="plus" aria-label="Increase quantity of ${escapeHtml(l.name)}">+</button>
                </div>
                <button class="cart-line__remove" data-action="remove">Remove</button>
              </div>
            </div>`,
            )
            .join("")}
        </div>

        <aside class="cart-summary">
          <h2>Order Summary <span aria-hidden="true">⌁</span></h2>
          <div class="summary-row"><span>Subtotal</span><span>${formatBDT(subtotal)}</span></div>
          <div class="summary-row">
            <span>Delivery</span>
            <span>${delivery === 0 ? "FREE" : formatBDT(delivery)}</span>
          </div>
          ${
            remaining > 0
              ? `<div class="summary-note">Add ${formatBDT(remaining)} more for free delivery</div>`
              : `<div class="summary-note summary-note--good">✓ You've unlocked free delivery</div>`
          }
          <div class="summary-row summary-row--total"><span>Total</span><span>${formatBDT(subtotal + delivery)}</span></div>
          <a class="btn btn--dark btn--lg btn--block" href="/checkout.html">Proceed to Checkout &nbsp; →</a>
          <a class="btn btn--outline btn--block" href="/shop.html">Continue Shopping</a>
        </aside>
      </div>
      <div class="cart-benefits" aria-label="Shopping information"><div><b>↗</b><span><strong>Delivery across Bangladesh</strong><small>Free delivery on eligible orders</small></span></div><div><b>◇</b><span><strong>Shop with confidence</strong><small>Explore our gaming gear</small></span></div><div><b>◎</b><span><strong>Here to help</strong><small>Talk to the CtrlZoneBD team</small></span></div></div>
      </div>`;
  };

  root.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const line = target.closest<HTMLElement>(".cart-line");
    if (!line) return;

    const id = line.dataset.id ?? "";
    const colour = line.dataset.colour || undefined;
    const current = cart.all().find((l) => l.id === id && l.colour === colour);
    if (!current) return;

    const action = (target.closest("[data-action]") as HTMLElement | null)?.dataset.action;
    if (action === "minus") cart.setQty(id, colour, current.qty - 1);
    if (action === "plus") cart.setQty(id, colour, current.qty + 1);
    if (action === "remove") {
      cart.remove(id, colour);
      return; // render() happens via cart.onChange below
    }
    render();
  });

  cart.onChange(render);
  render();
  // Older carts did not store images; look up products absent from the seed catalog.
  const missing = [...new Set(cart.all().filter((line) => !line.imageUrl && !productImages.get(line.id)).map((line) => line.id))];
  void Promise.allSettled(missing.map(async (id) => {
    const product = await api.get<Product>(`/products/${encodeURIComponent(id)}`);
    const image = product.imageUrls?.find(Boolean) || product.image;
    if (image) productImages.set(id, image);
  })).then(() => { if (missing.length) render(); });
}
