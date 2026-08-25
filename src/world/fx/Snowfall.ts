/**
 * Snowfall.ts — camera-following snowflakes (GPU points, one draw call).
 *
 * All motion happens in the vertex shader: per-flake fall speed, sinusoidal
 * sway, wind drift, and wrap-around inside a volume box that tracks the
 * camera. Soft round sprites fade near the box walls so wrapping never pops.
 *
 * Contract:
 *  - update(dt): advances the clock, refreshes volume centre from
 *    `followTarget` (if set) or `center`. Allocation-free.
 *  - frustumCulled false (shader-displaced).
 *  - Call setPixelRatio(renderer.getPixelRatio()) on resize.
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';
import { GLSL_WRAP_CHUNK, mulberry32 } from './shared';

export interface SnowfallParams {
  /** Flake count. Default 1300. */
  count?: number;
  /** Volume size. Defaults 64 / 24 / 64. */
  boxX?: number;
  boxY?: number;
  boxZ?: number;
  /** Fall speed range (units/s). Defaults 0.5 / 1.6. */
  fallMin?: number;
  fallMax?: number;
  /** Wind (units/s). Defaults 0.5 / 0.12. */
  windX?: number;
  windZ?: number;
  /** Sway amplitude (units) and frequency (rad/s). Defaults 0.8 / 0.9. */
  swayAmp?: number;
  swayFreq?: number;
  /** Sprite size range (attenuated px @18/dist, pixelRatio 1). Defaults 1.2 / 3.0. */
  sizeMin?: number;
  sizeMax?: number;
  /** Flake colour. Default '#e6eeff'. */
  color?: THREE.ColorRepresentation;
  opacity?: number;
  blending?: 'normal' | 'additive';
  seed?: number;
}

const VERT = /* glsl */ `
attribute float aSpeed;
attribute float aPhase;
attribute float aSize;
uniform float uTime;
uniform float uSwayAmp;
uniform float uSwayFreq;
uniform float uPixelRatio;
uniform vec3 uBox;
uniform vec3 uCenter;
uniform vec2 uWind;
varying float vFade;
varying float vSoft;
${GLSL_WRAP_CHUNK}
void main(){
  vec3 p = position;
  p.y -= uTime * aSpeed;
  p.x += uTime * uWind.x + sin(uTime * uSwayFreq + aPhase) * uSwayAmp;
  p.z += uTime * uWind.y + cos(uTime * uSwayFreq * 0.83 + aPhase * 1.71) * uSwayAmp * 0.6;
  p = fxWrap(p, uBox);
  vec3 world = p + uCenter;
  vFade = fxEdgeFade(p, uBox * 0.5, vec3(5.0, 3.0, 5.0));
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPixelRatio * (18.0 / max(1.0, -mv.z));
  vSoft = clamp(-mv.z / 40.0, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vFade;
varying float vSoft;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.18, d) * vFade * uOpacity * mix(1.0, 0.55, vSoft);
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

export class Snowfall implements FXPrimitive {
  readonly object: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  /** Object whose world position the volume follows (typically the camera). */
  followTarget: THREE.Object3D | null = null;
  /** Manual volume centre when followTarget is null. Default (0, 6, 0). */
  readonly center: THREE.Vector3;

  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly scratch: THREE.Vector3;

  constructor(params: SnowfallParams = {}) {
    const count = params.count ?? 1300;
    const rng = mulberry32(params.seed ?? 17);
    const box = new THREE.Vector3(params.boxX ?? 64, params.boxY ?? 24, params.boxZ ?? 64);

    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = rng() * box.x;
      positions[i * 3 + 1] = rng() * box.y;
      positions[i * 3 + 2] = rng() * box.z;
      speeds[i] = (params.fallMin ?? 0.5) + rng() * ((params.fallMax ?? 1.6) - (params.fallMin ?? 0.5));
      phases[i] = rng() * Math.PI * 2;
      sizes[i] = (params.sizeMin ?? 1.2) + rng() * ((params.sizeMax ?? 3.0) - (params.sizeMin ?? 1.2));
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.center = new THREE.Vector3(0, 6, 0);
    this.scratch = new THREE.Vector3();
    this.uniforms = {
      uTime: { value: 0 },
      uSwayAmp: { value: params.swayAmp ?? 0.8 },
      uSwayFreq: { value: params.swayFreq ?? 0.9 },
      uPixelRatio: { value: 1 },
      uBox: { value: box },
      uCenter: { value: this.center },
      uWind: { value: new THREE.Vector2(params.windX ?? 0.5, params.windZ ?? 0.12) },
      uColor: { value: new THREE.Color(params.color ?? '#e6eeff') },
      uOpacity: { value: params.opacity ?? 0.9 },
    };

    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: (params.blending ?? 'normal') === 'additive'
        ? THREE.AdditiveBlending
        : THREE.NormalBlending,
      fog: false,
    });

    this.object = new THREE.Points(geometry, material);
    this.object.frustumCulled = false;
  }

  /** Match to renderer.getPixelRatio() so flakes keep their intended size. */
  setPixelRatio(ratio: number): void {
    this.uniforms.uPixelRatio.value = ratio;
  }

  update(dt: number): void {
    this.uniforms.uTime.value += dt;
    if (this.followTarget !== null) {
      this.followTarget.getWorldPosition(this.scratch);
      this.center.copy(this.scratch);
    }
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
