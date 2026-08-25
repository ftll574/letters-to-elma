/**
 * GodRays.ts — volumetric-style light shafts: a fan of tall additive quads
 * with a top-lit vertical gradient, gently pulsing as a group. All shafts are
 * merged into ONE BufferGeometry (per-vertex aPhase attribute) so the whole
 * effect is a SINGLE draw call. Place behind/between silhouettes; the quads
 * are double-sided and depth-write disabled so they read as atmosphere.
 *
 * Contract: FXPrimitive{object,update(dt),dispose()}. Allocation-free ticks.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FXPrimitive } from './shared';

export interface GodRaysParams {
  /** Shaft count. Default 5. */
  count?: number;
  /** Shaft colour (warm dust-light). Default '#ffe9c4'. */
  color?: string;
  /** Peak additive brightness. Default 0.32. */
  intensity?: number;
  /** Mean shaft width (world units; jittered ±40%). Default 2.6. */
  width?: number;
  /** Shaft height. Default 26. */
  height?: number;
  /** Fan spread along X (world units). Default 16. */
  spreadX?: number;
  /** Downward tilt in degrees (sun angle). Default 14. */
  tiltDeg?: number;
  /** Pulse cycle seconds. Default 7. */
  pulseSec?: number;
  /** Deterministic seed. Default 5. */
  seed?: number;
}

const VERT = /* glsl */ `
attribute float aPhase;
varying float vY;
varying float vPhase;
void main(){
  vY = uv.y;
  vPhase = aPhase;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
uniform float uPulse;
uniform float uTime;
varying float vY;
varying float vPhase;
void main(){
  float body = smoothstep(0.0, 0.55, vY) * (1.0 - smoothstep(0.55, 1.0, vY));
  float shimmer = 0.75 + 0.25 * sin(uTime * (0.6 + fract(vPhase) * 0.5) + vPhase * 6.2831);
  float a = body * uIntensity * uPulse * shimmer;
  gl_FragColor = vec4(uColor * a, a);
}
`;

export class GodRays implements FXPrimitive {
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  private timeUniform: THREE.IUniform;
  private pulseUniform: THREE.IUniform;
  private pulseSec: number;
  private clock = 0;

  constructor(params: GodRaysParams = {}) {
    const count = Math.max(1, params.count ?? 5);
    const width = params.width ?? 2.6;
    const height = params.height ?? 26;
    const spreadX = params.spreadX ?? 16;
    const tilt = ((params.tiltDeg ?? 14) * Math.PI) / 180;

    const pieces: THREE.PlaneGeometry[] = [];
    const rngSeed = params.seed ?? 5;
    let s = rngSeed * 9301 + 49297;
    const rand = (): number => {
      s = (s * 233280 + 12345) % 2147483647;
      return (s % 10000) / 10000;
    };
    for (let i = 0; i < count; i++) {
      const w = width * (0.6 + rand() * 0.8);
      const g = new THREE.PlaneGeometry(w, height, 1, 1);
      const x = count === 1 ? 0 : (i / (count - 1) - 0.5) * 2 * spreadX;
      g.translate(x, height / 2, 0);
      // Slant the whole shaft around Z so it leans like a sunbeam.
      g.rotateZ(tilt * (rand() > 0.5 ? 1 : -1) * (0.7 + rand() * 0.6));
      const n = g.attributes.position.count;
      const phase = new Float32Array(n).fill(i * 0.618 + rand());
      g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
      pieces.push(g);
    }
    const merged = mergeGeometries(pieces, false);
    if (merged === null) {
      throw new Error('GodRays: mergeGeometries returned null');
    }
    for (const p of pieces) p.dispose();
    merged.deleteAttribute('normal');

    this.timeUniform = { value: 0 };
    this.pulseUniform = { value: 1 };
    this.pulseSec = Math.max(1, params.pulseSec ?? 7);

    this.object = new THREE.Mesh(
      merged,
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.timeUniform,
          uPulse: this.pulseUniform,
          uColor: { value: new THREE.Color(params.color ?? '#ffe9c4') },
          uIntensity: { value: params.intensity ?? 0.32 },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = 4;
  }

  update(dt: number): void {
    this.clock += dt;
    this.timeUniform.value = this.clock;
    // Slow group breathing between 0.72 and 1.0.
    this.pulseUniform.value =
      0.86 + 0.14 * Math.sin((this.clock / this.pulseSec) * Math.PI * 2);
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
