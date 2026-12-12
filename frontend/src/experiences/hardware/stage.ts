// ============================================================
// NEXUSPLAY — WebGL stage for one hardware story.
// Owns the renderer, camera, lights and render loop. The renderer is
// created when the section nears the viewport and released when it
// leaves the observation margin; adjacent chapters may briefly overlap.
// ============================================================
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { disposeObject, haloTexture, lerp, type HardwareModel } from "./core";

export type HardwareKind = "controller" | "keyboard" | "mouse";

const ACCENT: Record<HardwareKind, number> = {
  controller: 0xff4a56,
  keyboard: 0x22d3ee,
  mouse: 0x47e8d7,
};

export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!context;
  } catch {
    return false;
  }
}

async function createModel(kind: HardwareKind): Promise<HardwareModel> {
  // Each model is its own chunk, so a visitor only downloads what they scroll to.
  if (kind === "controller") return new (await import("./controller")).ControllerModel();
  if (kind === "keyboard") return new (await import("./keyboard")).KeyboardModel();
  return new (await import("./mouse")).MouseModel();
}

export class HardwareStage {
  private readonly section: HTMLElement;
  private readonly host: HTMLElement;
  private readonly kind: HardwareKind;
  private readonly callouts: HTMLElement[];
  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private model?: HardwareModel;
  private environment?: THREE.Texture;
  private observer?: IntersectionObserver;
  private resizeObserver?: ResizeObserver;
  private frame = 0;
  private visible = false;
  private loading = false;
  private disposed = false;
  private lastTime = 0;
  private clock = 0;
  private explode = 0;
  private progress = 0;
  private smoothExplode = 0;
  private pointerX = 0;
  private pointerY = 0;
  private smoothX = 0;
  private smoothY = 0;
  private width = 1;
  private height = 1;
  private readonly projected = new THREE.Vector3();

  constructor(section: HTMLElement, kind: HardwareKind) {
    this.section = section;
    this.kind = kind;
    this.host = section.querySelector<HTMLElement>("[data-hardware-canvas]") as HTMLElement;
    this.callouts = [...section.querySelectorAll<HTMLElement>(".product-story__callout")];
  }

  start(): void {
    if (!this.host) return;
    this.section.dataset.sceneStatus = "pending";
    this.observer = new IntersectionObserver(
      (entries) => {
        this.visible = entries[0]?.isIntersecting ?? false;
        if (this.visible) {
          if (!this.renderer && !this.loading) void this.mount();
          else this.requestFrame();
        } else {
          cancelAnimationFrame(this.frame);
          this.frame = 0;
          // Give the GPU memory back once the section is well out of sight.
          if (this.renderer) { this.release(); this.section.dataset.sceneStatus = "pending"; }
        }
      },
      { rootMargin: "25% 0px" },
    );
    this.observer.observe(this.section);
    window.addEventListener("pointermove", this.onPointer, { passive: true });
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  /** `explode` is 0..1 (assembled → fully open); `progress` is the section's scroll progress. */
  setProgress(explode: number, progress: number): void {
    this.explode = explode;
    this.progress = progress;
  }

  private onPointer = (event: PointerEvent): void => {
    this.pointerX = (event.clientX / window.innerWidth) * 2 - 1;
    this.pointerY = (event.clientY / window.innerHeight) * 2 - 1;
  };

  private async mount(): Promise<void> {
    this.loading = true;
    try {
      const model = await createModel(this.kind);
      if (this.disposed || !this.visible) {
        disposeObject(model.root);
        disposeObject(model.environment);
        return;
      }
      const mobile = matchMedia("(max-width: 700px)").matches;
      const renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true, powerPreference: "high-performance" });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.domElement.setAttribute("aria-hidden", "true");
      this.host.append(renderer.domElement);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const studio = new RoomEnvironment();
      const env = pmrem.fromScene(studio, 0.04);
      scene.environment = env.texture;
      scene.environmentIntensity = 0.55;
      studio.dispose();
      pmrem.dispose();

      const accent = ACCENT[this.kind];
      scene.add(new THREE.AmbientLight(0xffffff, 0.3));
      const key = new THREE.DirectionalLight(0xffffff, 2.1);
      key.position.set(-5, 9, 7);
      const rim = new THREE.DirectionalLight(0xc7d7ee, 2.2);
      rim.position.set(7, 3, -8);
      const fill = new THREE.PointLight(accent, 8, 30, 1.6);
      fill.position.set(0, 2.5, 6);
      scene.add(key, rim, fill);

      // A pool of coloured light on the floor under the product.
      const poolPlane = new THREE.Mesh(
        new THREE.CircleGeometry(7.5, 64),
        new THREE.MeshBasicMaterial({ map: haloTexture(), color: accent, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      );
      poolPlane.rotation.x = -Math.PI / 2;
      poolPlane.position.y = model.floorY - 0.01;

      scene.add(poolPlane, model.environment, model.root);

      this.smoothExplode = this.explode;
      this.renderer = renderer;
      this.scene = scene;
      this.camera = new THREE.PerspectiveCamera(model.camera.fov, 1, 0.1, 120);
      this.model = model;
      this.environment = env.texture;

      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.host);
      this.resize();
      this.section.classList.add("product-story--3d");
      this.section.dataset.sceneStatus = "ready";
      if (this.visible) this.requestFrame();
    } catch (error) {
      // Any failure leaves the original 2D illustration in place.
      this.section.dataset.sceneStatus = "failed";
      console.warn("[hardware-stage]", error);
    } finally {
      this.loading = false;
    }
  }

