/**
 * shared.ts — internal helpers for the FX primitive library (src/world/fx).
 *
 * Everything here is theme-agnostic: colors, counts and scales are always
 * supplied by the caller through params objects. Chapter-specific art values
 * live only in ColorScript.ts.
 *
 * update(dt) contract shared by every FX primitive:
 *  - `dt` is delta time in seconds, already clamped by the engine loop (<= 0.1).
 *  - Implementations must not allocate inside update() and must tolerate
 *    skipped frames.
 *  - Animation time accumulates internally from `dt`; nothing reads wall clock.
 *  - After dispose() the primitive must not be updated again.
 */
import * as THREE from 'three';

/** Contract implemented by every FX primitive in src/world/fx. */
export interface FXPrimitive {
  /** Root object to add to a scene graph. */
  readonly object: THREE.Object3D;
  /** Advance simulation by dt seconds. Allocation-free. */
  update(dt: number): void;
  /** Release GPU resources owned by this primitive. Remove from scene first. */
  dispose(): void;
}

/** Seeded pseudo-random generator function. */
export type Rng = () => number;

/**
 * Deterministic PRNG (mulberry32). Chapters pass a fixed seed so the world
 * renders identically across reloads and machines.
 */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** rng() mapped into [min, max). */
export function range(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min);
}

/** Standard-normal sample via Box–Muller (for spherical distributions). */
export function gauss(rng: Rng): number {
  const u = Math.max(rng(), 1e-9);
  const v = Math.max(rng(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Ashima Arts / Stefan Gustavson 2D simplex noise (MIT licence).
 * Renamed `snoise2` / `fx_permute` to avoid collisions when several fx
 * shaders are concatenated by bundlers.
 */
export const GLSL_SNOISE_2D = /* glsl */ `
vec3 fx_permute(vec3 x){ return mod(((x*34.0)+1.0)*x, 289.0); }
float snoise2(vec2 v){
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = fx_permute(fx_permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
  m = m*m; m = m*m;
  vec3 x = 2.0*fract(p*C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314*(a0*a0 + h*h);
  vec3 g;
  g.x  = a0.x*x0.x + h.x*x0.y;
  g.yz = a0.yz*x12.xz + h.yz*x12.yw;
  return 130.0 * dot(m, g);
}
`;

/**
 * Camera-follow volume helpers: `fxWrap` folds a drifting local coordinate
 * back into a [-half, +half) box, `fxEdgeFade` fades particles out near the
 * box walls so wrapping never pops visibly.
 */
export const GLSL_WRAP_CHUNK = /* glsl */ `
vec3 fxWrap(vec3 p, vec3 box){ return mod(p + box*0.5, box) - box*0.5; }
float fxEdgeFade(vec3 rel, vec3 halfBox, vec3 soft){
  vec3 d = vec3(1.0) - smoothstep(halfBox - soft, halfBox, abs(rel));
  return d.x*d.y*d.z;
}
`;

/** Cheap 2D hash for sparkle cells (used by WaterPlane star glitter). */
export const GLSL_HASH_2D = /* glsl */ `
float fxHash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
`;

let radialTexture: THREE.CanvasTexture | null = null;

/**
 * Shared soft radial-gradient sprite texture, procedurally generated once on
 * first use. Used by LanternPoint / FireflyField-style sprites. Library-owned:
 * callers must NOT dispose it.
 */
export function getRadialGlowTexture(): THREE.CanvasTexture {
  if (radialTexture) return radialTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  radialTexture = new THREE.CanvasTexture(canvas);
  radialTexture.colorSpace = THREE.SRGBColorSpace;
  return radialTexture;
}

/**
 * HDR-leaning emissive colour (components may exceed 1.0) so UnrealBloom's
 * threshold picks it up while ordinary colours stay below it.
 * Values are written in the linear working space on purpose.
 */
export function hdrColor(r: number, g: number, b: number): THREE.Color {
  const c = new THREE.Color();
  c.setRGB(r, g, b);
  return c;
}
