/**
 * ColorScript.ts — restrained per-chapter art direction tables.
 *
 * One palette per chapter envKey (see docs/design-vision.md chapter table).
 * Palettes drive SkyGradient / WaterPlane / fog / bloom tuning so every
 * chapter stays inside its own colour key:
 *
 *   rainfield    grey-blue rain, quitting-music gloom
 *   meadow       late-summer grass at a warm dusk edge
 *   auroraforest pine silhouettes under green aurora ribbons
 *   lake         violet night, stars doubled in mirror water
 *   harbor       Visby-style ring-wall port, colored facades + lighthouse
 *   snowfield    icy Baltic shore under faint dawn — the wooden chest finale
 *
 * v2 regrade (docs/art-pipeline-v2.md): palettes pushed toward the
 * Yorushika-MV key — ultramarine-indigo bases, dusk-gold horizons, blue-
 * leaning haze — and the 夜紛い DAWN_PALETTE added for the finale blend
 * (consumed via getDawnPalette(), deliberately NOT an EnvKey). Refine
 * further during composition passes without changing this file's API.
 */
import * as THREE from 'three';

export type EnvKey =
  | 'rainfield'
  | 'meadow'
  | 'auroraforest'
  | 'lake'
  | 'harbor'
  | 'snowfield';

export interface ChapterPalette {
  notes: string;
  sky: {
    top: string;
    horizon: string;
    ground: string;
    glowColor: string;
    glowDirection: [number, number, number];
    glowStrength: number;
  };
  fog: { color: string; near: number; far: number };
  bloom: { strength: number; radius: number; threshold: number };
  ambient: { sky: string; ground: string; intensity: number };
  /** Present when the chapter has a water plane. */
  water?: { deep: string; sparkle: number };
  /** Optional renderer tone-mapping exposure hint. */
  exposure?: number;
  /**
   * rev5 MV pass — per-chapter film-grade split-tone (FilmGrade uniforms).
   * The shadow lift colour is the chapter's "night air" tone: blacks never
   * crush to video black, they sink into that chapter's atmosphere.
   */
  grade?: {
    shadowLiftColor: string;
    shadowLift: number;
    vignette?: number;
    grain?: number;
    chroma?: number;
  };
}

export const COLOR_SCRIPTS: Readonly<Record<EnvKey, ChapterPalette>> = Object.freeze({
  rainfield: {
    notes: 'rainy departure platform — ultramarine-grey night, one sodium-warm lamp (出发的雨夜)',
    sky: { top: '#202b40', horizon: '#46586a', ground: '#10151c', glowColor: '#9fb6cc', glowDirection: [0.4, 0.55, -0.2], glowStrength: 0.4 },
    fog: { color: '#29394d', near: 18, far: 130 },
    bloom: { strength: 0.55, radius: 0.7, threshold: 0.62 },
    ambient: { sky: '#3a4a5c', ground: '#1a2028', intensity: 0.5 },
    water: undefined,
    exposure: 1.0,
    grade: { shadowLiftColor: '#1e2c3e', shadowLift: 0.06, vignette: 0.46, grain: 0.055 },
  },
  meadow: {
    notes: 'late-summer grass — indigo-to-violet dusk, honey white-night band (忧一乗 × 夕凪、某、花惑い)',
    sky: { top: '#242a5e', horizon: '#cf9160', ground: '#131822', glowColor: '#ffd9a0', glowDirection: [-0.5, 0.35, -0.4], glowStrength: 0.6 },
    fog: { color: '#453b52', near: 22, far: 160 },
    bloom: { strength: 0.6, radius: 0.75, threshold: 0.58 },
    ambient: { sky: '#4a4066', ground: '#241f1a', intensity: 0.55 },
    water: undefined,
    exposure: 1.05,
    grade: { shadowLiftColor: '#2c2447', shadowLift: 0.05, vignette: 0.4, grain: 0.045 },
  },
  auroraforest: {
    notes: 'pine forest — green aurora curtains over blue-black night; chapel keeps one candle-warm lamp (森の教会)',
    sky: { top: '#050d18', horizon: '#0c2438', ground: '#03070c', glowColor: '#bcd8ff', glowDirection: [0.3, 0.6, -0.5], glowStrength: 0.5 },
    fog: { color: '#08131e', near: 16, far: 118 },
    bloom: { strength: 0.62, radius: 0.8, threshold: 0.58 },
    ambient: { sky: '#12293c', ground: '#050a10', intensity: 0.45 },
    water: undefined,
    exposure: 1.0,
    grade: { shadowLiftColor: '#0e2233', shadowLift: 0.055, vignette: 0.48, grain: 0.042 },
  },
  lake: {
    notes: 'mirror lake — violet night, stars doubled in still water',
    sky: { top: '#131031', horizon: '#3b3468', ground: '#0a0916', glowColor: '#cfd6ff', glowDirection: [-0.2, 0.65, -0.4], glowStrength: 0.6 },
    fog: { color: '#1a1736', near: 30, far: 200 },
    bloom: { strength: 0.7, radius: 0.85, threshold: 0.55 },
    ambient: { sky: '#2c2850', ground: '#0d0c1a', intensity: 0.5 },
    water: { deep: '#091126', sparkle: 0.9 },
    exposure: 1.0,
    grade: { shadowLiftColor: '#1c1840', shadowLift: 0.07, vignette: 0.44, grain: 0.035 },
  },
  harbor: {
    notes: 'Visby-inspired ring-wall port — ochre-red/pale-yellow/dark-green facades, sea-gate tower, lighthouse; deep blue + lantern amber (雨晴るる)',
    sky: { top: '#0c1829', horizon: '#2e5272', ground: '#0a0f16', glowColor: '#ffdfae', glowDirection: [0.55, 0.4, -0.3], glowStrength: 0.58 },
    fog: { color: '#152b42', near: 20, far: 158 },
    bloom: { strength: 0.75, radius: 0.75, threshold: 0.52 },
    ambient: { sky: '#2c4260', ground: '#141018', intensity: 0.55 },
    water: { deep: '#0c1524', sparkle: 0.35 },
    exposure: 1.0,
    grade: { shadowLiftColor: '#232a44', shadowLift: 0.06, vignette: 0.42, grain: 0.05 },
  },
  snowfield: {
    notes: 'icy Baltic shore — abyssal navy, cyan moonlight column on the water behind the chest, pre-dawn rose line (エイミー × 海底、月明かり)',
    sky: { top: '#111d38', horizon: '#b57f83', ground: '#aab6c8', glowColor: '#bfe8ff', glowDirection: [0.0, 0.5, -1.0], glowStrength: 0.8 },
    fog: { color: '#93a4bc', near: 26, far: 170 },
    bloom: { strength: 0.5, radius: 0.7, threshold: 0.72 },
    ambient: { sky: '#8fa0bd', ground: '#5a6675', intensity: 0.75 },
    water: { deep: '#07101f', sparkle: 1.2 },
    exposure: 1.05,
    grade: { shadowLiftColor: '#2a3350', shadowLift: 0.05, vignette: 0.38, grain: 0.04 },
  },
});

