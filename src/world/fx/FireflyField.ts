/**
 * FireflyField.ts — drifting glow motes with slow blink curves.
 *
 * One Points draw call. Wander is procedural in the vertex shader
 * (three incommensurate sine axes), flicker is a smoothed sine power curve,
 * so the CPU only advances one time uniform per frame.
 *
 * Contract:
 *  - update(dt): advances the wander/flicker clock. Allocation-free.
 *  - Static area centred on object.position (no camera wrap — fireflies stay
 *    where the story places them).
 *  - Additive blending; raise `brightness` above 1 for bloom pickup.
 *  - Call setPixelRatio(renderer.getPixelRatio()) on resize.
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';
import { mulberry32 } from './shared';

export interface FireflyFieldParams {
  /** Mote count. Default 80. */
  count?: number;
  /** Area centre offset added to object.position. Default (0, 1.4, 0). */
  centerY?: number;
  /** Area half-extents around object.position. Defaults 16 / 3 / 16. */
  extentX?: number;
  extentY?: number;
  extentZ?: number;
  /** Wander amplitude (units). Default 1.2. */
  wanderAmp?: number;
  /** Blink rate range (rad/s). Defaults 0.5 / 1.6. */
  flickMin?: number;
  flickMax?: number;
  /** World-space sprite size range. Defaults 0.05 / 0.11. */
  sizeMin?: number;
  sizeMax?: number;
  /** Glow colour. Default '#dcffa2'. */
  color?: THREE.ColorRepresentation;
  brightness?: number;
  /** Distance at which motes have fully faded out. Default 70. */
  fadeFar?: number;
  seed?: number;
}

const VERT = /* glsl */ `
attribute vec3 aBase;
attribute float aPhase;
attribute float aFlick;
attribute float aSize;
uniform float uTime;
uniform float uWanderAmp;
uniform float uPixelRatio;
uniform float uFadeFar;
varying float vBlink;
varying float vFade;
void main(){
  vec3 p = aBase + vec3(
    sin(uTime * 0.61 + aPhase),
    sin(uTime * 0.43 + aPhase * 2.3),
    cos(uTime * 0.53 + aPhase * 4.1)
  ) * uWanderAmp;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  // Slow smoothed blink with a faint idle glow so the field never dies out.
  float b = pow(max(sin(uTime * aFlick + aPhase * 5.0), 0.0), 3.0);
  vBlink = 0.15 + 0.85 * b;
  float dist = -mv.z;
  vFade = (1.0 - smoothstep(uFadeFar * 0.55, uFadeFar, dist))
        * smoothstep(0.6, 2.2, dist); // avoid giant sprites right on the lens
  float k = 900.0;
  gl_PointSize = aSize * uPixelRatio * (k / max(1.0, dist)) * vFade;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uBrightness;
varying float vBlink;
varying float vFade;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float core = smoothstep(0.5, 0.08, d);
  float a = core * vBlink * vFade;
  if (a < 0.004) discard;
  // Hot centre pushes into HDR -> bloom halo.
  vec3 col = uColor * (0.75 + 1.6 * smoothstep(0.22, 0.0, d)) * uBrightness;
  gl_FragColor = vec4(col * a, a);
}
`;

export class FireflyField implements FXPrimitive {
  readonly object: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  private readonly uniforms: Record<string, THREE.IUniform>;

  constructor(params: FireflyFieldParams = {}) {
    const count = params.count ?? 80;
    const rng = mulberry32(params.seed ?? 23);
    const ex = params.extentX ?? 16;
    const ey = params.extentY ?? 3;
    const ez = params.extentZ ?? 16;
    const cy = params.centerY ?? 1.4;

    const bases = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const flics = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      bases[i * 3] = (rng() * 2 - 1) * ex;
      bases[i * 3 + 1] = cy + (rng() * 2 - 1) * ey;
      bases[i * 3 + 2] = (rng() * 2 - 1) * ez;
      phases[i] = rng() * Math.PI * 2;
      flics[i] = (params.flickMin ?? 0.5) + rng() * ((params.flickMax ?? 1.6) - (params.flickMin ?? 0.5));
      sizes[i] = (params.sizeMin ?? 0.05) + rng() * ((params.sizeMax ?? 0.11) - (params.sizeMin ?? 0.05));
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(bases.slice(), 3)); // required slot
    geometry.setAttribute('aBase', new THREE.BufferAttribute(bases, 3));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aFlick', new THREE.BufferAttribute(flics, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.uniforms = {
      uTime: { value: 0 },
      uWanderAmp: { value: params.wanderAmp ?? 1.2 },
      uPixelRatio: { value: 1 },
      uFadeFar: { value: params.fadeFar ?? 70 },
      uColor: { value: new THREE.Color(params.color ?? '#dcffa2') },
      uBrightness: { value: params.brightness ?? 1.15 },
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
    this.object.frustumCulled = false;
  }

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
