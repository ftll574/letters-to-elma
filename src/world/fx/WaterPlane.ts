/**
 * WaterPlane.ts — "reflective" night water without render targets.
 *
 * The plane shades itself from an analytic sky ramp (skyTop/skyHorizon must
 * match the chapter's SkyGradient), perturbed by two scrolling simplex-noise
 * pseudo-normals. Fresnel blends deep colour against the reflected ramp; the
 * moon adds a specular streak along its reflection direction; a hashed cell
 * grid twinkles as "stars doubled in the water". Optional manual fog melts
 * the far edge into the scene fog colour.
 *
 * Contract:
 *  - update(dt): advances ripple/sparkle clocks. Allocation-free.
 *  - object.rotation is pre-set to lie flat (+Y up); set object.position.y to
 *    the water level. Vertex bobbing amplitude = waveHeight.
 *  - Opaque by default; pass opacity < 1 for translucent shorelines.
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';
import { GLSL_HASH_2D, GLSL_SNOISE_2D } from './shared';

export interface WaterPlaneParams {
  /** Plane edge length. Default 600. */
  size?: number;
  /** Grid segments per side (vertex waves). Default 64. */
  segments?: number;
  /** Deep-water body colour. Default '#0a1024'. */
  colorDeep?: THREE.ColorRepresentation;
  /** Reflected sky ramp top — match SkyGradient topColor. Default '#12102b'. */
  skyTop?: THREE.ColorRepresentation;
  /** Reflected sky ramp horizon — match SkyGradient horizonColor. Default '#37305e'. */
  skyHorizon?: THREE.ColorRepresentation;
  /** Moon/light direction for the glitter streak. Default [-0.2, 0.65, -0.4]. */
  moonDir?: [number, number, number];
  moonColor?: THREE.ColorRepresentation;
  /** Streak strength. Default 1. */
  moonStrength?: number;
  /** Ripple frequency (world units). Default 0.35. */
  rippleScale?: number;
  /** Ripple scroll speed multiplier. Default 1. */
  flowSpeed?: number;
  /** Normal distortion strength. Default 0.35. */
  bump?: number;
  /** Vertex bobbing height. Default 0.12. */
  waveHeight?: number;
  /** Fresnel exponent. Default 3.5. */
  fresnelPower?: number;
  opacity?: number;
  /** Star-glitter amount 0..n. Default 0.8 (0 disables). */
  sparkle?: number;
  /** Manual fog blend: colour / near / far. Default off. */
  fogColor?: THREE.ColorRepresentation;
  fogNear?: number;
  fogFar?: number;
}

const VERT = /* glsl */ `
uniform float uTime;
uniform float uWaveHeight;
uniform float uRipple;
varying vec3 vWorld;
${GLSL_SNOISE_2D}
void main(){
  vec3 p = position;
  float w1 = snoise2(position.xy * uRipple * 0.7);
  float w2 = snoise2(position.xy * uRipple * 1.9 + vec2(uTime * 0.18, uTime * 0.13));
  p.z += (w1 * 0.6 + w2 * 0.4) * uWaveHeight;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uDeep;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform float uMoonStrength;
uniform float uTime;
uniform float uFlow;
uniform float uRipple;
uniform float uBump;
uniform float uFresnelPow;
uniform float uOpacity;
uniform float uSparkle;
uniform vec3 uFogColor;
uniform vec2 uFogRange; // (near, far); far <= 0 disables fog blending
varying vec3 vWorld;
${GLSL_SNOISE_2D}
${GLSL_HASH_2D}
void main(){
  vec3 V = normalize(cameraPosition - vWorld);

  // Two scrolling pseudo-normal channels.
  float n1 = snoise2(vWorld.xz * uRipple + vec2(uTime * 0.31 * uFlow, uTime * 0.21 * uFlow));
  float n2 = snoise2(vWorld.xz * uRipple * 2.13 - vec2(uTime * 0.23 * uFlow, uTime * 0.34 * uFlow));
  vec3 N = normalize(vec3(n1 * uBump, 1.0, n2 * uBump));

  // Fake reflection against the analytic sky ramp.
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 sky = mix(uSkyHorizon, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.6));

  float fres = pow(1.0 - max(dot(V, N), 0.0), uFresnelPow);
  vec3 col = mix(uDeep, sky, clamp(fres * 1.25 + 0.08, 0.0, 1.0));

  // Moon streak: tight glints + broad soft band.
  float spec = pow(max(dot(R, normalize(uMoonDir)), 0.0), 240.0);
  float band = pow(max(dot(R, normalize(uMoonDir)), 0.0), 10.0) * 0.12;
  col += uMoonColor * (spec + band) * uMoonStrength;

  // Stars doubled in the water: static hash cells, twinkling over time.
  if (uSparkle > 0.001) {
    vec2 cell = floor(vWorld.xz * 1.4);
    float h = fxHash21(cell);
    float tw = smoothstep(0.985, 1.0, h) * (0.5 + 0.5 * sin(uTime * (1.0 + h * 3.0) + h * 40.0));
    col += vec3(tw) * uSparkle;
  }

  if (uFogRange.y > 0.0) {
    float fd = length(cameraPosition - vWorld);
    float ff = smoothstep(uFogRange.x, uFogRange.y, fd);
    col = mix(col, uFogColor, ff);
  }

  gl_FragColor = vec4(col, uOpacity);
}
`;

export class WaterPlane implements FXPrimitive {
  readonly object: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  private timeUniform: THREE.IUniform;

  constructor(params: WaterPlaneParams = {}) {
    const geometry = new THREE.PlaneGeometry(
      params.size ?? 600,
      params.size ?? 600,
      params.segments ?? 64,
      params.segments ?? 64,
    );

    this.timeUniform = { value: 0 };
    const fogOn = params.fogColor !== undefined && (params.fogFar ?? 0) > 0;
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.timeUniform,
        uDeep: { value: new THREE.Color(params.colorDeep ?? '#0a1024') },
        uSkyTop: { value: new THREE.Color(params.skyTop ?? '#12102b') },
        uSkyHorizon: { value: new THREE.Color(params.skyHorizon ?? '#37305e') },
        uMoonDir: {
          value: new THREE.Vector3(...(params.moonDir ?? [-0.2, 0.65, -0.4])).normalize(),
        },
        uMoonColor: { value: new THREE.Color(params.moonColor ?? '#cfd6ff') },
        uMoonStrength: { value: params.moonStrength ?? 1 },
        uFlow: { value: params.flowSpeed ?? 1 },
        uRipple: { value: params.rippleScale ?? 0.35 },
        uBump: { value: params.bump ?? 0.35 },
        uFresnelPow: { value: params.fresnelPower ?? 3.5 },
        uOpacity: { value: params.opacity ?? 1 },
        uSparkle: { value: params.sparkle ?? 0.8 },
        uFogColor: { value: new THREE.Color(params.fogColor ?? '#000000') },
        uFogRange: {
          value: new THREE.Vector2(params.fogNear ?? 0, fogOn ? (params.fogFar ?? 0) : -1),
        },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: (params.opacity ?? 1) < 1,
      fog: false,
    });

    this.object = new THREE.Mesh(geometry, material);
    this.object.rotation.x = -Math.PI / 2; // lie flat, +Y up
  }

  update(dt: number): void {
    this.timeUniform.value += dt;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
