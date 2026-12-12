// ============================================================
// NEXUSPLAY — Shared building blocks for the 3D hardware showcase.
// ============================================================
import * as THREE from "three";
import { mulberry32 } from "./shapes";

export interface CameraSpec {
  /** Distance from the target at an aspect ratio of about 1.5. */
  distance: number;
  /** Camera elevation above the floor, in radians. */
  elevation: number;
  targetY: number;
  fov: number;
}

/** Everything the stage needs to know about one product model. */
export interface HardwareModel {
  readonly root: THREE.Group;
  /** Scene-level extras (floor trails, orbiting glyphs…). Not exploded, not yawed. */
  readonly environment: THREE.Group;
  /** Ordered targets for the controls and internals callouts. */
  readonly anchors: readonly THREE.Object3D[];
  readonly camera: CameraSpec;
  /** World-space height of the floor the product stands on. */
  readonly floorY: number;
  setExplode(amount: number): void;
  update(time: number, delta: number, explode: number): void;
}

export const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
export const smoothstep = (n: number): number => {
  const t = clamp01(n);
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

// ---------------------------------------------------------------
// Exploded-view rig
// ---------------------------------------------------------------
interface RigPart {
  object: THREE.Object3D;
  rest: THREE.Vector3;
  offset: THREE.Vector3;
  rotate?: THREE.Vector3;
  restRotation: THREE.Euler;
  delay: number;
}

/**
 * Remembers where each part rests and slides it along `offset` as the
 * explode amount rises. `delay` staggers parts so the layers peel apart
 * one after another instead of all at once.
 */
export class ExplodeRig {
  private readonly parts: RigPart[] = [];

  add(
    object: THREE.Object3D,
    offset: [number, number, number],
    options: { delay?: number; rotate?: [number, number, number] } = {},
  ): void {
    this.parts.push({
      object,
      rest: object.position.clone(),
      offset: new THREE.Vector3(...offset),
      rotate: options.rotate ? new THREE.Vector3(...options.rotate) : undefined,
      restRotation: object.rotation.clone(),
      delay: options.delay ?? 0,
    });
  }

  apply(amount: number): void {
    for (const part of this.parts) {
      const t = smoothstep((amount - part.delay) / Math.max(0.0001, 1 - part.delay));
      part.object.position.copy(part.rest).addScaledVector(part.offset, t);
      if (part.rotate) {
        part.object.rotation.set(
          part.restRotation.x + part.rotate.x * t,
          part.restRotation.y + part.rotate.y * t,
          part.restRotation.z + part.rotate.z * t,
        );
      }
    }
  }
}

// ---------------------------------------------------------------
// Materials
// ---------------------------------------------------------------
export function plasticMaterial(
  color: number,
  extra: Partial<THREE.MeshPhysicalMaterialParameters> = {},
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.2,
    roughness: 0.4,
    clearcoat: 0.85,
    clearcoatRoughness: 0.22,
    ...extra,
  });
}

export function metalMaterial(color: number, roughness = 0.3): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, metalness: 1, roughness });
}

export function rubberMaterial(color = 0x0b0d11): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.05, roughness: 0.82 });
}

/** Unlit, tone-mapping-proof colour: reads as a light source. */
export function glowMaterial(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: true, toneMapped: false });
}

