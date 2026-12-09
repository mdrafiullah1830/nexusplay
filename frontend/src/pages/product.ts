// ============================================================
// NEXUSPLAY — Product detail page
// ============================================================
import { api, ApiError } from "../services/api";
import { wishlist } from "../services/wishlist";
import { productCard } from "../components/productCard";
import { cart, formatBDT, FREE_DELIVERY_THRESHOLD } from "../services/cart";
import { toast } from "../services/toast";
import type { Product, PagedResult } from "../types";
import { escapeHtml } from "../utils/html";

const EMOJI: Record<string, string> = {
  controllers: "🎮",
  keyboards: "⌨️",
  mice: "🖱️",
  other: "🔌",
};

function setHeadTag(selector: string, tag: "meta" | "link", attribute: string, value: string): void {
  let element = document.head.querySelector<HTMLElement>(selector);
  if (!element) {
    element = document.createElement(tag);
    const identifier = selector.match(/\[(name|property|rel)="([^"]+)"\]/);
    if (identifier) element.setAttribute(identifier[1], identifier[2]);
    document.head.append(element);
  }
  element.setAttribute(attribute, value);
}

const stars = (rating: number): string => {
  const fullStars = Math.floor(rating);
  const hasHalfStar = rating % 1 !== 0;
  let starsHtml = "";
  for (let i = 0; i < 5; i++) {
    if (i < fullStars) {
      starsHtml += '<span class="star star-filled">&#9733;</span>';
    } else if (i === fullStars && hasHalfStar) {
      starsHtml += '<span class="star star-half">&#9733;</span>';
    } else {
      starsHtml += '<span class="star star-empty">&#9733;</span>';
    }
  }
  return starsHtml;
};

function galleryHtml(p: Product): string {
  const emoji = EMOJI[p.category] ?? "🎮";
  const images = p.imageUrls?.filter(Boolean) ?? [];
  const hasImages = images.length > 0;
  const firstView = hasImages
    ? `<img class="pd-gallery__image" src="${escapeHtml(images[0])}" alt="${escapeHtml(p.name)}" fetchpriority="high" decoding="async" />`
    : `<span class="pd-gallery__emoji" aria-label="Product image unavailable">${emoji}</span>`;
  const thumbs = hasImages
    ? images
        .map(
          (img, i) => `
          <button type="button" class="pd-thumb ${i === 0 ? "is-active" : ""}" data-src="${escapeHtml(img)}" aria-label="View product image ${i + 1}" aria-pressed="${i === 0}">
            <img src="${escapeHtml(img)}" alt="" loading="lazy" decoding="async" />
          </button>`,
        )
        .join("")
    : "";
  return `
    <div class="pd-gallery">
      <div class="pd-gallery__main" id="gallery-main">${firstView}</div>
      ${images.length > 1 ? `<div class="pd-gallery__thumbs" aria-label="Product images">${thumbs}</div>` : ""}
    </div>`;
}

function specsHtml(p: Product): string {
  const rows: [string, string][] = [];
  if (p.compatibility?.length) rows.push(["Compatibility", p.compatibility.join(", ")]);
  if (p.connectivity) rows.push(["Connectivity", p.connectivity]);
  if (p.cooling) rows.push(["Cooling", p.cooling]);
  if (p.charging) rows.push(["Charging / Display", p.charging]);
  if (p.controller) rows.push(["Controller", p.controller]);
  if (p.dock) rows.push(["Dock", p.dock]);
  if (p.colours?.length) rows.push(["Colours", p.colours.join(" / ")]);
  return rows
    .map(
      ([k, v]) => `
      <div class="pd-spec-row">
        <div class="pd-spec-key">${escapeHtml(k)}</div>
        <div class="pd-spec-val">${escapeHtml(v)}</div>
      </div>`,
    )
    .join("");
}

function stockBadge(p: Product): string {
  if (p.stock === "in-stock") return `<span class="stock-badge stock-badge--in">In Stock</span>`;
  if (p.stock === "pre-order")
    return `<span class="stock-badge stock-badge--pre">Pre-order${p.advance ? ` · ${formatBDT(p.advance)} advance` : ""}</span>`;
  return `<span class="stock-badge stock-badge--out">Out of Stock</span>`;
}

async function loadRelated(p: Product): Promise<Product[]> {
  try {
    const res = await api.get<PagedResult<Product>>(
      `/products?category=${p.category}&pageSize=12&sort=featured`,
    );
    return res.items.filter((x) => x.id !== p.id).slice(0, 6);
  } catch {
    return [];
  }
}

