// ============================================================
// NEXUSPLAY — Signal / Precision homepage
// Homepage media.
// ============================================================

export async function initHomePage(): Promise<void> {
  const video = document.querySelector<HTMLVideoElement>("#hero-video");
  const playButton = document.querySelector<HTMLButtonElement>("#hero-video-play");
  const muteButton = document.querySelector<HTMLButtonElement>("#hero-video-mute");
  if (video && playButton && muteButton) {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncControls = () => {
      playButton.textContent = video.paused ? "Play" : "Pause";
      playButton.setAttribute("aria-label", video.paused ? "Play video" : "Pause video");
      muteButton.textContent = video.muted ? "Unmute" : "Mute";
      muteButton.setAttribute("aria-label", video.muted ? "Unmute video" : "Mute video");
    };
    const respectMotion = () => {
      if (reducedMotion.matches) {
        video.autoplay = false;
        video.pause();
      }
      syncControls();
    };
    video.addEventListener("play", syncControls);
    video.addEventListener("pause", syncControls);
    video.addEventListener("volumechange", syncControls);
    reducedMotion.addEventListener("change", respectMotion);
    playButton.addEventListener("click", () => {
      if (video.paused) void video.play();
      else video.pause();
    });
    muteButton.addEventListener("click", () => { video.muted = !video.muted; });
    respectMotion();
  }

}
