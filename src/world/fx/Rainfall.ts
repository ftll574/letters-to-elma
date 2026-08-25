/**
 * Rainfall.ts — camera-following rain streaks (LineSegments, one draw call).
 *
 * Each drop is a 2-vertex line segment oriented along its own velocity
 * vector (wind + fall), so streaks tilt naturally when wind picks up. The
 * whole field lives in a wrapping box that follows the camera; edge fade
 * hides the wrap.
 *
 * Contract:
 *  - update(dt): advances the clock, refreshes volume centre from
 *    `followTarget` (if set) or `center`. Allocation-free.
 *  - frustumCulled false (shader-displaced).
 *  - Additive faint streaks by default; raise opacity for downpours.
 *  - Call setPixelRatio(renderer.getPixelRatio()) on resize (line width is
 *    fixed at 1 device px — intentional, keeps the look delicate).
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';
import { GLSL_WRAP_CHUNK, mulberry32 } from './shared';

export interface RainfallParams {
  /** Drop count (each drop = one segment). Default 700. */
  count?: number;
  /** Volume size. Defaults 70 / 22 / 70. */
  boxX?: number;
  boxY?: number;
  boxZ?: number;
  /** Fall speed range (units/s). Defaults 8 / 13. */
  fallMin?: number;
  fallMax?: number;
  /** Wind (units/s). Defaults 0.9 / 0.25. */
  windX?: number;
  windZ?: number;
  /** Streak length (units). Default 0.55. */
  length?: number;
  /** Streak colour. Default '#9fb2cc'. */
  color?: THREE.ColorRepresentation;
  opacity?: number;
  blending?: 'normal' | 'additive';
  seed?: number;
}

const VERT = /* glsl */ `
attribute float aTip;
attribute float aSpeed;
attribute float aPhase;
uniform float uTime;
uniform float uLength;
uniform vec3 uBox;
uniform vec3 uCenter;
uniform vec2 uWind;
varying float vFade;
varying float vTip;
${GLSL_WRAP_CHUNK}
void main(){
  vec3 p = position;
  p.y -= uTime * aSpeed;
  p.x += uTime * uWind.x + sin(aPhase) * 0.35;
  p.z += uTime * uWind.y;
  p = fxWrap(p, uBox);
  // Velocity direction per drop -> streak tilts with the wind.
  vec3 vel = normalize(vec3(uWind.x * 0.35, -aSpeed, uWind.y * 0.35));
  vec3 world = p + uCenter - vel * (uLength * aTip);
  vFade = fxEdgeFade(p, uBox * 0.5, vec3(4.0, 2.5, 4.0));
  vTip = aTip;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vFade;
varying float vTip;
void main(){
  float a = (1.0 - vTip * 0.75) * vFade * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

export class Rainfall implements FXPrimitive {
  readonly object: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;

  /** Object whose world position the volume follows (typically the camera). */
  followTarget: THREE.Object3D | null = null;
  /** Manual volume centre when followTarget is null. Default (0, 8, 0). */
  readonly center: THREE.Vector3;

  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly scratch: THREE.Vector3;

  constructor(params: RainfallParams = {}) {
    const drops = params.count ?? 700;
    const rng = mulberry32(params.seed ?? 31);
    const box = new THREE.Vector3(params.boxX ?? 70, params.boxY ?? 22, params.boxZ ?? 70);

    const verts = drops * 2;
    const positions = new Float32Array(verts * 3);
    const tips = new Float32Array(verts);
    const speeds = new Float32Array(verts);
    const phases = new Float32Array(verts);

    for (let d = 0; d < drops; d++) {
      const x = rng() * box.x;
      const y = rng() * box.y;
      const z = rng() * box.z;
      const sp = (params.fallMin ?? 8) + rng() * ((params.fallMax ?? 13) - (params.fallMin ?? 8));
      const ph = rng() * Math.PI * 2;
      for (let v = 0; v < 2; v++) {
        const i = d * 2 + v;
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
        tips[i] = v;
        speeds[i] = sp;
        phases[i] = ph;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aTip', new THREE.BufferAttribute(tips, 1));
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.center = new THREE.Vector3(0, 8, 0);
    this.scratch = new THREE.Vector3();
    this.uniforms = {
      uTime: { value: 0 },
      uLength: { value: params.length ?? 0.55 },
      uBox: { value: box },
      uCenter: { value: this.center },
      uWind: { value: new THREE.Vector2(params.windX ?? 0.9, params.windZ ?? 0.25) },
      uColor: { value: new THREE.Color(params.color ?? '#9fb2cc') },
      uOpacity: { value: params.opacity ?? 0.16 },
    };

    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: (params.blending ?? 'additive') === 'additive'
        ? THREE.AdditiveBlending
        : THREE.NormalBlending,
      fog: false,
    });

    this.object = new THREE.LineSegments(geometry, material);
    this.object.frustumCulled = false;
  }

  setPixelRatio(ratio: number): void {
    void ratio; // lines are always 1px; kept for API symmetry with other volumes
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
