/**
 * CelShade.ts — MV-style cel/toon ramp materials for props + terrain.
 *
 * WHY A CUSTOM SHADER INSTEAD OF MeshToonMaterial (perf + fit):
 *  1. Every diorama prop today uses MeshBasicMaterial and the scenes carry
 *     NO lights (glows are fake HDR colors fed to bloom). MeshToonMaterial
 *     is a lit material — without scene lights everything renders black,
 *     so adopting it would force real lights into every chapter.
 *  2. The custom ramp evaluates one half-Lambert N·L term and quantizes it
 *     into flat bands — strictly cheaper than the built-in lighting loop
 *     (no light uniforms uploaded, no per-light iteration), and it supports
 *     TINTED shadows (dusk-blue/purple shadow color), which is the single
 *     most recognizable Yorushika-MV signature and impossible to express
 *     with MeshToonMaterial's neutral gradient map.
 *  3. Same draw-call count as the MeshBasicMaterial it replaces; only the
 *     fragment body grows by ~15 ALU ops.
 *
 * Usage (build time, before adding to scene):
 *   const handle = applyCelShade(dioramaRoot, {
 *     lightDirection: palette.sky.glowDirection,
 *     shadowTint: '#4a4668',
 *   });
 *   ...
 *   handle.dispose();          // OR rely on disposeGroup() walking the tree
 *
 * Contract notes:
 *  - Gated by artQuality.celShading: when off, applyCelShade returns an
 *    empty no-op handle (originals untouched).
 *  - Only opaque MeshBasicMaterials are converted; additive/emissive-HDR/
 *    transparent materials (lamp cores, halos, beams) are skipped so bloom
 *    sources stay intact.
 *  - Replaced basic materials are disposed immediately (their color was
 *    copied). Materials shared by several meshes inside the subtree are
 *    converted once and share the resulting cel material.
 *  - No update(dt): static materials, nothing to tick.
 */
import * as THREE from 'three';
import { artQuality } from './QualityFlags';

/** True for materials that must NOT be cel-shaded: glow shells, beams, HDR
 *  bloom cores (color components pushed above 1.0). Shared classifier used
 *  by InkOutline as well. */
export function isEmissiveLike(m: THREE.Material): boolean {
  const c = (m as THREE.MeshBasicMaterial).color;
  const hdr =
    c !== undefined &&
    (c.r > 1.001 || c.g > 1.001 || c.b > 1.001);
  return hdr || m.blending !== THREE.NormalBlending || m.transparent || m.opacity < 1;
}

export interface CelRampParams {
  /** Lit-surface colour (the material's own colour when retrofitting). */
  baseColor?: THREE.ColorRepresentation;
  /**
   * Shadow multiplier tint — dusk scenes want blue/purple shadows, NOT
   * black. Multiplied with baseColor in banded shadow regions.
   * Default '#454168' (muted indigo).
   */
  shadowTint?: THREE.ColorRepresentation;
  /** World-space light direction (not necessarily normalized). Default
   *  matches SkyGradient's glow direction [0.35, 0.55, -0.35]. */
  lightDirection?: [number, number, number];
  /** Posterized band count (>= 2). Default 3. */
  bands?: number;
  /** Band-edge smoothing, 0 = hard posterized edge. Default 0.06. */
  bandSoftness?: number;
  /** Floor of the lit/shadow mix so shadows never crush to pure tint*base.
   *  Default 0.32. */
  ambientFloor?: number;
  /** Rim/fresnel strength (0 disables). Default 0. */
  rimStrength?: number;
  /** Rim colour. Default warm paper-white '#ffe9c4'. */
  rimColor?: THREE.ColorRepresentation;
  /** Rim sharpness exponent. Default 2.6. */
  rimSharp?: number;
}

export interface CelShadeOptions {
  /** Scene-wide light direction (theme param — pass palette.sky.glowDirection). */
  lightDirection?: [number, number, number];
  /** Shadow tint override applied to every converted material. */
  shadowTint?: THREE.ColorRepresentation;
  /** Bands override. */
  bands?: number;
  /** Rim strength override (0 = off). Default 0 — opt-in per diorama. */
  rimStrength?: number;
  /**
   * Rim colour override applied to every converted material. Theme param:
   * moonlit chapters pass silver-blue here (a warm default rim would break
   * the "moonlight is never warm" rule). Default '#ffe9c4'.
   */
  rimColor?: THREE.ColorRepresentation;
  /** Extra caller predicate: return true to leave a mesh untouched. */
  skip?: (mesh: THREE.Mesh) => boolean;
}

export interface CelShadeHandle {
  /** One cel material per distinct source material (deduplicated). */
  readonly materials: readonly THREE.ShaderMaterial[];
  /** Number of meshes re-pointed. */
  readonly meshCount: number;
  /** Dispose every generated cel material. Originals were already released. */
  dispose(): void;
}

const VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vNormalV;
varying vec3 vViewV;
#include <fog_pars_vertex>
void main(){
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vNormalV = normalize(normalMatrix * normal);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vViewV = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uShadow;
uniform vec3 uLightDir;
uniform float uBands;
uniform float uSoft;
uniform float uFloor;
uniform float uRimStrength;
uniform vec3 uRimColor;
uniform float uRimSharp;
varying vec3 vNormalW;
varying vec3 vNormalV;
varying vec3 vViewV;
#include <fog_pars_fragment>
void main(){
  vec3 N = normalize(vNormalW);
  float nl = dot(N, uLightDir) * 0.5 + 0.5;      // half-Lambert 0..1
  float x = nl * (uBands - 1.0);
  float stepped = floor(x) + smoothstep(0.5 - uSoft, 0.5 + uSoft, fract(x));
  float q = clamp(stepped / (uBands - 1.0), 0.0, 1.0);
  float t = mix(uFloor, 1.0, q);                 // lit/shadow mix factor
  vec3 col = mix(uBase * uShadow, uBase, t);
  // Rim light, dimmed inside shadow bands so silhouettes stay readable.
  float fres = pow(clamp(1.0 - dot(normalize(vNormalV), normalize(vViewV)), 0.0, 1.0), uRimSharp);
  col += uRimColor * (uRimStrength * fres * (0.35 + 0.65 * t));
  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
}
`;

/**
 * Build one cel ramp ShaderMaterial. Fog-aware (scene fog applies through
 * the standard chunks). Each call allocates fresh uniforms — materials do
 * NOT share state.
 */
export function createCelMaterial(params: CelRampParams = {}): THREE.ShaderMaterial {
  const dir = new THREE.Vector3(...(params.lightDirection ?? [0.35, 0.55, -0.35])).normalize();
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]) as Record<
    string,
    THREE.IUniform
  >;
  uniforms['uBase'] = { value: new THREE.Color(params.baseColor ?? '#ffffff') };
  uniforms['uShadow'] = { value: new THREE.Color(params.shadowTint ?? '#454168') };
  uniforms['uLightDir'] = { value: dir };
  uniforms['uBands'] = { value: Math.max(2, params.bands ?? 3) };
  uniforms['uSoft'] = { value: Math.min(0.49, Math.max(0, params.bandSoftness ?? 0.06)) };
  uniforms['uFloor'] = { value: Math.min(1, Math.max(0, params.ambientFloor ?? 0.32)) };
  uniforms['uRimStrength'] = { value: params.rimStrength ?? 0 };
  uniforms['uRimColor'] = { value: new THREE.Color(params.rimColor ?? '#ffe9c4') };
  uniforms['uRimSharp'] = { value: params.rimSharp ?? 2.6 };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.FrontSide,
    fog: true,
  });
}

const EMPTY_HANDLE: CelShadeHandle = Object.freeze({
  materials: Object.freeze([]),
  meshCount: 0,
  dispose(): void {
    /* quality gate off — nothing was created */
  },
});

/**
 * Retrofit every eligible MeshBasicMaterial under `root` with a cel ramp
 * material, preserving colours. Eligible = opaque, normal-blended, non-HDR
 * basic material (see isEmissiveLike). Returns a disposal handle.
 *
 * Call AFTER the subtree is fully assembled and BEFORE adding to the live
 * scene; converting shared materials twice is safe (deduplicated) but
 * converting a subtree that already contains cel materials is a no-op for
 * them (only MeshBasicMaterial instances are touched).
 */
export function applyCelShade(
  root: THREE.Object3D,
  opts: CelShadeOptions = {},
): CelShadeHandle {
  if (!artQuality.celShading) return EMPTY_HANDLE;

  const common = {
    lightDirection: opts.lightDirection,
    shadowTint: opts.shadowTint,
    bands: opts.bands,
    rimStrength: opts.rimStrength,
    rimColor: opts.rimColor,
  };

  const replacedSrc: THREE.MeshBasicMaterial[] = [];
  const celMats: THREE.ShaderMaterial[] = [];
  const cache = new Map<THREE.MeshBasicMaterial, THREE.ShaderMaterial>();
  let meshCount = 0;

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    // InstancedMesh is unsupported here ON PURPOSE: the custom vertex shader
    // transforms raw `position` by modelMatrix only (no instanceMatrix), so
    // converting instances would collapse them onto one mesh at the origin.
    // Foliage keeps its authored base→tip painted gradient instead.
    if (o instanceof THREE.InstancedMesh) return;
    if (o.userData['isInkShell'] === true) return;
    if (opts.skip !== undefined && opts.skip(o)) return;
    const src = o.material;
    if (Array.isArray(src)) return; // multi-material meshes unsupported (none exist)
    if (!(src instanceof THREE.MeshBasicMaterial)) return;
    if (isEmissiveLike(src)) return;

    let cel = cache.get(src);
    if (cel === undefined) {
      cel = createCelMaterial({ ...common, baseColor: src.color.clone() });
      cache.set(src, cel);
      celMats.push(cel);
      replacedSrc.push(src);
    }
    o.material = cel;
    o.userData['isCelShaded'] = true;
    meshCount++;
  });

  // Ownership contract: converted sources are dead weight — release now so
  // disposeGroup() later only sees cel materials.
  for (let i = 0; i < replacedSrc.length; i++) replacedSrc[i].dispose();

  return Object.freeze({
    materials: Object.freeze(celMats),
    meshCount,
    dispose(): void {
      // celMats is sealed by Object.freeze above — iterate/dispose only.
      // Truncating (`celMats.length = 0`) throws TypeError on frozen arrays
      // and used to abort the whole chapter transition (bug-hunt 2026-02).
      for (let i = 0; i < celMats.length; i++) celMats[i].dispose();
    },
  });
}
