// ============================================================
// NEXUSPLAY — Signal / Precision homepage
// Homepage media and product stories.
// ============================================================
import { initProductStories } from "../components/productStories";

export async function initHomePage(): Promise<void> {
  initProductStories();
  const video = document.querySelector<HTMLVideoElement>("#hero-video");
  if (video) {
    const syncVideoTheme = () => {
      const source = document.documentElement.dataset.theme === "light"
        ? "/CTRLZONEBD-light.mp4"
        : "/CTRLZONEBD-merged.mp4";
      if (video.getAttribute("src") === source) return;
      const position = video.currentTime;
      video.src = source;
      video.addEventListener("loadedmetadata", () => {
        if (position > 0) video.currentTime = position;
        void video.play().catch(() => {});
      }, { once: true });
    };
    new MutationObserver(syncVideoTheme).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    syncVideoTheme();
    void video.play().catch(() => {});
  }

}
