// ============================================================
// NEXUSPLAY — Signal / Precision homepage
// Homepage media and product stories.
// ============================================================
import { initProductStories } from "../components/productStories";

export async function initHomePage(): Promise<void> {
  const video = document.querySelector<HTMLVideoElement>("#hero-video");
  const animation = document.querySelector<HTMLImageElement>("#hero-animation");
  if (!video || !animation) return;

  const useFallback = (): void => {
    document.documentElement.classList.add("hero-media-fallback");
    video.pause();
    video.removeAttribute("src");
    video.load();
  };

  // Safari can cancel autoplay when the initial source is replaced during load.
  // Keep the video muted before every play attempt and retry as it becomes ready.
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  let playRequest: Promise<void> | null = null;

  const keepPlaying = (): void => {
    if (document.hidden || document.documentElement.classList.contains("hero-media-fallback") || !video.paused || playRequest) return;
    video.muted = true;
    playRequest = video.play().then(
      () => { playRequest = null; },
      () => { playRequest = null; useFallback(); },
    );
  };

  video.addEventListener("canplay", keepPlaying);
  video.addEventListener("pause", keepPlaying);
  video.addEventListener("error", useFallback);
  window.addEventListener("pageshow", keepPlaying);
  window.addEventListener("scroll", keepPlaying, { passive: true });
  document.addEventListener("visibilitychange", keepPlaying);

  const syncVideoTheme = (): void => {
    const light = document.documentElement.dataset.theme === "light";
    const animationSource = light
      ? "/CTRLZONEBD-light-animated.webp"
      : "/CTRLZONEBD-dark-animated.webp";
    if (animation.getAttribute("src") !== animationSource) animation.src = animationSource;
    if (document.documentElement.classList.contains("hero-media-fallback")) return;
    const source = light
      ? "/CTRLZONEBD-light.mp4"
      : "/CTRLZONEBD-merged.mp4";
    if (video.getAttribute("src") === source) return;
    video.src = source;
  };

  new MutationObserver(syncVideoTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  syncVideoTheme();
  if (document.documentElement.classList.contains("hero-media-fallback")) useFallback();
  else keepPlaying();

  initProductStories();
}
