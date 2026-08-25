/**
 * Starfield.ts — GPU point-sprite stars on a sky dome shell.
 *
 * One draw call, zero CPU work per frame beyond advancing a time uniform.
 * Twinkle runs entirely in the vertex shader (per-star phase/speed), falloff
 * in the fragment shader. Additive blending, depth-write off — bloom-friendly.
 *
 * Contract:
 *  - update(dt): advances the twinkle clock. Allocation-free.
 *  - Static geometry; safe to leave culled (real bounding volume).
 *  - Shell radius MUST be < camera.far (recommend far >= radius * 1.2).
 *  - Call setPixelRatio(renderer.getPixelRatio()) on resize for crisp dots.
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';
import { gauss, mulberry32 } from './shared';

export interface StarfieldParams {
  /** Star count. Default 900. */
  count?: number;
  /** Dome-shell radius. Default 380. */
  radius?: number;
  /** Minimum altitude fraction above horizon (0 = horizon itself). Default 0.04. */
  minAltitude?: number;
  /** Base dot size range in px @ pixelRatio 1. Defaults 0.9 / 2.4. */
  sizeMin?: number;
  sizeMax?: number;
  /** Cool majority tint. Default '#cfe0ff'. */
  color?: THREE.ColorRepresentation;
  /** Warm minority tint. Default '#ffe6c8'. */
  warmColor?: THREE.ColorRepresentation;
  /** Fraction of warm-tinted stars. Default 0.22. */
  warmFraction?: number;
  /** Twinkle amount 0..1. Default 0.55. */
  twinkleAmount?: number;
  /** Overall brightness multiplier. Default 1. */
  brightness?: number;
  /** Deterministic layout seed. Default 11. */
  seed?: number;
}

const VERT = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute float aWarm;
uniform float uTime;
uniform float uTwinkle;
uniform float uPixelRatio;
varying float vAlpha;
varying float vWarm;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.55 + 0.45 * sin(uTime * aSpeed + aPhase);
  vAlpha = mix(1.0, tw, uTwinkle);
  vWarm = aWarm;
  gl_PointSize = aSize * uPixelRatio;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uCool;
uniform vec3 uWarmCol;
uniform float uBrightness;
varying float vAlpha;
varying float vWarm;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.14, d) * vAlpha * uBrightness;
  if (a < 0.003) discard;
  vec3 col = mix(uCool, uWarmCol, vWarm);
  gl_FragColor = vec4(col * a, a);
}
`;

export class Starfield implements FXPrimitive {
  readonly object: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms: Record<string, THREE.IUniform>;

  constructor(params: StarfieldParams = {}) {
    const count = params.count ?? 900;
    const radius = params.radius ?? 380;
    const minAlt = params.minAltitude ?? 0.04;
    const sizeMin = params.sizeMin ?? 0.9;
    const sizeMax = params.sizeMax ?? 2.4;
    const rng = mulberry32(params.seed ?? 11);

    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const warms = new Float32Array(count);

    const dir = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      // Rejection-sample a direction above the horizon band.
      for (let tries = 0; ; tries++) {
        dir.set(gauss(rng), gauss(rng), gauss(rng));
        if (dir.lengthSq() > 1e-6) dir.normalize();
        if (dir.y >= minAlt || tries >= 16) break;
      }
      const r = radius * (0.92 + 0.08 * rng());
      positions[i * 3] = dir.x * r;
      positions[i * 3 + 1] = dir.y * r;
      positions[i * 3 + 2] = dir.z * r;
      sizes[i] = sizeMin + (sizeMax - sizeMin) * Math.pow(rng(), 1.8);
      phases[i] = rng() * Math.PI * 2;
      speeds[i] = 0.4 + rng() * 2.2;
      warms[i] = rng() < (params.warmFraction ?? 0.22) ? 1 : 0;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geometry.setAttribute('aWarm', new THREE.BufferAttribute(warms, 1));

    this.uniforms = {
      uTime: { value: 0 },
      uTwinkle: { value: params.twinkleAmount ?? 0.55 },
      uPixelRatio: { value: 1 },
      uCool: { value: new THREE.Color(params.color ?? '#cfe0ff') },
      uWarmCol: { value: new THREE.Color(params.warmColor ?? '#ffe6c8') },
      uBrightness: { value: params.brightness ?? 1 },
    };

    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    this.object = new THREE.Points(geometry, material);
  }

  /** Match to renderer.getPixelRatio() so dot sizes stay crisp on HiDPI. */
  setPixelRatio(ratio: number): void {
    this.uniforms.uPixelRatio.value = ratio;
  }

  update(dt: number): void {
    this.uniforms.uTime.value += dt;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