export function additiveMaterial(color: number, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * A rainbow that flows along the UV.x axis of whatever geometry wears it.
 * Drive it by setting `material.uniforms.uTime.value` every frame.
 */
export function rgbFlowMaterial(options: { speed?: number; base?: number; span?: number } = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: options.speed ?? 0.22 },
      uBase: { value: options.base ?? 0 },
      uSpan: { value: options.span ?? 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uBase;
      uniform float uSpan;
      varying vec2 vUv;
      vec3 hsv2rgb(vec3 c) {
        vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
        return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
      }
      void main() {
        float h = fract(uBase + vUv.x * uSpan - uTime * uSpeed);
        gl_FragColor = vec4(hsv2rgb(vec3(h, 0.82, 1.0)) * 1.15, 1.0);
      }`,
  });
}

// ---------------------------------------------------------------
// Generated textures (cached, shared, disposed by the stage)
// ---------------------------------------------------------------
let haloCache: THREE.CanvasTexture | undefined;
let shadowCache: THREE.CanvasTexture | undefined;

function radialTexture(stops: Array<[number, string]>): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function haloTexture(): THREE.CanvasTexture {
  haloCache ??= radialTexture([
    [0, "rgba(255,255,255,1)"],
    [0.22, "rgba(255,255,255,0.38)"],
    [0.55, "rgba(255,255,255,0.07)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  return haloCache;
}

export function shadowTexture(): THREE.CanvasTexture {
  shadowCache ??= radialTexture([
    [0, "rgba(0,0,0,0.75)"],
    [0.5, "rgba(0,0,0,0.32)"],
    [1, "rgba(0,0,0,0)"],
  ]);
  return shadowCache;
}

export function disposeSharedTextures(): void {
  haloCache?.dispose();
  shadowCache?.dispose();
  haloCache = undefined;
  shadowCache = undefined;
}

export function haloSprite(color: number, size: number, opacity: number): THREE.Sprite {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTexture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sprite.scale.set(size, size, 1);
  return sprite;
}

/** A soft dark blob that sits under a product and sells the contact with the floor. */
export function contactShadow(width: number, depth: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.9 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/** Neon circuit-board traces painted onto a canvas. */
export function pcbTexture(accent: number, seed: number, width = 512, height = 512): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const ctx = canvas.getContext("2d");
  if (!ctx) return texture;

  const rnd = mulberry32(seed);
  const color = `#${new THREE.Color(accent).getHexString()}`;
  const cell = 32;
  ctx.fillStyle = "#06151c";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(255,255,255,0.035)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += cell) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const cols = Math.floor(width / cell);
  const rows = Math.floor(height / cell);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const traces = Math.round((width * height) / 5600);
  for (let i = 0; i < traces; i += 1) {
    let x = Math.floor(rnd() * cols) * cell + cell / 2;
    let y = Math.floor(rnd() * rows) * cell + cell / 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = 2 + Math.floor(rnd() * 3);
    for (let s = 0; s < steps; s += 1) {
      const run = (1 + Math.floor(rnd() * 4)) * cell * (rnd() < 0.5 ? -1 : 1);
      if (rnd() < 0.5) x = Math.max(cell / 2, Math.min(width - cell / 2, x + run));
      else y = Math.max(cell / 2, Math.min(height - cell / 2, y + run));
      ctx.lineTo(x, y);
    }
    ctx.globalAlpha = 0.35 + rnd() * 0.5;
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2 + rnd() * 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 4 + rnd() * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  texture.needsUpdate = true;
  return texture;
}

// ---------------------------------------------------------------
// Small geometry helpers
// ---------------------------------------------------------------
/** A cylinder whose axis runs along +Z (handy for shape-space modelling). */
export function cylinderZ(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  material: THREE.Material,
  segments = 40,
): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments, 1);
  geometry.rotateX(Math.PI / 2);
  return new THREE.Mesh(geometry, material);
}

export function disposeObject(root: THREE.Object3D): void {
  root.traverse((child) => {
    const item = child as THREE.Mesh;
    if ((item as THREE.InstancedMesh).isInstancedMesh) (item as THREE.InstancedMesh).dispose();
    item.geometry?.dispose();
    const material = item.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) material.forEach(disposeMaterial);
    else if (material) disposeMaterial(material);
  });
}

function disposeMaterial(material: THREE.Material): void {
  const map = (material as THREE.Material & { map?: THREE.Texture | null }).map;
  if (map && map !== haloCache && map !== shadowCache) map.dispose();
  material.dispose();
}
