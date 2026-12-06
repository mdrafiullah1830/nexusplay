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
  parts: [string, string, string];
};

const stories: Story[] = [
  {
    kind: "controller", index: "01", title: "Control, uncovered.",
    subtitle: "A closer look at every move.", image: "/showcase/controller.webp?v=showcase-1",
    alt: "GameSir G7 Pro Phantom Blade Zero controller", link: "/shop.html?category=controllers",
    labels: ["Precision sticks", "Control board", "Trigger system"],
    parts: ["left", "center", "right"],
  },
  {
    kind: "keyboard", index: "02", title: "Feel every key.",
    subtitle: "The layers beneath the response.", image: "/showcase/keyboard.png?v=showcase-1",
    alt: "Concept illustration of a black mechanical gaming keyboard", link: "/shop.html?category=keyboards",
    labels: ["Keycaps", "Switch array", "Circuit layer"],
    parts: ["left", "center", "right"],
  },
  {
    kind: "mouse", index: "03", title: "Built for the flick.",
    subtitle: "A closer look at speed and control.", image: "/showcase/mouse.png?v=showcase-1",
    alt: "Concept illustration of a black gaming mouse", link: "/shop.html?category=mice",
    labels: ["Click shell", "Scroll wheel", "Optical sensor"],
    parts: ["left", "center", "right"],
  },
];

function storyMarkup(story: Story): string {
  return `<section class="product-story product-story--${story.kind}" id="story-${story.kind}" aria-labelledby="story-${story.kind}-title">
    <div class="product-story__sticky">
      <div class="product-story__grid" aria-hidden="true"></div>
      <div class="product-story__glow" aria-hidden="true"></div>
      <div class="product-story__topline"><span>CTRLZONE / PRODUCT STUDY</span><span>${story.index} / 03</span></div>
      <div class="product-story__copy">
        <p class="product-story__eyebrow">EXPLORE THE HARDWARE — ${story.index}</p>
        <h2 id="story-${story.kind}-title">${story.title}</h2>
        <p>${story.subtitle}</p>
        <a href="${story.link}">Explore ${story.kind === "mouse" ? "mice" : `${story.kind}s`} <span aria-hidden="true">↗</span></a>
      </div>
      <div class="product-story__stage" role="img" aria-label="${story.alt}; stylized scroll animation showing illustrative internal layers">
        <div class="product-story__canvas" data-hardware-canvas></div>
        <div class="product-story__orbit product-story__orbit--outer"></div>
        <div class="product-story__orbit product-story__orbit--inner"></div>
        <div class="product-story__device">
          <div class="product-story__core product-story__core--base"></div>
          <div class="product-story__core product-story__core--board"><i></i><i></i><i></i><i></i></div>
          <div class="product-story__core product-story__core--detail"><i></i><i></i><i></i></div>
          <div class="product-story__assembled-image" style="background-image:url('${story.image}')"></div>
          ${story.parts.map((part) => `<div class="product-story__piece product-story__piece--${part}" style="background-image:url('${story.image}')"></div>`).join("")}
        </div>
        <div class="product-story__callout product-story__callout--one"><span>01</span>${story.labels[0]}</div>
        <div class="product-story__callout product-story__callout--two"><span>02</span>${story.labels[1]}</div>
        <div class="product-story__callout product-story__callout--three"><span>03</span>${story.labels[2]}</div>
      </div>
      <div class="product-story__bottomline"><span class="product-story__phase">ASSEMBLED</span><span class="product-story__note">ILLUSTRATIVE INTERNAL LAYOUT</span><span>SCROLL TO EXPLORE ↓</span></div>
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
  if (!root) return;
  root.innerHTML = stories.map(storyMarkup).join("");

  const sections = [...root.querySelectorAll<HTMLElement>(".product-story")];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Real-time 3D where WebGL exists; the layered 2D illustration is the fallback.
  const stages = new Map<HTMLElement, HardwareStage>();
  if (webglAvailable() && !reducedMotion.matches) {
    for (const section of sections) {
      const kind = stories.find((story) => section.id === `story-${story.kind}`)?.kind;
      if (!kind) continue;
      const stage = new HardwareStage(section, kind);
      stage.start();
      stages.set(section, stage);
    }
  }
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
      section.style.setProperty("--progress-width", `${(progress * 100).toFixed(2)}%`);
      section.style.setProperty("--glow-scale", (0.8 + amount * 0.3).toFixed(4));
      section.style.setProperty("--stage-tilt-x", `${(amount * 5).toFixed(2)}deg`);
      section.style.setProperty("--stage-tilt-y", `${(amount * -7).toFixed(2)}deg`);
      section.style.setProperty("--device-rotate", `${(amount * -3).toFixed(2)}deg`);
      section.style.setProperty("--piece-left-x", `${(amount * -13).toFixed(2)}%`);
      section.style.setProperty("--piece-right-x", `${(amount * 13).toFixed(2)}%`);
      section.style.setProperty("--piece-side-y", `${(amount * -6).toFixed(2)}%`);
      section.style.setProperty("--piece-side-z", `${(amount * 90).toFixed(2)}px`);
      section.style.setProperty("--piece-center-y", `${(amount * -14).toFixed(2)}%`);
      section.style.setProperty("--piece-center-z", `${(amount * 125).toFixed(2)}px`);
      section.style.setProperty("--piece-center-scale", (1 + amount * 0.04).toFixed(4));
      section.style.setProperty("--piece-left-rotate", `${(amount * -9).toFixed(2)}deg`);
      section.style.setProperty("--piece-right-rotate", `${(amount * 9).toFixed(2)}deg`);
      section.style.setProperty("--core-opacity", (amount * 0.93).toFixed(4));
      section.style.setProperty("--assembled-opacity", (1 - clamp(amount * 3)).toFixed(4));
      section.style.setProperty("--core-z", `${(amount * -90).toFixed(2)}px`);
      section.style.setProperty("--core-scale", (0.8 + amount * 0.2).toFixed(4));
      section.style.setProperty("--callout-opacity", clamp((amount - 0.35) * 2.3).toFixed(4));
      section.style.setProperty("--callout-y", `${((1 - amount) * 18).toFixed(2)}px`);
      stages.get(section)?.setProgress(amount, progress);
      section.classList.toggle("product-story--active", rect.top < viewport * 0.65 && rect.bottom > viewport * 0.35);
      const phase = section.querySelector<HTMLElement>(".product-story__phase");
      if (phase) phase.textContent = amount > 0.92 ? "EXPLODED VIEW" : amount > 0.04 ? "REVEALING LAYERS" : "ASSEMBLED";
    }
  };
  const requestUpdate = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  };
  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
  reducedMotion.addEventListener("change", requestUpdate);
  update();
}
