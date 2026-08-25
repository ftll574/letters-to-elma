/**
 * SkyGradient.ts — procedural sky dome: vertical colour ramp + moon/glow spot.
 *
 * A large BackSide sphere with a raw ShaderMaterial (no lights, no texture).
 * The gradient is evaluated per-fragment from the view direction, so the dome
 * can follow the camera on XZ without seams. A cheap hash dither kills
 * banding before bloom amplifies it.
 *
 * Contract:
 *  - update(dt): applies optional slow yaw drift; otherwise a no-op.
 *  - Output is NOT tone-mapped (raw ShaderMaterial): palette values are
 *    authored in display space; keep luminance under the bloom threshold.
 *  - radius MUST be < camera.far (recommend far >= radius * 1.2).
 *  - Integration may move object.position with the camera (XZ only needed);
 *    the gradient itself is view-dependent, not position-dependent.
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';

export interface SkyGradientParams {
  /** Dome radius. Default 420. */
  radius?: number;
  /** Zenith colour. Default '#0b1226'. */
  topColor?: THREE.ColorRepresentation;
  /** Horizon-band colour. Default '#26344a'. */
  horizonColor?: THREE.ColorRepresentation;
  /** Below-horizon colour. Default '#05070c'. */
  groundColor?: THREE.ColorRepresentation;
  /** Moon / key-light glow colour. Default '#cfe0ff'. */
  glowColor?: THREE.ColorRepresentation;
  /** Normalised glow direction. Default [0.35, 0.55, -0.35]. */
  glowDirection?: [number, number, number];
  /** Glow sharpness exponent — higher = tighter disc. Default 220. */
  glowSharpness?: number;
  /** Glow strength multiplier. Default 0.55. */
  glowStrength?: number;
  /** Above-horizon gradient curve (>1 = tighter horizon band). Default 2.2. */
  horizonFalloff?: number;
  /** Below-horizon curve. Default 1.6. */
  groundFalloff?: number;
  /** Dither amplitude against banding. Default 0.006 (set 0 to disable). */
  ditherStrength?: number;
  /** Slow dome yaw in rad/s. Default 0. */
  driftSpeed?: number;
}

const VERT = /* glsl */ `
varying vec3 vDir;
void main(){
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDir = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uGlowColor;
uniform vec3 uGlowDir;
uniform float uSharp;
uniform float uStrength;
uniform float uCurve;
uniform float uGroundCurve;
uniform float uDither;
varying vec3 vDir;
void main(){
  vec3 dir = normalize(vDir);
  float y = dir.y;
  vec3 col;
  if (y >= 0.0) {
    col = mix(uHorizon, uTop, pow(clamp(y, 0.0, 1.0), uCurve));
  } else {
    col = mix(uHorizon, uGround, pow(clamp(-y, 0.0, 1.0), uGroundCurve));
  }
  float d = max(dot(dir, uGlowDir), 0.0);
  float spot = pow(d, uSharp);
  float halo = pow(d, max(uSharp * 0.18, 1.0)) * 0.22;
  col += uGlowColor * (spot + halo) * uStrength;
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  col += (n - 0.5) * uDither;
  gl_FragColor = vec4(col, 1.0);
}
`;

export class SkyGradient implements FXPrimitive {
  readonly object: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private driftSpeed: number;

  constructor(params: SkyGradientParams = {}) {
    const geometry = new THREE.SphereGeometry(params.radius ?? 420, 32, 20);
    const glowDir = new THREE.Vector3(...(params.glowDirection ?? [0.35, 0.55, -0.35])).normalize();

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(params.topColor ?? '#0b1226') },
        uHorizon: { value: new THREE.Color(params.horizonColor ?? '#26344a') },
        uGround: { value: new THREE.Color(params.groundColor ?? '#05070c') },
        uGlowColor: { value: new THREE.Color(params.glowColor ?? '#cfe0ff') },
        uGlowDir: { value: glowDir },
        uSharp: { value: params.glowSharpness ?? 220 },
        uStrength: { value: params.glowStrength ?? 0.55 },
        uCurve: { value: params.horizonFalloff ?? 2.2 },
        uGroundCurve: { value: params.groundFalloff ?? 1.6 },
        uDither: { value: params.ditherStrength ?? 0.006 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    this.object = new THREE.Mesh(geometry, material);
    this.object.frustumCulled = false;
    this.object.renderOrder = -100;
    this.driftSpeed = params.driftSpeed ?? 0;
  }

  update(dt: number): void {
    if (this.driftSpeed !== 0) this.object.rotation.y += dt * this.driftSpeed;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
