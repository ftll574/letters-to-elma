/**
 * FilmGrade.ts — MV-style film grade shader for the composer chain.
 *
 * Upgrades the original vignette+grain pass with two Yorushika-MV
 * signatures while keeping the old look recoverable via uniforms:
 *
 *  - Radial chromatic bleed: R/B channels sampled with a tiny outward
 *    offset that grows toward frame corners (classic lens fringe; default
 *    strength ≈ 3px at 1080p corners — subtle by design). 3 texture taps.
 *  - Dusk shadow lift: a faint blue-violet lift into the darkest pixels
 *    (uLiftColor * uLiftAmt), so blacks read as "night air", not crushed
 *    video black.
 *  - Vignette curve unchanged from art-pipeline v1 (smoothstep 0.35→0.85).
 *  - Grain hash unchanged from v1; uTime still frozen under
 *    prefers-reduced-motion by PostFX.
 *
 * Cost: one fullscreen pass, 3 taps (was 1), ~25 extra ALU ops.
 * Per-component toggles live on PostFX.applyQuality(artQuality) — each
 * component collapses to a zeroed uniform, no shader recompiles.
 */
import * as THREE from 'three';

/** Tunable grade parameters (all optional; defaults in FILM_GRADE_SHADER). */
export interface FilmGradeParams {
  /** Corner darkening strength. Default 0.42. */
  vignette?: number;
  /** Animated grain amplitude. Default 0.05. */
  grain?: number;
  /** Chromatic bleed strength (uv units of shift at frame corners).
   *  Default 0.006 ≈ 2–3px at 1080p. */
  chroma?: number;
  /** Shadow lift colour (dusk blue-violet). Default '#1b2140'. */
  shadowLiftColor?: THREE.ColorRepresentation;
  /** Shadow lift amount. Default 0.055 (0 disables). */
  shadowLift?: number;
}

export const FILM_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.42 },
    uGrain: { value: 0.05 },
    uChroma: { value: 0.006 },
    uLiftColor: { value: new THREE.Color('#1b2140') },
    uLiftAmt: { value: 0.055 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChroma;
    uniform vec3 uLiftColor;
    uniform float uLiftAmt;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      // Chromatic bleed: radial R/B fringe growing toward corners.
      vec2 off = centered * r2 * uChroma * 2.0;
      float cr = texture2D(tDiffuse, vUv + off).r;
      float cg = texture2D(tDiffuse, vUv).g;
      float cb = texture2D(tDiffuse, vUv - off).b;
      vec3 col = vec3(cr, cg, cb);

      // Vignette (same curve as art-pipeline v1).
      float vig = 1.0 - uVignette * smoothstep(0.35, 0.85, length(centered));
      col *= vig;

      // Dusk shadow lift: tint only the dark tail of the histogram.
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col += uLiftColor * (uLiftAmt * (1.0 - smoothstep(0.0, 0.55, lum)));

      // Film grain (animated by uTime; frozen under reduced motion).
      float g = hash(vUv + fract(uTime) * 0.37);
      col += (g - 0.5) * uGrain;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/** Internal: resolve partial params onto the full default set. */
export function resolveFilmGradeParams(params: Partial<FilmGradeParams> = {}): {
  vignette: number;
  grain: number;
  chroma: number;
  liftColor: THREE.Color;
  liftAmt: number;
} {
  const d = FILM_GRADE_SHADER.uniforms;
  return {
    vignette: params.vignette ?? (d.uVignette.value as number),
    grain: params.grain ?? (d.uGrain.value as number),
    chroma: params.chroma ?? (d.uChroma.value as number),
    liftColor:
      params.shadowLiftColor !== undefined
        ? new THREE.Color(params.shadowLiftColor)
        : ((d.uLiftColor.value as THREE.Color).clone()),
    liftAmt: params.shadowLift ?? (d.uLiftAmt.value as number),
  };
}
