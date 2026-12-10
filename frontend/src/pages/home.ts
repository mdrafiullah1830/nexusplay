// ============================================================
// NEXUSPLAY — Signal / Precision homepage
// Homepage media and product stories.
// ============================================================
import { initProductStories } from "../components/productStories";

export async function initHomePage(): Promise<void> {
  initProductStories();
  const video = document.querySelector<HTMLVideoElement>("#hero-video");
  if (!video) return;

  // Safari can cancel autoplay when the initial source is replaced during load.
  // Keep the video muted before every play attempt and retry as it becomes ready.
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  let playRequest: Promise<void> | null = null;

  const keepPlaying = (): void => {
    if (document.hidden || !video.paused || playRequest) return;
    video.muted = true;
    playRequest = video.play().then(
      () => { playRequest = null; },
      () => { playRequest = null; },
    );
  };

  video.addEventListener("canplay", keepPlaying);
  video.addEventListener("pause", keepPlaying);
  window.addEventListener("pageshow", keepPlaying);
  window.addEventListener("scroll", keepPlaying, { passive: true });
  document.addEventListener("visibilitychange", keepPlaying);

  const syncVideoTheme = (): void => {
    const source = document.documentElement.dataset.theme === "light"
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
  keepPlaying();
}
