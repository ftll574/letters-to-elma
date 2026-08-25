/**
 * AuroraRibbon.ts — aurora curtains: merged vertex-displaced ribbon planes
 * driven by scrolling simplex noise, additive-blended over the night sky.
 *
 * All ribbons are merged into ONE BufferGeometry (per-ribbon `aSeed`
 * attribute) so the whole aurora is a single draw call. Vertical striations
 * ("rays") come from a second noise channel sampled at curtain frequency;
 * horizontal shear grows with uv.y so rays converge toward the zenith like
 * the real thing.
 *
 * Contract:
 *  - update(dt): advances the scroll clock. Allocation-free.
 *  - Shader displaces vertices => frustumCulled stays false.
 *  - Place behind the walk path (object.position.z << 0), base at object's
 *    origin; ribbons rise +Y from there. Keep within camera.far.
 *  - Additive + HDR intensity headroom: raise `intensity` for bloom pickup.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FXPrimitive } from './shared';
import { GLSL_SNOISE_2D } from './shared';

export interface AuroraRibbonParams {
  /** Number of stacked curtains. Default 4. */
  ribbons?: number;
  /** Curtain width (world units). Default 260. */
  width?: number;
  /** Curtain height. Default 95. */
  height?: number;
  /** Z spacing between curtains. Default 16. */
  gapZ?: number;
  /** Deterministic phase seed. Default 3. */
  seed?: number;
  /** Ramp bottom (bright green). Default '#46ffb0'. */
  colorLow?: THREE.ColorRepresentation;
  /** Ramp middle (teal). Default '#2fd6c9'. */
  colorMid?: THREE.ColorRepresentation;
  /** Ramp top (violet fringe). Default '#8a63ff'. */
  colorHigh?: THREE.ColorRepresentation;
  /** Main fold scroll speed. Default 0.03. */
  speed?: number;
  /** Ray-striation drift speed. Default 0.05. */
  raySpeed?: number;
  /** Big-fold noise frequency along X. Default 0.012. */
  waveScale?: number;
  /** Striation frequency along X. Default 0.075. */
  rayScale?: number;
  /** Z displacement amplitude. Default 13. */
  amplitude?: number;
  /** Horizontal shear amplitude at the top edge. Default 26. */
  fold?: number;
  /** Base opacity 0..1. Default 0.85. */
  opacity?: number;
  /** Brightness multiplier (HDR headroom for bloom). Default 1.25. */
  intensity?: number;
}

const VERT = /* glsl */ `
attribute float aSeed;
uniform float uTime;
uniform float uSpeed;
uniform float uRaySpeed;
uniform float uWaveScale;
uniform float uRayScale;
uniform float uAmplitude;
uniform float uFold;
varying float vH;
varying float vRay;
${GLSL_SNOISE_2D}
void main(){
  vec3 p = position;
  float n = snoise2(vec2(position.x * uWaveScale + uTime * uSpeed + aSeed,
                         position.y * 0.004 + aSeed * 0.37));
  float swayN = snoise2(vec2(position.x * uRayScale - uTime * uRaySpeed, aSeed * 3.7));
  p.z += n * uAmplitude;
  p.x += swayN * uFold * (uv.y * uv.y);
  p.y += n * 3.0;
  vH = uv.y;
  vRay = swayN;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uLow;
uniform vec3 uMid;
uniform vec3 uHigh;
uniform float uOpacity;
uniform float uIntensity;
varying float vH;
varying float vRay;
void main(){
  // Envelope: transparent right at the base, hot lower third, fading crown.
  float env = smoothstep(0.02, 0.22, vH) * (1.0 - smoothstep(0.5, 1.0, vH));
  float ray = smoothstep(-0.35, 0.85, vRay);
  float a = env * (0.30 + 0.70 * ray) * uOpacity;
  vec3 col = mix(uLow, uMid, smoothstep(0.08, 0.55, vH));
  col = mix(col, uHigh, smoothstep(0.55, 0.98, vH));
  // Hot bottom edge of the curtain.
  float rim = smoothstep(0.06, 0.0, vH);
  col += uLow * rim * 0.8;
  a += rim * 0.35 * uOpacity;
  gl_FragColor = vec4(col * (a * uIntensity), a);
}
`;

export class AuroraRibbon implements FXPrimitive {
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  private timeUniform: THREE.IUniform;

  constructor(params: AuroraRibbonParams = {}) {
    const ribbons = Math.max(1, params.ribbons ?? 4);
    const width = params.width ?? 260;
    const height = params.height ?? 95;
    const gapZ = params.gapZ ?? 16;

    const pieces: THREE.PlaneGeometry[] = [];
    for (let r = 0; r < ribbons; r++) {
      const g = new THREE.PlaneGeometry(width, height, 140, 10);
      g.translate(0, height / 2, -r * gapZ); // base at y=0, stack backwards
      const seeds = new Float32Array(g.attributes.position.count).fill(
        r * 1.618 + (params.seed ?? 3) * 7.31,
      );
      g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
      pieces.push(g);
    }
    // mergeGeometries throws on mismatched inputs; result owns copied data.
    const merged = mergeGeometries(pieces, false);
    for (const p of pieces) p.dispose();
    // Normal attribute is unused by the shader; drop it to save bandwidth.
    merged.deleteAttribute('normal');

    this.timeUniform = { value: 0 };
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.timeUniform,
        uSpeed: { value: params.speed ?? 0.03 },
        uRaySpeed: { value: params.raySpeed ?? 0.05 },
        uWaveScale: { value: params.waveScale ?? 0.012 },
        uRayScale: { value: params.rayScale ?? 0.075 },
        uAmplitude: { value: params.amplitude ?? 13 },
        uFold: { value: params.fold ?? 26 },
        uLow: { value: new THREE.Color(params.colorLow ?? '#46ffb0') },
        uMid: { value: new THREE.Color(params.colorMid ?? '#2fd6c9') },
        uHigh: { value: new THREE.Color(params.colorHigh ?? '#8a63ff') },
        uOpacity: { value: params.opacity ?? 0.85 },
        uIntensity: { value: params.intensity ?? 1.25 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    this.object = new THREE.Mesh(merged, material);
    this.object.frustumCulled = false;
  }

  update(dt: number): void {
    this.timeUniform.value += dt;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