/**
 * 夜紛い finale grade — the burning "fake-night" horizon (story-bible-v2
 * §4.3: dusk masquerading as night, NO clean horizon; §9 FINALE STAGING: her
 * departure-platform abstraction wears this grade while his end keeps the
 * snowfield cues). Violet-indigo dome bleeding straight into ember gold;
 * water/sparkle cues ported from snowfield so t7's dawn blend keeps the
 * tide-line logic. Deliberately NOT an EnvKey: consumed by the finale
 * choreography via getDawnPalette() + applyEnvironment(), never registered
 * in SceneManager.
 */
export const DAWN_PALETTE: Readonly<ChapterPalette> = Object.freeze({
  notes: '夜紛い dusk-as-night — violet-indigo bleeding into ember-gold horizon burn, snowfield water cues ported',
  sky: { top: '#181430', horizon: '#c96a4a', ground: '#8f96ac', glowColor: '#ffb27a', glowDirection: [0.0, 0.32, -1.0], glowStrength: 0.85 },
  fog: { color: '#6f6386', near: 24, far: 165 },
  bloom: { strength: 0.62, radius: 0.82, threshold: 0.6 },
  ambient: { sky: '#7c6f92', ground: '#565d70', intensity: 0.7 },
  water: { deep: '#0a1226', sparkle: 1.1 },
  exposure: 1.06,
} satisfies ChapterPalette);

/** Finale-only palette accessor (kept out of EnvKey on purpose — see above). */
export function getDawnPalette(): ChapterPalette {
  return DAWN_PALETTE;
}

/** Palette lookup with exhaustive key checking at the call site. */
export function getPalette(envKey: EnvKey): ChapterPalette {
  return COLOR_SCRIPTS[envKey];
}

/** Convenience: scene fog straight from the palette. */
export function applyEnvironment(scene: THREE.Scene, palette: ChapterPalette): void {
  scene.fog = new THREE.Fog(
    new THREE.Color(palette.fog.color),
    palette.fog.near,
    palette.fog.far,
  );
}

/** Map a palette onto SkyGradientParams (keeps sky/water/fog coherent). */
export function skyParams(palette: ChapterPalette): {
  topColor: string;
  horizonColor: string;
  groundColor: string;
  glowColor: string;
  glowDirection: [number, number, number];
  glowStrength: number;
} {
  return {
    topColor: palette.sky.top,
    horizonColor: palette.sky.horizon,
    groundColor: palette.sky.ground,
    glowColor: palette.sky.glowColor,
    glowDirection: palette.sky.glowDirection,
    glowStrength: palette.sky.glowStrength,
  };
}

/**
 * Map a palette onto WaterPlaneParams, or undefined when the chapter has no
 * water. Keeps reflection ramp matched to the chapter sky automatically.
 */
export function waterParams(
  palette: ChapterPalette,
): {
  colorDeep: string;
  skyTop: string;
  skyHorizon: string;
  moonDir: [number, number, number];
  moonColor: string;
  sparkle: number;
  fogColor: string;
  fogNear: number;
  fogFar: number;
} | undefined {
  if (!palette.water) return undefined;
  return {
    colorDeep: palette.water.deep,
    skyTop: palette.sky.top,
    skyHorizon: palette.sky.horizon,
    moonDir: palette.sky.glowDirection,
    moonColor: palette.sky.glowColor,
    sparkle: palette.water.sparkle,
    fogColor: palette.fog.color,
    fogNear: palette.fog.near,
    fogFar: palette.fog.far,
  };
}
