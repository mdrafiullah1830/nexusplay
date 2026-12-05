import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export interface SceneKeyframe {
  at: number;
  camera: [number, number, number];
  target: [number, number, number];
  rotation: number;
  faceplate: number;
  caps: number;
  rear: number;
  scale?: number;
}

export interface ProductSceneConfig {
  desktop: string;
  mobile: string;
  keyframes: SceneKeyframe[];
  classify: (name: string) => "faceplate" | "leftCap" | "rightCap" | "rearLeft" | "rearRight" | null;
  annotations?: { name: string; label: string; group: "faceplate" | "caps" | "rear"; offset: [number, number] }[];
}

type Movable = { object: THREE.Object3D; rest: THREE.Vector3; kind: NonNullable<ReturnType<ProductSceneConfig["classify"]>> };
type PartAnnotation = { object: THREE.Object3D; element: HTMLElement; group: "faceplate" | "caps" | "rear"; offset: [number, number] };

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const ease = (n: number) => n * n * (3 - 2 * n);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** One lazily loaded, persistent WebGL scene for a scroll driven product story. */
export class ProductScene {
  private readonly host: HTMLElement;
  private readonly canvasHost: HTMLElement;
  private readonly config: ProductSceneConfig;
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private model?: THREE.Group;
  private environment?: THREE.Texture;
  private scroll?: ScrollTrigger;
  private observer?: IntersectionObserver;
  private resize?: ResizeObserver;
  private frameId = 0;
  private progress = 0;
  private visible = false;
  private disposed = false;
  private loading = false;
  private movable: Movable[] = [];
  private annotations: PartAnnotation[] = [];
  private ratio = 1;
  private isMobile = false;
  private frameSamples: number[] = [];
  private renderSamples: number[] = [];
  private lastFrame = 0;
  private idleFrames = 0;

  constructor(host: HTMLElement, config: ProductSceneConfig) {
    this.host = host;
    this.canvasHost = host.querySelector<HTMLElement>("[data-scene-canvas]")!;
    this.config = config;
  }

  start(): void {
    if (this.reducedMotion || !webglAvailable()) {
      this.host.classList.add("wv4--fallback");
      this.host.dataset.sceneStatus = this.reducedMotion ? "reduced-motion" : "webgl-unavailable";
      return;
    }
    this.scroll = ScrollTrigger.create({
      trigger: this.host,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => this.setProgress(self.progress),
      onLeave: () => this.setProgress(1),
      onLeaveBack: () => this.setProgress(0),
    });
    this.setProgress(this.scroll.progress);
    this.observer = new IntersectionObserver((entries) => {
      this.visible = entries[0]?.isIntersecting ?? false;
      if (this.visible && !this.model && !this.loading) void this.load();
      if (this.visible) {
        this.idleFrames = 0;
        this.requestFrame();
      }
      else cancelAnimationFrame(this.frameId);
    }, { rootMargin: "300px 0px" });
    this.observer.observe(this.host);
    window.addEventListener("pagehide", this.destroy, { once: true });
  }

