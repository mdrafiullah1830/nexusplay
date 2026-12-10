import { HardwareStage, webglAvailable } from "../experiences/hardware/stage";

type Story = {
  kind: "controller" | "keyboard" | "mouse";
  index: string;
  title: string;
  subtitle: string;
  image: string;
  alt: string;
  link: string;
  labels: [string, string, string];
};

const stories: Story[] = [
  {
    kind: "controller", index: "01", title: "Every move.\nUnder control.",
    subtitle: "Get closer to the hardware behind your next move.", image: "/showcase/controller.webp?v=showcase-1",
    alt: "GameSir G7 Pro Phantom Blade Zero controller", link: "/shop.html?category=controllers",
    labels: ["Precision sticks", "Control board", "Trigger system"],
  },
  {
    kind: "keyboard", index: "02", title: "A different\nkind of touch.",
    subtitle: "From the first keystroke to the final command.", image: "/showcase/keyboard.png?v=showcase-1",
    alt: "Concept illustration of a black mechanical gaming keyboard", link: "/shop.html?category=keyboards",
    labels: ["Keycaps", "Switch array", "Circuit layer"],
  },
  {
    kind: "mouse", index: "03", title: "Make your\nnext move.",
    subtitle: "Explore the shape, the feel, and the details in between.", image: "/showcase/mouse.png?v=showcase-1",
    alt: "Concept illustration of a black gaming mouse", link: "/shop.html?category=mice",
    labels: ["Click shell", "Scroll wheel", "Optical sensor"],
  },
];

function storyMarkup(story: Story): string {
  return `<section class="product-story product-story--${story.kind}" id="story-${story.kind}" aria-labelledby="story-${story.kind}-title">
    <div class="product-story__sticky">
      <div class="product-story__grid" aria-hidden="true"></div>
      <div class="product-story__glow" aria-hidden="true"></div>
      <div class="product-story__topline"><span>CTRLZONEBD / HARDWARE COLLECTION</span><span>${story.index} / 03</span></div>
      <div class="product-story__copy">
        <p class="product-story__eyebrow">EXPLORE THE HARDWARE — ${story.index}</p>
        <h2 id="story-${story.kind}-title">${story.title.replace("\n", "<br />")}</h2>
        <p>${story.subtitle}</p>
        <a href="${story.link}">Explore ${story.kind === "mouse" ? "mice" : `${story.kind}s`} <span aria-hidden="true">↗</span></a>
      </div>
      <div class="product-story__stage" role="img" aria-label="${story.alt}; stylized scroll animation showing illustrative internal layers">
        <div class="product-story__canvas" data-hardware-canvas></div>
        <div class="product-story__wordmark" aria-hidden="true">${story.kind === "mouse" ? "MOUSE" : story.kind.toUpperCase()}</div>
        <div class="product-story__device">
          <img src="${story.image}" alt="" loading="lazy" decoding="async" />
        </div>
        <div class="product-story__callout product-story__callout--one"><span>01</span>${story.labels[0]}</div>
        <div class="product-story__callout product-story__callout--two"><span>02</span>${story.labels[1]}</div>
        <div class="product-story__callout product-story__callout--three"><span>03</span>${story.labels[2]}</div>
      </div>
      <div class="product-story__bottomline"><span class="product-story__phase">01 / THE FORM</span><span class="product-story__note">CONCEPT HARDWARE / ILLUSTRATIVE DETAILS</span><a href="#${story.kind === "controller" ? "story-keyboard" : story.kind === "keyboard" ? "story-mouse" : "shop-now"}">NEXT CHAPTER <span aria-hidden="true">↓</span></a></div>
      <div class="product-story__progress" aria-hidden="true"><span></span></div>
    </div>
  </section>`;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

/** Each section opens, holds, and closes before the next one enters. */
function explodeAt(progress: number): number {
  if (progress < 0.13) return 0;
  if (progress < 0.44) return smooth((progress - 0.13) / 0.31);
  if (progress < 0.69) return 1;
  if (progress < 0.94) return 1 - smooth((progress - 0.69) / 0.25);
  return 0;
}

export function initProductStories(): void {
  const root = document.querySelector<HTMLElement>("#product-stories");
  if (!root || root.dataset.initialized) return;
  root.dataset.initialized = "true";
  root.innerHTML = stories.map(storyMarkup).join("");

  const sections = [...root.querySelectorAll<HTMLElement>(".product-story")];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Keep the intact product photograph when motion or WebGL is unavailable.
  const stages = new Map<HTMLElement, HardwareStage>();
  let supportsWebGL: boolean | undefined;
  const syncStages = () => {
    if (reducedMotion.matches) {
      stages.forEach(stage => stage.destroy());
      stages.clear();
      return;
    }
    supportsWebGL ??= webglAvailable();
    if (!supportsWebGL || stages.size) return;
    for (const [index, section] of sections.entries()) {
      const stage = new HardwareStage(section, stories[index].kind);
      stage.start();
      stages.set(section, stage);
    }
  };
  syncStages();
  let scheduled = false;

  const update = () => {
    scheduled = false;
    const viewport = window.innerHeight;
    for (const section of sections) {
      const rect = section.getBoundingClientRect();
      if (rect.bottom < -viewport || rect.top > viewport * 2) continue;
      const travel = Math.max(1, rect.height - viewport);
      const progress = clamp(-rect.top / travel);
      const amount = reducedMotion.matches ? 0 : explodeAt(progress);
      section.style.setProperty("--explode", amount.toFixed(4));
      section.style.setProperty("--detail-opacity", clamp(amount * 4).toFixed(4));
      section.style.setProperty("--progress-width", `${(progress * 100).toFixed(2)}%`);
      section.style.setProperty("--glow-scale", (0.8 + amount * 0.3).toFixed(4));
      section.style.setProperty("--device-rotate", `${reducedMotion.matches ? 0 : (progress - 0.5) * -8}deg`);
      section.style.setProperty("--device-scale", `${reducedMotion.matches ? 1 : 1 + Math.sin(progress * Math.PI) * 0.08}`);
      section.style.setProperty("--callout-opacity", clamp((amount - 0.35) * 2.3).toFixed(4));
      section.style.setProperty("--callout-y", `${((1 - amount) * 12).toFixed(2)}px`);
      stages.get(section)?.setProgress(amount, progress);
      section.classList.toggle("product-story--active", rect.top < viewport * 0.65 && rect.bottom > viewport * 0.35);
      const phase = section.querySelector<HTMLElement>(".product-story__phase");
      if (phase) phase.textContent = stages.has(section) && section.dataset.sceneStatus === "ready" ? (amount > 0.92 ? "02 / THE DETAILS" : amount > 0.04 ? "02 / A CLOSER LOOK" : "01 / THE FORM") : "01 / THE FORM";
    }
  };
  const requestUpdate = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  };
  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
  reducedMotion.addEventListener("change", () => { syncStages(); requestUpdate(); });
  window.addEventListener("pagehide", () => { stages.forEach(stage => stage.destroy()); stages.clear(); });
  window.addEventListener("pageshow", () => { syncStages(); requestUpdate(); });
  // These anchors are created after the homepage module loads.
  const initialChapter = sections.find(section => `#${section.id}` === window.location.hash);
  initialChapter?.scrollIntoView({ behavior: "instant", block: "start" });
  update();
}