// ====================
// Wishlist Management
// ====================
let renderVersion = 0;

async function renderWishlist(): Promise<void> {
  const list = document.querySelector<HTMLElement>(".wishlist-list");
  const count = document.querySelector<HTMLElement>(".wishlist-count");
  const summary = document.querySelector<HTMLElement>(".wishlist-summary");
  if (!list || !count) return;
  const version = ++renderVersion;
  count.textContent = String(wishlist.count());
  list.textContent = "Loading saved products…";
  summary?.replaceChildren();
  try {
    const products = await wishlist.products();
    if (version !== renderVersion) return;
    list.replaceChildren();
    count.textContent = String(products.length);
    if (!products.length) list.textContent = "Your wishlist is empty";
    for (const p of products) {
      const row = document.createElement("div");
      row.className = "wishlist-item";
      const link = document.createElement("a");
      link.href = "/product.html?id=" + encodeURIComponent(p.productId);
      link.textContent = p.name + " — " + formatBDT(p.price);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn-mini wishlist-remove";
      button.dataset.productId = p.productId;
      button.textContent = "Remove";
      row.append(link, button);
      list.append(row);
    }
    if (summary && products.length) summary.textContent = "Total: " + formatBDT(products.reduce((sum, p) => sum + p.price, 0));
  } catch {
    if (version === renderVersion) list.textContent = "Unable to load your wishlist. Please reload to retry.";
  }
}
document.addEventListener("wishlist:change", () => {
  document.querySelectorAll<HTMLButtonElement>(".wishlist-add").forEach(btn => {
    const saved = wishlist.has(btn.dataset.productId ?? "");
    btn.textContent = saved ? "♥ Added" : "♥ Wishlist";
    btn.setAttribute("aria-pressed", String(saved));
  });
  void renderWishlist();
});
document.addEventListener("click", async (event) => {
  if (!(event.target instanceof Element)) return;
  const btn = event.target.closest<HTMLButtonElement>(".wishlist-add, .wishlist-remove");
  const id = btn?.dataset.productId;
  if (!btn || !id || btn.disabled) return;
  btn.disabled = true;
  try {
    await wishlist.set(id, !btn.classList.contains("wishlist-remove") && !wishlist.has(id));
  } catch {
    toast("Unable to update wishlist. Please retry.", "error");
  } finally { btn.disabled = false; }
});
export function getWishlistCount(): number { return wishlist.count(); }
export function initWishlistPage(): void { void renderWishlist(); }

// ============================================================
// Page bootstrap
// ============================================================
export function initProductPage(): void {
  const root = document.getElementById("product-root");
  if (!root) return;

  const id = new URLSearchParams(window.location.search).get("id");
  if (!id) {
    renderNotFound();
    return;
  }

  api
    .get<Product>(`/products/${encodeURIComponent(id)}`)
    .then(mount)
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) renderNotFound();
      else root.innerHTML = `<div class="page-message"><h2>Unable to load this product</h2><p>Please try again.</p><a class="btn btn--dark" href="${escapeHtml(window.location.pathname + window.location.search)}">Try again</a></div>`;
    });
}

function renderNotFound(): void {
  setHeadTag('meta[name="robots"]', "meta", "content", "noindex, follow");
  const root = document.getElementById("product-root");
  if (root) {
    root.innerHTML = `
      <div class="page-message">
        <span style="font-size:3rem">🎮</span>
        <h2>Product not found</h2>
        <a class="btn btn--dark" href="/shop.html">Back to Shop</a>
      </div>`;
  }
}

