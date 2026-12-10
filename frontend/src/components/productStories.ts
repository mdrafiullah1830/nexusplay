const storyImage = "/showcase/controller.webp?v=showcase-1";

function storyMarkup(): string {
  return `<section class="product-story" aria-labelledby="product-story-title">
    <div class="product-story__inner">
      <div class="product-story__copy">
        <p class="product-story__eyebrow">PRODUCT STUDY / 01</p>
        <h2 id="product-story-title">Control, considered.</h2>
        <p>Take a closer look at the GameSir G7 Pro Phantom Blade Zero Edition.</p>
        <a href="/product.html?id=gamesir-g7-pro-8k-phantom-blade">Explore this controller <span aria-hidden="true">↗</span></a>
        <span class="product-story__model">GAMESIR G7 PRO / PHANTOM BLADE ZERO</span>
      </div>
      <div class="product-story__stage" aria-label="GameSir G7 Pro Phantom Blade Zero controller">
        <div class="product-story__orbit" aria-hidden="true"></div>
        <div class="product-story__device">
          <img class="product-story__assembled-image" src="${storyImage}" alt="GameSir G7 Pro Phantom Blade Zero controller" width="1412" height="1114" loading="lazy" />
          <span class="product-story__piece product-story__piece--left" aria-hidden="true"></span>
          <span class="product-story__piece product-story__piece--center" aria-hidden="true"></span>
          <span class="product-story__piece product-story__piece--right" aria-hidden="true"></span>
        </div>
        <span class="product-story__stage-index" aria-hidden="true">CZ / 001</span>
      </div>
    </div>
  </section>`;
}

const clamp = (value: number): number => Math.max(0, Math.min(1, value));
const smooth = (value: number): number => value * value * (3 - 2 * value);

function revealAt(progress: number): number {
  if (progress < 0.18) return 0;
  if (progress < 0.62) return smooth((progress - 0.18) / 0.44);
  return 1;
}

export function initProductStories(): void {
  const root = document.querySelector<HTMLElement>("#product-stories");
  if (!root) return;
  root.innerHTML = storyMarkup();

  const section = root.querySelector<HTMLElement>(".product-story");
  if (!section) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const compactScreen = window.matchMedia("(max-width: 760px)");
  let scheduled = false;

  const update = (): void => {
    scheduled = false;
    const rect = section.getBoundingClientRect();
    const travel = Math.max(1, rect.height + window.innerHeight);
    const progress = clamp((window.innerHeight - rect.top) / travel);
    const amount = reducedMotion.matches || compactScreen.matches ? 0 : revealAt(progress);
    section.style.setProperty("--explode", amount.toFixed(3));
  };
  const requestUpdate = (): void => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  };

  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
  reducedMotion.addEventListener("change", requestUpdate);
  compactScreen.addEventListener("change", requestUpdate);
  update();
}