  private resize(): void {
    if (!this.renderer || !this.camera) return;
    const rect = this.host.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width));
    this.height = Math.max(1, Math.round(rect.height));
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  private onVisibility = (): void => {
    if (document.hidden) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.lastTime = 0;
    } else this.requestFrame();
  };

  private requestFrame(): void {
    if (document.hidden || this.frame || !this.visible || !this.renderer) return;
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    this.frame = 0;
    if (!this.renderer || !this.scene || !this.camera || !this.model || !this.visible) return;
    const delta = Math.min(0.05, this.lastTime ? (now - this.lastTime) / 1000 : 0.016);
    this.lastTime = now;
    this.clock += delta;

    // Ease toward the scroll value so the motion stays silky even on a coarse wheel.
    this.smoothExplode += (this.explode - this.smoothExplode) * (1 - Math.exp(-delta * 9));
    this.smoothX += (this.pointerX - this.smoothX) * (1 - Math.exp(-delta * 4));
    this.smoothY += (this.pointerY - this.smoothY) * (1 - Math.exp(-delta * 4));

    this.model.setExplode(this.smoothExplode);
    this.model.update(this.clock, delta, this.smoothExplode);

    // Camera: a slow orbit that widens and lifts as the product opens up.
    const spec = this.model.camera;
    const aspect = this.camera.aspect;
    const fit = Math.max(1, 1.1 / Math.max(0.45, aspect));
    const open = this.smoothExplode;
    const yaw = this.smoothX * 0.055 - open * 0.22 + (this.progress - 0.5) * 0.65;
    const elevation = spec.elevation - open * 0.26 - this.smoothY * 0.035;
    const distance = spec.distance * fit * lerp(1, this.kind === "keyboard" ? 1.12 : 1.22, open);
    this.camera.position.set(
      Math.sin(yaw) * Math.cos(elevation) * distance,
      spec.targetY + Math.sin(elevation) * distance,
      Math.cos(yaw) * Math.cos(elevation) * distance,
    );
    this.camera.lookAt(0, spec.targetY + open * 0.6, 0);

    this.renderer.render(this.scene, this.camera);
    this.placeCallouts();
    this.requestFrame();
  };

  /** Keep label slots separate even when two projected parts overlap. */
  private placeCallouts(): void {
    if (!this.model || !this.camera) return;
    if (this.explode < .2) return;
    const first = this.progress >= .49 ? 3 : 0;
    const inset = Math.min(12, this.width * .03);
    const labelWidth = Math.min(124, this.width * .37);
    this.callouts.forEach((callout, i) => {
      if (i < first || i >= first + 3) return;
      const anchor = this.model?.anchors[i];
      if (!anchor) return;
      anchor.getWorldPosition(this.projected);
      this.projected.project(this.camera as THREE.PerspectiveCamera);
      const x = (this.projected.x * 0.5 + 0.5) * this.width;
      const y = (-this.projected.y * 0.5 + 0.5) * this.height;
      // A fixed side prevents labels jumping across the model as the camera orbits.
      const right = (this.kind === "keyboard" ? [1, 3, 5] : [1, 2, 4]).includes(i);
      const edge = right ? this.width - inset - labelWidth : inset + labelWidth;
      const row = this.height * [.12, .48, .86][i - first];
      const dx = x - edge;
      const dy = y - row;
      callout.style.cssText = `left:${right ? edge : inset}px;top:${row}px;width:${labelWidth}px;--start:${right ? 0 : 100}%;--length:${Math.hypot(dx, dy).toFixed(1)}px;--angle:${Math.atan2(dy, dx).toFixed(3)}rad`;
    });
  }

  /** Release GPU resources but keep the section watchable, so it can mount again. */
  private release(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    if (this.model) {
      disposeObject(this.model.root);
      disposeObject(this.model.environment);
    }
    this.scene?.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && mesh.parent === this.scene) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    });
    this.environment?.dispose();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer?.domElement.remove();
    this.renderer = undefined;
    this.scene = undefined;
    this.camera = undefined;
    this.model = undefined;
    this.environment = undefined;
    this.lastTime = 0;
    this.section.classList.remove("product-story--3d");
    delete this.section.dataset.sceneStatus;
  }

  destroy = (): void => {
    this.disposed = true;
    this.observer?.disconnect();
    window.removeEventListener("pointermove", this.onPointer);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.release();
  };
}