function mount(product: Product): void {
  const root = document.getElementById("product-root");
  if (!root) return;

  const url = `https://ctrlzonebd.com/product.html?id=${encodeURIComponent(product.id)}`;
  const description = product.description?.trim() ||
    `Shop ${product.name} by ${product.brand} at CtrlZoneBD. Explore gaming gear with delivery across Bangladesh.`;
  document.title = `${product.name} | CtrlZoneBD`;
  setHeadTag('meta[name="description"]', "meta", "content", description);
  setHeadTag('link[rel="canonical"]', "link", "href", url);
  setHeadTag('meta[property="og:type"]', "meta", "content", "product");
  setHeadTag('meta[property="og:title"]', "meta", "content", document.title);
  setHeadTag('meta[property="og:description"]', "meta", "content", description);
  setHeadTag('meta[property="og:url"]', "meta", "content", url);
  if (product.imageUrls?.[0]) {
    setHeadTag('meta[property="og:image"]', "meta", "content", product.imageUrls[0]);
  }

  const save = product.oldPrice > product.price ? product.oldPrice - product.price : 0;
  const discount = save > 0 ? Math.round((save / product.oldPrice) * 100) : 0;
  const disabled = product.stock === "out-of-stock";
  const isWolverineV4Pro = /^razer$/i.test(product.brand.trim()) && /\bwolverine\s*v4\s*pro\b/i.test(product.name);
  let selectedColour: string | undefined = product.colours?.length ? product.colours[0] : undefined;
  let qty = 1;

  void loadRelated(product).then((related) => {
    const rail = document.getElementById("related-rail");
    if (rail) {
      rail.innerHTML = related.map(productCard).join("");
      if (!related.length) rail.closest("section")?.remove();
    }
  });

  root.innerHTML = `
    <nav class="container pd-breadcrumb" aria-label="Breadcrumb">
      <a href="/">Home</a><span aria-hidden="true">/</span><a href="/shop.html">Shop</a><span aria-hidden="true">/</span><span aria-current="page">${escapeHtml(product.name)}</span>
    </nav>

    <div class="container pd-layout" ${isWolverineV4Pro ? 'id="product-purchase"' : ""}>
      ${galleryHtml(product)}

      <div class="pd-info">
        <div class="pd-brand">${escapeHtml(product.brand)}</div>
        <h1 class="pd-title">${escapeHtml(product.name)}</h1>

        ${product.rating > 0 ? `<div class="pd-rating" aria-label="Rated ${product.rating.toFixed(1)} out of 5">
          <span class="stars">${stars(product.rating)}</span>
          <span>${product.rating.toFixed(1)}</span>
        </div>` : ""}

        <div class="pd-price">
          <strong>${formatBDT(product.price)}</strong>
          ${save > 0 ? `<s>${formatBDT(product.oldPrice)}</s><span class="pd-save">${discount}% OFF</span>` : ""}
        </div>
        ${save > 0 ? `<p class="pd-savings">You save ${formatBDT(save)}</p>` : ""}

        <div class="pd-stock">${stockBadge(product)}</div>

        ${
          product.colours?.length
            ? `
            <div class="pd-option">
              <div class="pd-option__label">Colour · <span id="colour-label">${escapeHtml(selectedColour ?? "Choose one")}</span></div>
              <div class="pd-colours" id="colour-picker">
                ${product.colours
                  .map(
                    (c) =>
                      `<button type="button" class="pd-colour ${c === selectedColour ? "is-active" : ""}" data-colour="${escapeHtml(c)}" aria-pressed="${c === selectedColour}">${escapeHtml(c)}</button>`,
                  )
                  .join("")}
              </div>
            </div>`
            : ""
        }

        <div class="pd-option">
          <div class="pd-option__label">Quantity</div>
          <div class="qty-stepper">
            <button id="qty-minus" type="button" aria-label="Decrease quantity">−</button>
            <output id="qty-input" aria-live="polite">1</output>
            <button id="qty-plus" type="button" aria-label="Increase quantity">+</button>
          </div>
        </div>

        <div class="pd-actions">
          <button class="btn btn--dark btn--lg" id="add-to-cart" ${disabled ? "disabled" : ""}>
            ${disabled ? "Out of Stock" : product.stock === "pre-order" ? "Pre-order Now" : "Add to Cart"}
          </button>
          <button class="btn btn--outline btn--lg" id="buy-now" ${disabled ? "disabled" : ""}>
            Buy Now
          </button>
          <button type="button" class="btn btn--outline btn--lg wishlist-add" data-product-id="${escapeHtml(product.id)}" aria-pressed="${wishlist.has(product.id)}">${wishlist.has(product.id) ? "♥ Added" : "♡ Wishlist"}</button>
        </div>

        <div class="pd-service-grid">
          <div class="pd-service"><span class="pd-service__icon" aria-hidden="true">↗</span><div><strong>Delivery across Bangladesh</strong><span>${product.price >= FREE_DELIVERY_THRESHOLD ? "Free delivery on this item" : `Free delivery from ${formatBDT(FREE_DELIVERY_THRESHOLD)}`}</span></div></div>
          <div class="pd-service"><span class="pd-service__icon" aria-hidden="true">◈</span><div><strong>Payment options</strong><span>Cash on delivery or bKash at checkout</span></div></div>
        </div>
      </div>
    </div>

    ${isWolverineV4Pro ? '<div id="wolverine-experience-placeholder"></div>' : ""}

    <div class="container pd-details">
      <div class="pd-details__intro"><span class="pd-eyebrow">PRODUCT DETAILS</span><h2 class="pd-section-title">Get to know your gear</h2></div>
      ${product.description ? `<section class="pd-description"><h3>Overview</h3><p>${escapeHtml(product.description)}</p></section>` : ""}
      ${specsHtml(product) ? `<section class="pd-specs"><h3>Specifications</h3><div class="pd-spec-table">${specsHtml(product)}</div></section>` : ""}
    </div>

    <section class="section section--gray">
      <div class="section__head">
        <h2 class="section__title">You May Also Like</h2>
        <a class="section__link" href="/shop.html">Shop All</a>
      </div>
      <div class="section__inner">
        <div class="p-rail" id="related-rail">
          <div class="p-skeleton"></div>
          <div class="p-skeleton"></div>
          <div class="p-skeleton"></div>
        </div>
      </div>
    </section>`;

  const mainImage = root.querySelector<HTMLImageElement>(".pd-gallery__image");
  mainImage?.addEventListener("error", () => {
    const main = root.querySelector<HTMLElement>("#gallery-main");
    mainImage.style.display = "none";
    if (main && !main.querySelector(".pd-gallery__emoji")) {
      main.insertAdjacentHTML("beforeend", `<span class="pd-gallery__emoji" role="img" aria-label="Product image unavailable">${EMOJI[product.category] ?? "🎮"}</span>`);
    }
  });
  root.querySelectorAll<HTMLImageElement>(".pd-thumb img").forEach((image) => {
    image.addEventListener("error", () => image.closest(".pd-thumb")?.remove());
  });

  // -- Colour picker --------------------------------------------------
  const colourButtons = root.querySelectorAll<HTMLButtonElement>(".pd-colour");
  colourButtons.forEach((btn) =>
    btn.addEventListener("click", () => {
      colourButtons.forEach((b) => { b.classList.remove("is-active"); b.setAttribute("aria-pressed", "false"); });
      btn.classList.add("is-active");
      btn.setAttribute("aria-pressed", "true");
      selectedColour = btn.dataset.colour;
      const label = document.getElementById("colour-label");
      if (label) label.textContent = selectedColour ?? "Choose one";
    }),
  );

  // -- Quantity stepper ------------------------------------------------
  const qtyInput = root.querySelector<HTMLOutputElement>("#qty-input");
  document.getElementById("qty-minus")?.addEventListener("click", () => {
    qty = Math.max(1, qty - 1);
    if (qtyInput) qtyInput.textContent = String(qty);
  });
  document.getElementById("qty-plus")?.addEventListener("click", () => {
    qty = Math.min(50, qty + 1);
    if (qtyInput) qtyInput.textContent = String(qty);
  });

  // -- Gallery thumb click --------------------------------------------
  root.querySelectorAll<HTMLButtonElement>(".pd-thumb").forEach((thumb) =>
    thumb.addEventListener("click", () => {
      root.querySelectorAll(".pd-thumb").forEach((t) => { t.classList.remove("is-active"); t.setAttribute("aria-pressed", "false"); });
      thumb.classList.add("is-active");
      thumb.setAttribute("aria-pressed", "true");
      const main = document.getElementById("gallery-main");
      const src = thumb.dataset.src;
      if (main && src) {
        const image = main.querySelector<HTMLImageElement>("img");
        if (image) {
          main.querySelector(".pd-gallery__emoji")?.remove();
          image.style.display = "";
          image.src = src;
        }
      }
    }),
  );

  // -- Add to cart / Buy Now --------------------------------------------
  const doAdd = (): boolean => {
    if (disabled) return false;
    if (product.colours?.length && !selectedColour) {
      toast("Please choose a colour first", "error");
      return false;
    }
    cart.add(product, qty, selectedColour);
    toast(`Added to cart — ${product.name}`);
    return true;
  };

  document.getElementById("add-to-cart")?.addEventListener("click", doAdd);
  document.getElementById("buy-now")?.addEventListener("click", () => {
    if (doAdd()) window.location.href = "/checkout.html";
  });

  // -- Wishlist button ---------------------------------------------------
  if (isWolverineV4Pro) {
    const placeholder = root.querySelector<HTMLElement>("#wolverine-experience-placeholder");
    if (placeholder) {
      void import("../experiences/wolverine")
        .then(({ mountWolverineExperience }) => mountWolverineExperience(placeholder))
        .catch((error: unknown) => console.error("Wolverine experience failed to initialize", error));
    }
  }
}
