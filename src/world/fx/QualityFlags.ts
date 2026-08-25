/**
 * QualityFlags.ts — central toggle board for the art-pipeline-v2 features
 * (docs/art-pipeline-v2.md).
 *
 * Every MV-style feature (cel shading, ink outlines, painted clouds, film
 * grade) consults one flag here at BUILD time and/or exposes a runtime
 * setter. Flags are plain mutable state: flip them before constructing
 * dioramas to gate build-time features, and call the per-feature runtime
 * toggles for live changes.
 *
 * Rationale for build-time gating: cel materials and outline shells replace
 * or extend scene materials; reverting them at runtime would require caching
 * every original material. Dioramas are rebuilt on every chapter switch, so
 * "flip flag → next chapter" is effectively instant for those. The film
 * grade lives in the composer chain and is runtime-toggleable via
 * PostFX.applyQuality().
 */

/** One toggle per art-pipeline feature. All default true (= full look). */
export interface ArtQualityFlags {
  /** applyCelShade() converts props/terrain to ramp materials. */
  celShading: boolean;
  /** addInkOutline() adds inverted-hull outline shells. */
  outlines: boolean;
  /** PaintedCloudLayer primitives render their cloud cards. */
  paintedSky: boolean;
  /** Film-grain overlay in the grade pass. */
  filmGrain: boolean;
  /** Vignette darkening in the grade pass. */
  vignette: boolean;
  /** Radial chromatic bleed in the grade pass. */
  chromaBleed: boolean;
}

/** Named presets from strongest to cheapest look. */
export type ArtQualityPreset = 'high' | 'medium' | 'low';

export const QUALITY_PRESETS: Readonly<Record<ArtQualityPreset, Readonly<ArtQualityFlags>>> =
  Object.freeze({
    high: Object.freeze({
      celShading: true,
      outlines: true,
      paintedSky: true,
      filmGrain: true,
      vignette: true,
      chromaBleed: true,
    }),
    medium: Object.freeze({
      celShading: true,
      outlines: false,
      paintedSky: true,
      filmGrain: true,
      vignette: true,
      chromaBleed: false,
    }),
    low: Object.freeze({
      celShading: false,
      outlines: false,
      paintedSky: false,
      filmGrain: false,
      vignette: true,
      chromaBleed: false,
    }),
  });

/**
 * Mutable global flags. Mutate directly or through setArtQuality(); read
 * them anywhere via the barrel export. Never freeze — tests may flip these.
 */
export const artQuality: ArtQualityFlags = {
  celShading: true,
  outlines: true,
  paintedSky: true,
  filmGrain: true,
  vignette: true,
  chromaBleed: true,
};

/**
 * Overwrite the global flags with a named preset, then apply any partial
 * overrides on top. Returns the resulting flags (same object reference).
 */
export function setArtQuality(
  preset: ArtQualityPreset,
  overrides?: Partial<ArtQualityFlags>,
): Readonly<ArtQualityFlags> {
  const p = QUALITY_PRESETS[preset];
  artQuality.celShading = p.celShading;
  artQuality.outlines = p.outlines;
  artQuality.paintedSky = p.paintedSky;
  artQuality.filmGrain = p.filmGrain;
  artQuality.vignette = p.vignette;
  artQuality.chromaBleed = p.chromaBleed;
  if (overrides !== undefined) Object.assign(artQuality, overrides);
  return artQuality;
}
