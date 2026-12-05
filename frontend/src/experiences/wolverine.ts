import "../styles/_wolverine-experience.scss";
import { ProductScene, type ProductSceneConfig } from "./productScene";

const steps = [
  ["01 / REVEAL", "Control, sculpted", "An original real-time 3D study of the Wolverine V4 Pro's exterior."],
  ["02 / ORBIT", "Every angle matters", "Follow the controller through a complete, scroll-driven rotation."],
  ["03 / DETAIL", "Precision at your fingertips", "Inspect the swappable thumbstick caps and front controls up close."],
  ["04 / FACEPLATE", "Change the face", "The documented magnetic faceplate lifts clear of the controller."],
  ["05 / COMPONENTS", "Built to adapt", "The thumbstick caps separate, then the view turns to the four removable rear buttons."],
  ["06 / REASSEMBLY", "Ready to play", "Every part returns to its assembled position as you scroll onward."],
] as const;

const config: ProductSceneConfig = {
  desktop: "/models/wolverine-v4-pro/wolverine-v4-pro.glb",
  mobile: "/models/wolverine-v4-pro/wolverine-v4-pro-mobile.glb",
  annotations: [
    { name: "04_Magnetic_faceplate", label: "Magnetic faceplate", group: "faceplate", offset: [100, -86] },
    { name: "13_Left_removable_thumbstick_cap", label: "Left thumbstick cap", group: "caps", offset: [-82, -60] },
    { name: "13_Right_removable_thumbstick_cap", label: "Right thumbstick cap", group: "caps", offset: [82, -60] },
    { name: "70_L_M3_removable_rear_button", label: "Rear button M3", group: "rear", offset: [-90, -78] },
    { name: "70_L_M4_removable_rear_button", label: "Rear button M4", group: "rear", offset: [-55, -5] },
    { name: "70_R_M5_removable_rear_button", label: "Rear button M5", group: "rear", offset: [90, -75] },
    { name: "70_R_M6_removable_rear_button", label: "Rear button M6", group: "rear", offset: [100, -5] },
  ],
  classify: (name) => {
    if (/Magnetic_faceplate|Faceplate_border/.test(name)) return "faceplate";
    if (/Left_(?:removable_thumbstick_cap|cap_lip|cap_concave_center|rim_texture)/.test(name)) return "leftCap";
    if (/Right_(?:removable_thumbstick_cap|cap_lip|cap_concave_center|rim_texture)/.test(name)) return "rightCap";
    if (/70_L_.*removable_rear_button/.test(name)) return "rearLeft";
    if (/70_R_.*removable_rear_button/.test(name)) return "rearRight";
    return null;
  },
  keyframes: [
    { at: 0, camera: [0, 0.1, 8.5], target: [0, 0, 0], rotation: -0.18, faceplate: 0, caps: 0, rear: 0, scale: 0.88 },
    { at: 0.16, camera: [0, 0.1, 6.6], target: [0, 0, 0], rotation: 0, faceplate: 0, caps: 0, rear: 0 },
    { at: 0.35, camera: [0, 0.1, 7], target: [0, 0, 0], rotation: Math.PI * 2, faceplate: 0, caps: 0, rear: 0 },
    { at: 0.53, camera: [-1.35, 0.52, 4.25], target: [-0.68, 0.25, 0], rotation: Math.PI * 2 - 0.22, faceplate: 0, caps: 0, rear: 0, scale: 1.02 },
    { at: 0.67, camera: [0.7, 0.45, 6.6], target: [0, 0, 0], rotation: Math.PI * 2 + 0.27, faceplate: 1, caps: 0, rear: 0 },
    { at: 0.84, camera: [0.6, 0.44, 7.1], target: [0, 0, 0], rotation: Math.PI * 3, faceplate: 1, caps: 1, rear: 1 },
    { at: 0.96, camera: [0, 0.1, 6.7], target: [0, 0, 0], rotation: Math.PI * 2, faceplate: 0, caps: 0, rear: 0 },
    { at: 1, camera: [0, 0.1, 6.7], target: [0, 0, 0], rotation: Math.PI * 2, faceplate: 0, caps: 0, rear: 0 },
  ],
};

export function mountWolverineExperience(placeholder: HTMLElement): void {
  placeholder.outerHTML = `
    <section class="wv4-experience" id="wolverine-experience" aria-label="Wolverine V4 Pro interactive 3D experience">
      <div class="wv4-stage">
        <div class="wv4-stage__background" aria-hidden="true"></div>
        <div class="wv4-stage__model" data-scene-canvas></div>
        <img class="wv4-stage__poster" src="/models/wolverine-v4-pro/poster.png" alt="Original 3D rendering of the Wolverine V4 Pro controller" loading="lazy" />
        <div class="wv4-stage__part-labels" data-part-labels aria-label="Separated component names"></div>
        <div class="wv4-stage__topline"><span>CTRLZONEBD / PRODUCT LAB</span><span>RAZER WOLVERINE V4 PRO</span></div>
        <div class="wv4-stage__copy">
          ${steps.map(([eyebrow, title, body], i) => `<div class="wv4-stage__step ${i === 0 ? "is-active" : ""}" data-wv4-step aria-hidden="${i !== 0}"><span class="wv4-stage__eyebrow">${eyebrow}</span><h2>${title}</h2><p>${body}</p></div>`).join("")}
        </div>
        <div class="wv4-stage__bottomline"><span>SCROLL TO EXPLORE</span><div class="wv4-stage__progress"><span></span></div><a href="#product-purchase">GO TO PRODUCT DETAILS ↗</a></div>
      </div>
    </section>`;
  const element = document.getElementById("wolverine-experience");
  if (!element) return;
  new ProductScene(element, config).start();
}
