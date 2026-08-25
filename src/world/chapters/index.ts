/**
 * src/world/chapters/index.ts — diorama factory + point-anchor registry.
 *
 * Integration usage:
 *   const d = createDiorama(concreteEnvKey);  // builds all FX + props
 *   scene.add(d.object);                      // plus applyEnvironment(scene, getPalette(envKey))
 *   loop: d.update(dt);
 *   teardown: d.dispose();
 *
 * Art pipeline v2 wiring: createDiorama retrofits EVERY diorama with the
 * MV-grade look (cel ramps → ink outlines → painted clouds) through the
 * ART_V2 table below — theme-agnostic, quality-flag gated, zero changes
 * needed inside the individual chapter files. Cel runs BEFORE outlines
 * (the outline pass reads the `isCelShaded` tag), while the subtree is
 * still detached from the scene graph. See docs/art-pipeline-v2.md.
 *
 * DIORAMA_POINT_ANCHORS maps envKey -> suggested message-point anchors, in
 * the same order as CHAPTERS[chapter].points (ids match exactly). Positions
 * are suggestions; integration may adjust freely.
 */
import type { EnvKey } from '../fx';
import {
  PaintedCloudLayer,
  addInkOutline,
  applyCelShade,
  artQuality,
  type CelShadeOptions,
  type InkOutlineParams,
  type PaintedCloudLayerParams,
} from '../fx';
import { DioramaBase, type ChapterDiorama, type PointAnchor } from './types';
import { RainfieldDiorama, RAINFIELD_POINT_ANCHORS } from './rainfield';
import { MeadowDiorama, MEADOW_POINT_ANCHORS } from './meadow';
import { AuroraforestDiorama, AURORAFOREST_POINT_ANCHORS } from './auroraforest';
import { LakeDiorama, LAKE_POINT_ANCHORS } from './lake';
import { HarborDiorama, HARBOR_POINT_ANCHORS } from './harbor';
import { SnowfieldDiorama, SNOWFIELD_POINT_ANCHORS } from './snowfield';

export type { ChapterDiorama, PointAnchor };
export { DioramaBase };

/** Per-env MV directives applied centrally by createDiorama(). */
interface ArtDirective {
  /** Cel ramp overrides; light direction mirrors palette.sky.glowDirection. */
  cel?: CelShadeOptions;
  /** Inverted-hull outline overrides. */
  outline?: InkOutlineParams;
  /**
   * Painted-cloud params; constructed only when `artQuality.paintedSky` is
   * on (one-time ~150 ms canvas texture). Omit = no cloud bank.
   */
  clouds?: PaintedCloudLayerParams | null;
}

/**
 * The v2 look per chapter, keyed by palette family (story-bible-v2 §4.2):
 * rainfield ultramarine rain w/ cold indigo shadows + faint gold rim
 * (breaking-gold promise); meadow honey dusk showcase, plum-navy shadows,
 * gold rims, painterly cloud tiers; auroraforest near-black, blue-green
 * shadows, restrained aurora-tinted rim, no clouds under canopy; lake
 * moonlit violet mirror — silver-blue rims ONLY (moonlight never warm),
 * mirror-calm sky; harbor 雨晴るる reward light — brighter gold rims +
 * warm-lit cloud bank as the rain breaks; snowfield moonlight column —
 * silver-blue rims, navy-indigo shadows, clear cold night.
 */
const ART_V2: Readonly<Record<EnvKey, ArtDirective>> = Object.freeze({
  rainfield: {
    cel: {
      lightDirection: [0.25, 0.5, -0.15],
      shadowTint: '#3a4a68',
      bands: 3,
      rimStrength: 0.22,
      rimColor: '#ffd9a0',
    },
    outline: { thickness: 0.032, color: '#10141f' },
  },
  meadow: {
    cel: {
      lightDirection: [-0.45, 0.35, -0.4],
      shadowTint: '#454168',
      bands: 3,
      rimStrength: 0.35,
      rimColor: '#ffd9a0',
    },
    outline: { thickness: 0.034, color: '#14101f' },
    clouds: { radius: 340, count: 10, seed: 7 },
  },
  auroraforest: {
    cel: {
      lightDirection: [0.3, 0.6, -0.5],
      shadowTint: '#16283c',
      bands: 3,
      rimStrength: 0.18,
      rimColor: '#a8ffd8',
    },
    outline: { thickness: 0.03, color: '#0a0e16' },
  },
  lake: {
    cel: {
      lightDirection: [-0.2, 0.65, -0.4],
      shadowTint: '#26204e',
      bands: 3,
      rimStrength: 0.3,
      rimColor: '#cfe4ff',
    },
    outline: { thickness: 0.032, color: '#0e1220' },
    clouds: null,
  },
  harbor: {
    cel: {
      lightDirection: [0.55, 0.4, -0.3],
      shadowTint: '#39456a',
      bands: 3,
      rimStrength: 0.42,
      rimColor: '#ffdfae',
    },
    outline: { thickness: 0.034, color: '#12141f' },
    clouds: { radius: 360, count: 12, seed: 12, color: '#f2ead8' },
  },
  snowfield: {
    cel: {
      lightDirection: [0.0, 0.5, -1.0],
      shadowTint: '#33436a',
      bands: 3,
      rimStrength: 0.32,
      rimColor: '#dff4ff',
    },
    outline: { thickness: 0.03, color: '#101623' },
    clouds: null,
  },
});

/**
 * Retrofit one freshly-built diorama with the art-pipeline v2 look. Cel
 * first (tags meshes `isCelShaded`), then ink shells (read that tag), then
 * painted clouds behind everything (renderOrder -80 vs sky -100). Every
 * step respects its quality flag; handles/primitives ride DioramaBase's
 * external composition entries for teardown.
 */
function withArtV2<T extends DioramaBase>(diorama: T, key: EnvKey): T {
  const art = ART_V2[key];
  if (art.cel !== undefined) {
    diorama.trackHandle(applyCelShade(diorama.object, art.cel));
  }
  if (art.outline !== undefined) {
    diorama.trackHandle(addInkOutline(diorama.object, art.outline));
  }
  if (artQuality.paintedSky && art.clouds != null) {
    diorama.adopt(new PaintedCloudLayer(art.clouds));
  }
  return diorama;
}

/** Build the full chapter scene for an envKey (with the v2 pass applied). */
export function createDiorama(envKey: EnvKey): ChapterDiorama {
  switch (envKey) {
    case 'rainfield':
      return withArtV2(new RainfieldDiorama(), 'rainfield');
    case 'meadow':
      return withArtV2(new MeadowDiorama(), 'meadow');
    case 'auroraforest':
      return withArtV2(new AuroraforestDiorama(), 'auroraforest');
    case 'lake':
      return withArtV2(new LakeDiorama(), 'lake');
    case 'harbor':
      return withArtV2(new HarborDiorama(), 'harbor');
    case 'snowfield':
      return withArtV2(new SnowfieldDiorama(), 'snowfield');
  }
}

/** Suggested message-point anchors per envKey (order matches CHAPTERS). */
export const DIORAMA_POINT_ANCHORS: Readonly<
  Record<EnvKey, readonly PointAnchor[]>
> = Object.freeze({
  rainfield: RAINFIELD_POINT_ANCHORS,
  meadow: MEADOW_POINT_ANCHORS,
  auroraforest: AURORAFOREST_POINT_ANCHORS,
  lake: LAKE_POINT_ANCHORS,
  harbor: HARBOR_POINT_ANCHORS,
  snowfield: SNOWFIELD_POINT_ANCHORS,
});
