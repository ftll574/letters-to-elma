import type * as THREE from 'three';

/** Environment keys matching the chapter table in docs/design-vision.md. */
export type EnvKey =
  | 'rainfield'
  | 'meadow'
  | 'auroraforest'
  | 'lake'
  | 'harbor'
  | 'snowfield';

/** Audio/visual cue keys shared by narrative data, world FX and the audio engine. */
export type MotifKey =
  | 'rain'
  | 'aurora'
  | 'fireflies'
  | 'sea'
  | 'lake'
  | 'snow'
  | 'dawn';

/**
 * Playable cast for the v2 dual-route system ('ROUTES' in src/data/chapters.ts).
 * Engine-owned union lives here on neutral ground: gameplay/route.ts re-exports
 * it and the story data layer imports the type only — no runtime coupling.
 */
export type CharacterKey = 'amy' | 'elma';

/**
 * Data contract from docs/design-vision.md §Data contract.
 * src/data/chapters.ts (story-weaver) implements exactly this shape.
 */
export interface MessagePointData {
  id: string;
  /** Approach hint, zh-Hant, ≤ 12 chars. */
  label: string;
  letterTitle: string;
  letterBody: string[];
  motif?: MotifKey;
}

export interface ChapterData {
  id: string;
  title: string;
  subtitle: string;
  envKey: EnvKey;
  introLine: string;
  points: MessagePointData[];
  outroText?: string;
}

/**
 * Runtime source of narrative content. t3 registers a demo source
 * (src/core/demo-chapters.ts); t9 integration swaps in src/data/chapters.ts.
 */
export interface ChapterSource {
  readonly gameTitle: string;
  readonly gameTitleEn: string;
  readonly chapters: readonly ChapterData[];
  readonly finaleText: readonly string[];
}

/** Context handed to ChapterEnv lifecycle methods. */
export interface EnvContext {
  /** Fresh group created per activation — add all objects here. */
  group: THREE.Group;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
}

export interface EnvFrameContext extends EnvContext {
  dt: number;
  elapsed: number;
}

/**
 * A chapter environment — the interface scene-artist implements per diorama
 * under src/world/**, registered with SceneManager.registerEnv().
 *
 * Lifecycle contract:
 * - build(): create every object inside ctx.group; may set scene.background/fog
 *   (restore/clean them in destroy()).
 * - update(): per-frame animation. MUST NOT allocate — reuse module-scope or
 *   field-scratch vectors and write directly into existing BufferAttributes
 *   (QA budget: zero steady-state allocations).
 * - destroy(): remove and dispose everything created in build(), including
 *   geometries, materials and env-owned textures.
 */
export interface ChapterEnv {
  /** Registry key; equals the chapter `envKey` for real chapters. */
  readonly key: string;
  /** World-space camera dolly waypoints (≥ 2). Authored per diorama. */
  readonly cameraPath: readonly THREE.Vector3[];
  /** Optional anchor positions for message points keyed by point id. */
  readonly pointAnchors?: ReadonlyMap<string, THREE.Vector3>;
  build(ctx: EnvContext): void;
  update?(ctx: EnvFrameContext): void;
  destroy(ctx: EnvContext): void;
}
