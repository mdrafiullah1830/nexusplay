// ============================================================
// NEXUSPLAY — Pure geometry helpers for the 3D hardware showcase.
// No three.js import on purpose: everything here is plain maths so the
// outlines, key layout and mouse surface can be unit-checked in isolation.
// ============================================================

/** The subset of THREE.Path / THREE.Shape we draw with. */
export interface PathLike {
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): unknown;
  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): unknown;
}

/**
 * Top-down gamepad silhouette. x runs left → right, y runs from the player
 * (negative, the grips) to the far edge (positive, the triggers).
 * The path starts and ends on the same point, so it is already closed.
 */
export function traceControllerOutline(path: PathLike): void {
  path.moveTo(-1.9, 1.5);
  path.quadraticCurveTo(0, 1.82, 1.9, 1.5);
  path.bezierCurveTo(2.9, 1.45, 3.4, 0.6, 3.15, -0.6);
  path.bezierCurveTo(3.0, -1.8, 2.7, -2.5, 2.1, -2.45);
  path.bezierCurveTo(1.6, -2.4, 1.4, -1.5, 0.9, -1.05);
  path.quadraticCurveTo(0, -0.8, -0.9, -1.05);
  path.bezierCurveTo(-1.4, -1.5, -1.6, -2.4, -2.1, -2.45);
  path.bezierCurveTo(-2.7, -2.5, -3.0, -1.8, -3.15, -0.6);
  path.bezierCurveTo(-3.4, 0.6, -2.9, 1.45, -1.9, 1.5);
}

// ---------------------------------------------------------------
// Keyboard — a tenkeyless (87 key) ANSI layout in key-pitch units.
// Positive numbers are keys, negative numbers are gaps.
// ---------------------------------------------------------------
export interface KeySpec {
  /** Centre of the key, in key units, with the whole board centred on 0. */
  x: number;
  z: number;
  /** Width in key units (1 = a standard alphanumeric key). */
  w: number;
  row: number;
}

const KEY_ROWS: number[][] = [
  [1, -1, 1, 1, 1, 1, -0.5, 1, 1, 1, 1, -0.5, 1, 1, 1, 1, -0.25, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, -0.25, 1, 1, 1],
  [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, -0.25, 1, 1, 1],
  [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25, -3.25],
  [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75, -1.25, 1, -1],
  [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25, -0.25, 1, 1, 1],
];

/** Row centres along z (the function row sits a little apart, like the real thing). */
const ROW_Z = [0, 1.5, 2.5, 3.5, 4.5, 5.5];

export interface KeyboardLayout {
  keys: KeySpec[];
  /** Overall key field size in key units. */
  width: number;
  depth: number;
}

export function keyboardLayout(): KeyboardLayout {
  const keys: KeySpec[] = [];
  let width = 0;
  KEY_ROWS.forEach((row, rowIndex) => {
    let cursor = 0;
    for (const entry of row) {
      if (entry < 0) {
        cursor += -entry;
        continue;
      }
      keys.push({ x: cursor + entry / 2, z: ROW_Z[rowIndex], w: entry, row: rowIndex });
      cursor += entry;
    }
    width = Math.max(width, cursor);
  });
  const depth = ROW_Z[ROW_Z.length - 1] + 1;
  const cx = width / 2;
  const cz = (ROW_Z[0] + ROW_Z[ROW_Z.length - 1]) / 2;
  for (const key of keys) {
    key.x -= cx;
    key.z -= cz;
  }
  return { keys, width, depth };
}

// ---------------------------------------------------------------
// Mouse — an ergonomic shell sculpted from a unit hemisphere.
// Input is a point on the unit sphere with y >= 0 and z = -1 at the
// nose, z = +1 at the palm rest. Output is in "mouse units".
// ---------------------------------------------------------------
export const MOUSE_HALF_WIDTH = 1.0;
export const MOUSE_HALF_LENGTH = 1.75;
export const MOUSE_HEIGHT = 0.92;

export function mouseSurface(x: number, y: number, z: number): [number, number, number] {
  const t = (z + 1) / 2; // 0 at the nose, 1 at the palm rest
  const widthK = 0.82 + 0.28 * Math.pow(Math.max(0, t), 0.9); // narrow nose, fuller palm
  const hump = 0.62 + 0.38 * Math.sin(Math.PI * Math.pow(Math.max(0, Math.min(1, t)), 1.4));
  const h = y >= 0 ? y : y * 0.1;
  return [x * MOUSE_HALF_WIDTH * widthK, h * MOUSE_HEIGHT * hump, z * MOUSE_HALF_LENGTH];
}

/**
 * A point on a click-button patch. u is -1..1 across the local width of the
 * shell, v is -1 (nose) .. 1 (palm). `lift` pushes the patch just off the shell.
 */
export function mouseButtonPoint(u: number, v: number, lift = 1.012): [number, number, number] {
  const sx = u * Math.sqrt(Math.max(0, 1 - v * v));
  const sy = Math.sqrt(Math.max(0, 1 - sx * sx - v * v));
  return mouseSurface(sx * lift, sy * lift, v * lift);
}

/** Footprint of the shell at the desk, as [x, z] pairs. */
export function mouseOutline(segments = 96, scale = 1): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  for (let i = 0; i < segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    const [x, , z] = mouseSurface(Math.cos(a), 0, Math.sin(a));
    points.push([x * scale, z * scale]);
  }
  return points;
}

/** Tiny deterministic PRNG so generated textures look the same on every load. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