  private async load(): Promise<void> {
    this.loading = true;
    const loadStarted = performance.now();
    this.host.dataset.sceneStatus = "loading";
    const mobile = matchMedia("(max-width: 700px)").matches ||
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
    this.isMobile = mobile;
    const url = mobile ? this.config.mobile : this.config.desktop;
    let pendingRenderer: THREE.WebGLRenderer | undefined;
    let pendingEnvironment: THREE.Texture | undefined;
    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
      const renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true, powerPreference: "high-performance" });
      pendingRenderer = renderer;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.72;
      this.ratio = Math.min(window.devicePixelRatio || 1, mobile ? 1.35 : 1.75);
      renderer.setPixelRatio(this.ratio);
      this.host.dataset.renderPixelRatio = this.ratio.toFixed(2);
      this.canvasHost.append(renderer.domElement);
      renderer.domElement.setAttribute("aria-label", "Interactive 3D view of the Razer Wolverine V4 Pro controller");
      renderer.domElement.setAttribute("role", "img");

      const pmrem = new THREE.PMREMGenerator(renderer);
      const studio = new RoomEnvironment();
      const env = pmrem.fromScene(studio);
      pendingEnvironment = env.texture;
      scene.environment = env.texture;
      scene.environmentIntensity = 0.4;
      studio.dispose();
      pmrem.dispose();
      scene.add(new THREE.AmbientLight(0xffffff, 0.35));
      const key = new THREE.DirectionalLight(0xd7eee4, 1.6);
      key.position.set(-3, 5, 8);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x86caff, 0.7);
      rim.position.set(4, 2, -5);
      scene.add(rim);

      const gltf = await new GLTFLoader().loadAsync(url);
      if (this.disposed) {
        renderer.dispose();
        env.texture.dispose();
        renderer.domElement.remove();
        return;
      }
      const model = new THREE.Group();
      const rig = new THREE.Group();
      rig.rotation.x = Math.PI / 2; // Blender front (+Z) faces the WebGL camera.
      rig.add(gltf.scene);
      model.add(rig);
      scene.add(model);
      gltf.scene.traverse((object) => {
        // Blender's Boolean faceplate carries a second UV set that produces an
        // overbright normal response in WebGL. Keep its geometry and use a
        // calibrated PBR surface in the real-time renderer.
        if (object instanceof THREE.Mesh && object.name.startsWith("04_Magnetic_faceplate")) {
          const exported = object.material;
          object.material = new THREE.MeshStandardMaterial({
            color: 0x171c20, roughness: 0.62, metalness: 0.06, side: THREE.DoubleSide,
          });
          if (Array.isArray(exported)) exported.forEach((material) => material.dispose());
          else exported.dispose();
        }
        const kind = this.config.classify(object.name);
        if (kind) this.movable.push({ object, rest: object.position.clone(), kind });
      });
      const labelHost = this.host.querySelector<HTMLElement>("[data-part-labels]");
      for (const definition of this.config.annotations ?? []) {
        const object = gltf.scene.getObjectByName(definition.name);
        if (!object || !labelHost) continue;
        const element = document.createElement("span");
        element.className = "wv4-part-label";
        element.textContent = definition.label;
        element.setAttribute("aria-hidden", "true");
        labelHost.append(element);
        this.annotations.push({ object, element, group: definition.group, offset: definition.offset });
      }
      this.scene = scene;
      this.camera = camera;
      this.renderer = renderer;
      this.model = model;
      this.environment = env.texture;
      pendingRenderer = undefined;
      pendingEnvironment = undefined;
      this.resize = new ResizeObserver(() => this.resizeCanvas());
      this.resize.observe(this.canvasHost);
      this.resizeCanvas();
      this.applyProgress();
      renderer.render(scene, camera);
      this.host.classList.add("wv4--ready");
      this.host.dataset.sceneStatus = "ready";
      const resource = performance.getEntriesByName(new URL(url, location.href).href)[0] as PerformanceResourceTiming | undefined;
      this.host.dataset.assetBytes = String(resource?.encodedBodySize ?? 0);
      this.host.dataset.assetTransferMs = (resource?.duration ?? 0).toFixed(1);
      this.host.dataset.sceneReadyMs = (performance.now() - loadStarted).toFixed(1);
      this.requestFrame();
    } catch (error) {
      console.error("Wolverine 3D scene failed to load", error);
      this.host.classList.add("wv4--fallback");
      this.host.dataset.sceneStatus = "load-error";
      pendingEnvironment?.dispose();
      pendingRenderer?.dispose();
      pendingRenderer?.domElement.remove();
      this.renderer?.dispose();
    } finally {
      this.loading = false;
    }
  }

  private setProgress(value: number): void {
    this.progress = clamp(value, 0, 1);
    this.idleFrames = 0;
    this.host.style.setProperty("--wv4-progress", String(this.progress));
    const index = this.progress < 0.16 ? 0 : this.progress < 0.35 ? 1 :
      this.progress < 0.53 ? 2 : this.progress < 0.67 ? 3 :
      this.progress < 0.91 ? 4 : 5;
    this.host.querySelectorAll<HTMLElement>("[data-wv4-step]").forEach((step, i) => {
      step.classList.toggle("is-active", i === index);
      step.setAttribute("aria-hidden", String(i !== index));
    });
    this.applyProgress();
    this.requestFrame();
  }

  private applyProgress(): void {
    if (!this.model || !this.camera) return;
    const frames = this.config.keyframes;
    let i = 0;
    while (i < frames.length - 2 && this.progress > frames[i + 1].at) i++;
    const a = frames[i];
    const b = frames[i + 1];
    const t = ease(clamp((this.progress - a.at) / (b.at - a.at), 0, 1));
    const camera = this.camera;
    camera.position.set(...a.camera.map((n, axis) => lerp(n, b.camera[axis], t)) as [number, number, number]);
    camera.lookAt(...a.target.map((n, axis) => lerp(n, b.target[axis], t)) as [number, number, number]);
    this.model.rotation.y = lerp(a.rotation, b.rotation, t);
    this.model.position.set(this.isMobile ? 0 : 1.1, this.isMobile ? 0.52 : 0, 0);
    this.model.scale.setScalar(lerp(a.scale ?? 1, b.scale ?? 1, t) * (this.isMobile ? 0.52 : 1));
    const face = lerp(a.faceplate, b.faceplate, t);
    const caps = lerp(a.caps, b.caps, t);
    const rear = lerp(a.rear, b.rear, t);
    for (const part of this.movable) {
      part.object.position.copy(part.rest);
      if (part.kind === "faceplate") part.object.position.y += face * 0.75;
      if (part.kind === "leftCap" || part.kind === "rightCap") {
        part.object.position.y += caps * 0.8;
        part.object.position.x += caps * (part.kind === "leftCap" ? -0.24 : 0.24);
      }
      if (part.kind === "rearLeft" || part.kind === "rearRight") {
        part.object.position.y -= rear * 0.5;
        part.object.position.x += rear * (part.kind === "rearLeft" ? -0.2 : 0.2);
      }
    }
    if (this.annotations.length) {
      this.model.updateMatrixWorld(true);
      camera.updateMatrixWorld();
      const width = this.canvasHost.clientWidth;
      const height = this.canvasHost.clientHeight;
      const point = new THREE.Vector3();
      this.annotations.forEach((annotation, index) => {
        const amount = annotation.group === "faceplate" ? face : annotation.group === "caps" ? caps : rear;
        const facingGroup = annotation.group === "rear"
          ? this.progress >= 0.78 && this.progress <= 0.91
          : this.progress < 0.78;
        const visible = amount > 0.16 && facingGroup;
        annotation.element.classList.toggle("is-visible", visible);
        annotation.element.setAttribute("aria-hidden", String(!visible));
        if (!visible) return;
        if (matchMedia("(max-width: 850px)").matches) {
          annotation.element.style.left = index < 3 ? "16px" : "auto";
          annotation.element.style.right = index < 3 ? "auto" : "16px";
          annotation.element.style.top = `${94 + (index < 3 ? index : index - 3) * 35}px`;
          annotation.element.classList.toggle("is-right", index >= 3);
          return;
        }
        annotation.element.style.right = "auto";
        annotation.object.getWorldPosition(point).project(camera);
        if (point.z < -1 || point.z > 1) {
          annotation.element.classList.remove("is-visible");
          annotation.element.setAttribute("aria-hidden", "true");
          return;
        }
        const x = (point.x + 1) * width / 2 + annotation.offset[0];
        const y = (1 - point.y) * height / 2 + annotation.offset[1];
        annotation.element.style.left = `${clamp(x, width * 0.47, width - annotation.element.offsetWidth - 20)}px`;
        annotation.element.style.top = `${clamp(y, 100, height - 120)}px`;
      });
    }
  }

  private resizeCanvas(): void {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(1, this.canvasHost.clientWidth);
    const height = Math.max(1, this.canvasHost.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.applyProgress();
    this.idleFrames = 0;
    this.requestFrame();
  }

  private requestFrame(): void {
    if (!this.visible || !this.renderer || this.frameId || this.disposed) return;
    this.frameId = requestAnimationFrame(this.frame);
  }

  private frame = (now: number): void => {
    this.frameId = 0;
    if (!this.visible || !this.renderer || !this.scene || !this.camera) return;
    const renderStarted = performance.now();
    this.renderer.render(this.scene, this.camera);
    this.renderSamples.push(performance.now() - renderStarted);
    if (this.lastFrame) {
      const delta = now - this.lastFrame;
      this.frameSamples.push(delta);
      if (this.frameSamples.length >= 60) {
        const average = this.frameSamples.reduce((a, b) => a + b, 0) / this.frameSamples.length;
        const renderAverage = this.renderSamples.reduce((a, b) => a + b, 0) / this.renderSamples.length;
        this.host.dataset.averageFrameMs = average.toFixed(1);
        this.host.dataset.averageFrameFps = (1000 / average).toFixed(1);
        this.host.dataset.averageRenderCpuMs = renderAverage.toFixed(1);
        if (renderAverage > (this.isMobile ? 14 : 12) && this.ratio > 1) {
          this.ratio = Math.max(1, this.ratio - 0.2);
          this.renderer.setPixelRatio(this.ratio);
          this.host.dataset.renderPixelRatio = this.ratio.toFixed(2);
        }
        this.frameSamples.length = 0;
        this.renderSamples.length = 0;
      }
    }
    this.lastFrame = now;
    if (this.idleFrames++ < 60) this.requestFrame();
    else this.lastFrame = 0;
  };

  destroy = (): void => {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.scroll?.kill();
    this.observer?.disconnect();
    this.resize?.disconnect();
    this.model?.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        material.dispose();
      }
    });
    this.environment?.dispose();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
    this.annotations.forEach(({ element }) => element.remove());
    this.annotations.length = 0;
    window.removeEventListener("pagehide", this.destroy);
  };
}
