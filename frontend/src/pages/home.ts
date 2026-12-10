// ============================================================
// CtrlZoneBD — Homepage media and curated products.
// ============================================================
import { initProductStories } from "../components/productStories";
import { api } from "../services/api";
import type { PagedResult, Product } from "../types";
import { escapeHtml } from "../utils/html";

const formatTaka = (amount: number): string =>
  `৳${new Intl.NumberFormat("en-US").format(Math.round(amount))}`;

function stockLabel(stock: Product["stock"]): string {
  switch (stock) {
    case "in-stock": return "In stock";
    case "pre-order": return "Pre-order";
    case "out-of-stock": return "Out of stock";
  }
}

function productMarkup(product: Product): string {
  const image = product.imageUrls?.[0] || product.image;
  const productUrl = `/product.html?id=${encodeURIComponent(product.id)}`;

  return `<article class="home-product">
    <a class="home-product__link" href="${productUrl}" aria-label="View ${escapeHtml(product.name)}">
      <span class="home-product__media">
        ${image
          ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(product.name)}" loading="lazy" />`
          : `<span class="home-product__image-fallback">Image unavailable</span>`}
      </span>
      <span class="home-product__brand">${escapeHtml(product.brand)}</span>
      <span class="home-product__name">${escapeHtml(product.name)}</span>
      <span class="home-product__price">${formatTaka(product.price)}</span>
      <span class="home-product__stock home-product__stock--${product.stock}">${stockLabel(product.stock)}</span>
      <span class="home-product__detail">View product <span aria-hidden="true">↗</span></span>
    </a>
  </article>`;
}

function renderProductError(host: HTMLElement, status: HTMLElement): void {
  status.textContent = "We couldn't load products right now.";
  host.innerHTML = `<div class="home-products__message">
    <p>Our product list is temporarily unavailable.</p>
    <button class="precision-button precision-button--quiet" type="button" data-retry-home-products>Try again</button>
  </div>`;
}

async function loadFeaturedProducts(): Promise<void> {
  const host = document.querySelector<HTMLElement>("#home-products");
  const status = document.querySelector<HTMLElement>("#home-products-status");
  if (!host || !status) return;

  host.setAttribute("aria-busy", "true");
  status.textContent = "Loading selected gear…";
  host.innerHTML = `<div class="home-products__message">Loading selected gear…</div>`;

  try {
    const result = await api.get<PagedResult<Product>>("/products?page=1&pageSize=4&sort=featured");
    if (!Array.isArray(result.items)) throw new Error("The products response did not contain an item list.");

    if (result.items.length === 0) {
      status.textContent = "No products are available right now.";
      host.innerHTML = `<div class="home-products__message">
        <p>There are no products to show at the moment.</p>
        <a class="precision-text-link" href="/shop.html">Browse the shop <span aria-hidden="true">↗</span></a>
      </div>`;
      return;
    }

    status.textContent = `${result.total} products in the CtrlZoneBD lineup`;
    host.innerHTML = result.items.map(productMarkup).join("");
  } catch (error) {
    console.error("Unable to load homepage products", error);
    renderProductError(host, status);
  } finally {
    host.setAttribute("aria-busy", "false");
  }
}

function initHeroVideo(): void {
  const video = document.querySelector<HTMLVideoElement>("#hero-video");
  if (!video) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const wideScreen = window.matchMedia("(min-width: 900px)");
  let observer: IntersectionObserver | undefined;

  const clearVideo = (): void => {
    video.pause();
    video.removeAttribute("src");
    video.load();
  };
  const updateVideo = (): void => {
    if (reducedMotion.matches || !wideScreen.matches) {
      clearVideo();
      return;
    }

    const source = document.documentElement.dataset.theme === "light"
      ? "/CTRLZONEBD-light.mp4"
      : "/CTRLZONEBD-merged.mp4";
    if (video.getAttribute("src") === source) return;
    const position = video.currentTime;
    video.src = source;
    video.addEventListener("loadedmetadata", () => {
      if (position > 0 && position < video.duration) video.currentTime = position;
    }, { once: true });
    observer?.disconnect();
    observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      if (entry.isIntersecting) {
        video.play().catch(() => {
          // The poster remains visible when autoplay is unavailable.
        });
      } else {
        video.pause();
      }
    });
    observer.observe(video);
  };

  new MutationObserver(updateVideo).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  reducedMotion.addEventListener("change", updateVideo);
  wideScreen.addEventListener("change", updateVideo);
  window.addEventListener("pageshow", updateVideo);
  updateVideo();
}

export async function initHomePage(): Promise<void> {
  initProductStories();
  initHeroVideo();

  const host = document.querySelector<HTMLElement>("#home-products");
  host?.addEventListener("error", (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.closest(".home-product__media")) return;
    const fallback = document.createElement("span");
    fallback.className = "home-product__image-fallback";
    fallback.textContent = "Product image unavailable";
    image.replaceWith(fallback);
  }, true);
  host?.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest("[data-retry-home-products]")) {
      void loadFeaturedProducts();
    }
  });
  await loadFeaturedProducts();
}
