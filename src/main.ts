import * as THREE from 'three';
import {
  AudioEngine,
  InputController,
  InteractionSystem,
  Loop,
  PostFX,
  SceneManager,
  UIController,
  installDebugHook,
} from './core';
import type {
  ChapterData,
  ChapterEnv,
  ChapterSource,
  CharacterKey,
  EnvContext,
  EnvFrameContext,
  EnvKey,
  FootstepSurface,
  InteractivePoint,
  MotifKey,
  DebugArtFlags,
  DebugArtTier,
} from './core';
import {
  PhotoMode,
  SaveManagerV2,
  ShardInventory,
  ShardPickupSystem,
  WalkController,
  type WalkBounds,
  CASTS,
  FINALE_CUE_SCRIPTS,
  FinaleDirector,
  NARRATIVE_ENV_KEYS,
  RouteMachine,
  asEnvKeys,
  isCharacterKey,
  pickCast,
} from './gameplay';
import type {
  PersistedPhoto,
  PhotoTarget,
  SaveStateV2,
  ShardPlacement,
} from './gameplay';
import {
  applyEnvironment,
  artQuality,
  getDawnPalette,
  getPalette,
  getRadialGlowTexture,
  LanternPoint,
  setArtQuality,
} from './world/fx';
import { createDiorama, DIORAMA_POINT_ANCHORS, type ChapterDiorama } from './world/chapters';
import type { FinaleCueTable } from './world/chapters/types';
import {
  CHAPTERS,
  FINALE_TEXT,
  GAME_TITLE,
  GAME_TITLE_EN,
  SHARDS,
} from './data/chapters';
import type { ChapterDataV2, ShardData } from './data/chapters';
import './styles.css';

/**
 * 「致艾爾瑪的信 — Letters to Elma」 boot entry + game orchestration.
 *
 * Wires the core systems together (loop, walk, input, scenes, interaction,
 * UI, save, post-fx, audio) with the real narrative data and the six chapter
 * dioramas delivered by story-weaver / scene-artist.
 */

const DPR_CAP = 2;
const POINT_RADIUS = 2.4;
/**
 * F6: minimum on-screen hold (ms) for the end-of-chapter unread hint before
 * the transition handoff starts. The toast previously rode straight into
 * the fade and was unreadable; this is a reading beat, not motion — the
 * same value applies under prefers-reduced-motion.
 */
const HINT_HOLD_MS = 1600;
/** Idle seconds before the once-per-chapter "hold W" nudge (pure-manual walking). */
const IDLE_NUDGE_SECONDS = 8;
/** Cinematic idle: HUD chrome melts away after this many still seconds. */
const CINEMATIC_IDLE_SECONDS = 4;
/**
 * Finale choreography (story.md §4 演出順序) now runs on the shared
 * gameplay/finale.ts FinaleDirector — cue ids + v1-verbatim timings live in
 * FINALE_CUE_TIMINGS there, per-cast cue sheets in FINALE_CUE_SCRIPTS. This
 * module only registers each finale env's cue surface (DioramaEnv.finaleCues)
 * plus the engine-owned fog/bloom companion grade below.
 */
/** Data-id coupling: activating this message point pops the chest lid open. */
const FINALE_CHEST_POINT_ID = 'ch5-chest-1';
// v3: pointer look-offset consts removed — superseded by full drag-to-look
// inside WalkController (applied post-lookAt each tick, springs home on
// release; reduced-motion disables the layer entirely).

/* Item 9a (scene-artist spec §3): live reverse-lookup label for
 * __ELMA_DEBUG__.art.tierLabel() — derives straight from the flags singleton
 * on every read, so it can never go stale and names override-made flag
 * combinations 'custom'. Zero alloc. */
function artTierLabel(f: DebugArtFlags): DebugArtTier {
  if (f.celShading && f.outlines && f.paintedSky && f.filmGrain && f.vignette && f.chromaBleed) {
    return 'high';
  }
  if (!f.outlines && !f.chromaBleed && f.celShading && f.paintedSky && f.filmGrain && f.vignette) {
    return 'medium';
  }
  if (!f.celShading && !f.outlines && !f.paintedSky && !f.filmGrain && !f.chromaBleed && f.vignette) {
    return 'low';
  }
  return 'custom';
}

/**
 * Engine-owned companion grade while a diorama's DawnGrade blends (both
 * dioramas declare scene.fog + bloom OUT of scope — integration eases them).
 * snowfield = his soft pre-dawn rose (v1 values verbatim); rainfield uses
 * DAWN_PALETTE (夜紛い burning horizon) resolved at runtime via
 * getDawnPalette() — deliberately NOT an EnvKey, no SceneManager ripple.
 */
const FOG_DAWN = '#a99ba8';
const BLOOM_DAWN = { strength: 0.44, radius: 0.78, threshold: 0.78 };

/** All six diorama keys, in narrative order. */
const ENV_KEYS: readonly EnvKey[] = [
  'rainfield',
  'meadow',
  'auroraforest',
  'lake',
  'harbor',
  'snowfield',
];

/**
 * Per-chapter walk splines (integration camerawork). Waypoints are authored
 * against each diorama's layout and DIORAMA_POINT_ANCHORS so the dolly passes
 * within prompt range of every message point; waypoint y IS the camera (eye)
 * height (~1.5–1.8) and is used directly — WalkController adds no eye offset
 * (F1 fix: the old +1.6 double-count flew the camera ~3.1–3.4u high).
 */
const CHAPTER_PATHS: Record<EnvKey, readonly (readonly [number, number, number])[]> = {
  // Platform walk: lamp → ticket → note → bench/case, easing past the rails.
  rainfield: [
    [-2.0, 1.6, 3.4],
    [-3.8, 1.5, 1.2],
    [-4.9, 1.5, -0.6],
    [-5.8, 1.6, -1.9],
    [-6.6, 1.7, -3.4],
  ],
  // Grass sea: drift toward the photo tree, then back across the fireflies.
  meadow: [
    [0, 1.6, 7],
    [2.2, 1.5, -1],
    [3.0, 1.6, -7.5],
    [-0.5, 1.7, -14.5],
    [-6, 1.8, -20],
    [-11, 2.0, -24.5],
  ],
  // Forest corridor between the pine walls, ending before the chapel door.
  auroraforest: [
    [-1.5, 1.6, -4],
    [-2.2, 1.5, -11],
    [0, 1.6, -19],
    [-1.2, 1.7, -27],
    [-0.5, 1.6, -32.5],
    [0.8, 1.8, -37.5],
  ],
  // Shore loop hugging the waterline, out to the beached rowboat.
  lake: [
    [1, 1.7, 12],
    [-2.5, 1.5, 2],
    [-4.5, 1.5, -3],
    [0.5, 1.6, -3.5],
    [6.5, 1.5, 4],
    [8, 1.55, 7.5],
  ],
  // Quay S-curve: alley lamp → facade row → rear lane post → sea view →
  // lighthouse spit. Every message anchor gets a close approach (<2.4).
  harbor: [
    [0, 1.6, 2],
    [1, 1.5, -4.5],
    [-4, 1.55, -7],
    [1, 1.5, -9.5],
    [-2, 1.5, -17],
    [8.5, 1.6, -16.5],
    [13.5, 1.65, -22.5],
  ],
  // The final solemn walk down the moonlight column, stopping before the chest.
  snowfield: [
    [0, 1.7, 12],
    [0.8, 1.6, 5],
    [-0.6, 1.5, -3],
    [1.4, 1.5, -13],
    [-1.2, 1.6, -22],
    [0.3, 1.7, -29.2],
  ],
};

/**
 * Integration-side anchor adjustments (scene-artist's docblock invites this).
 * Lake's suggested ch3-stars/ch3-name anchors float 6–16 units OFFSHORE over
 * the water plane — unreachable by any walkable camera pose, which would
 * soft-lock the chapter's star count. Message points are invisible trigger
 * volumes (no world mesh), so we project them back onto the near waterline
 * where the dolly actually passes; the mirrored-stars vista itself is
 * unchanged scenery.
 */
const ANCHOR_OVERRIDES: Record<string, readonly [number, number, number]> = {
  'ch3-stars-1': [-4, 0.9, -2],
  'ch3-name-1': [1.5, 0.9, -2.5],
};

/** Runtime-safe narrowing of data-file motif strings onto the MotifKey union. */
const MOTIF_KEYS: readonly MotifKey[] = ['rain', 'aurora', 'fireflies', 'sea', 'lake', 'snow', 'dawn'];

function toMotif(v: string | undefined): MotifKey | undefined {
  for (let i = 0; i < MOTIF_KEYS.length; i++) {
    if (MOTIF_KEYS[i] === v) return v as MotifKey;
  }
  return undefined;
}

/** envKey → default motif when a chapter's points carry no explicit motif. */
const ENV_MOOD: Record<EnvKey, MotifKey> = {
  rainfield: 'rain',
  meadow: 'fireflies',
  auroraforest: 'aurora',
  lake: 'lake',
  harbor: 'sea',
  snowfield: 'snow',
};

function chapterMood(ch: ChapterData): MotifKey {
  for (let i = 0; i < ch.points.length; i++) {
    const m = toMotif(ch.points[i].motif);
    if (m !== undefined) return m;
  }
  return ENV_MOOD[ch.envKey];
}

/**
 * Footstep timbre per environment (audio v2 updateFootsteps surface colour).
 * Grouping per captain spec: soft = meadow/auroraforest, hard = harbor /
 * rainfield platform / lake shore, snow = snowfield. The five timbres are a
 * finer-grained superset of those three classes.
 */
const SURFACE_BY_ENV: Record<EnvKey, FootstepSurface> = {
  rainfield: 'wet', // rain-slick platform stone (hard class)
  meadow: 'grass',
  auroraforest: 'wood', // pine-needle boardwalk read (soft class)
  lake: 'gravel', // pebbled lakeshore (hard class, was 'grass')
  harbor: 'gravel', // quay stone
  snowfield: 'snow',
};

/**
 * v3 free-roam: soft walkable circle per chapter, matched to each diorama's
 * ground disc / shore shelf so the player glides on land instead of wading
 * over sea planes (lake/harbor/snowfield shelves sit offset from origin).
 */
const WALK_BOUNDS: Record<EnvKey, WalkBounds> = {
  rainfield: { x: 0, z: 0, r: 56 },
  meadow: { x: 0, z: 0, r: 66 },
  auroraforest: { x: 0, z: 0, r: 56 },
  lake: { x: 0, z: 20, r: 22 },
  // rev5 field-measured: harbor path reaches (13.5,-22.5) = 26.2 from the
  // origin quay; snowfield's reversed spawn sits at z=-29.2 — both old
  // values were too tight and fought the player at the rims.
  harbor: { x: 0, z: 0, r: 30 },
  snowfield: { x: 0, z: -8, r: 34 },
};

/**
 * Bridge the data file's v2 structural type (per-cast letters/titles, motif?:
 * string) onto the engine's narrowed single-run shape with runtime validation —
 * unknown motifs fall back to the env default at mood-selection time instead of
 * poisoning the type system. Cast passed explicitly (t7 swaps the argument).
 */
function adaptChapters(src: readonly ChapterDataV2[], cast: CharacterKey): ChapterData[] {
  const out: ChapterData[] = [];
  for (let c = 0; c < src.length; c++) {
    const ch = src[c];
    const titles = ch.titles[cast];
    const points: ChapterData['points'] = [];
    for (let p = 0; p < ch.points.length; p++) {
      const d = ch.points[p];
      if (d.onlyIn !== undefined && d.onlyIn !== cast) continue;
      let letter = d.letters[cast];
      if (letter === undefined) {
        // Contract rule: missing side falls back to the other cast + warn.
        letter = d.letters['amy'] ?? d.letters['elma'];
        if (letter !== undefined) {
          console.warn(
            `[chapters] point ${d.id} missing '${cast}' letter — fell back to other cast`,
          );
        }
      }
      if (letter === undefined) continue; // both sides absent — data bug
      points.push({
        id: d.id,
        label: d.label,
        letterTitle: letter.title,
        letterBody: letter.body.slice(),
        motif: toMotif(d.motif),
      });
    }
    out.push({
      id: ch.id,
      title: titles.title,
      subtitle: titles.subtitle,
      envKey: ch.envKey,
      introLine: ch.intro[cast],
      points,
      outroText: ch.outro?.[cast],
    });
  }
  return out;
}

function createSource(cast: CharacterKey): ChapterSource {
  return {
    gameTitle: GAME_TITLE,
    gameTitleEn: GAME_TITLE_EN,
    chapters: adaptChapters(CHAPTERS, cast),
    finaleText: FINALE_TEXT[cast],
  };
}

/**
 * Deterministic shard world placement (t9 prep): each shard sits ON its
 * environment's walk rail, spread evenly across the waypoint list, so the
 * pickup scanner (radius 2.0) always triggers for a rail-following player.
 * Diorama-independent by design — t5/t7 may re-anchor shards to scene props.
 */
function buildShardPlacements(cast: CharacterKey): ShardPlacement[] {
  const out: ShardPlacement[] = [];
  const list: readonly ShardData[] = SHARDS[cast];
  // Count shards per env so each group spreads across its own rail.
  const perEnv = new Map<EnvKey, number>();
  for (let i = 0; i < list.length; i++) {
    const k = list[i].envKey;
    perEnv.set(k, (perEnv.get(k) ?? 0) + 1);
  }
  const seen = new Map<EnvKey, number>();
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const path = CHAPTER_PATHS[s.envKey];
    if (path === undefined) continue;
    const idxInEnv = seen.get(s.envKey) ?? 0;
    seen.set(s.envKey, idxInEnv + 1);
    const n = perEnv.get(s.envKey) ?? 1;
    const seg = ((idxInEnv + 1) / (n + 1)) * (path.length - 1);
    const a = Math.floor(seg);
    const f = seg - a;
    const p0 = path[a];
    const p1 = path[Math.min(a + 1, path.length - 1)];
    out.push({
      id: s.id,
      label: s.label,
      position: new THREE.Vector3(
        p0[0] + (p1[0] - p0[0]) * f,
        Math.max(p0[1], p1[1]) + 0.2,
        p0[2] + (p1[2] - p0[2]) * f,
      ),
    });
  }
  return out;
}

/**
 * Adapter presenting scene-artist's ChapterDiorama lifecycle (object / update
 * / dispose) as the engine's ChapterEnv contract (build / update / destroy),
 * carrying the integration camera spline and the suggested point anchors.
 */
class DioramaEnv implements ChapterEnv {
  readonly key: EnvKey;
  readonly cameraPath: THREE.Vector3[];
  readonly pointAnchors: ReadonlyMap<string, THREE.Vector3>;

  /**
   * Built FRESH on every build(): dispose() consumes the previous instance
   * (trash empties children), so re-entering the SAME envKey — e.g. the
   * select-screen backdrop → amy's rainfield prologue — must not reuse a
   * disposed subtree. SceneManager.switchTo has no same-key guard by design.
   */
  private diorama: ChapterDiorama | null = null;
  /** Memory-lights at the message anchors (visual layer for prompts). */
  private readonly lanternList: LanternPoint[] = [];
  /** Primitives needing DPR refresh on resize (duck-typed contract). */
  private readonly ratioTargets: Array<{ setPixelRatio(ratio: number): void }> = [];

  constructor(key: EnvKey) {
    this.key = key;

    this.cameraPath = CHAPTER_PATHS[key].map((p) => new THREE.Vector3(p[0], p[1], p[2]));

    const anchors = new Map<string, THREE.Vector3>();
    const suggested = DIORAMA_POINT_ANCHORS[key];
    for (let i = 0; i < suggested.length; i++) {
      const a = suggested[i];
      const o = ANCHOR_OVERRIDES[a.id];
      if (o !== undefined) {
        anchors.set(a.id, new THREE.Vector3(o[0], o[1], o[2]));
      } else {
        anchors.set(a.id, new THREE.Vector3(a.pos[0], a.pos[1], a.pos[2]));
      }
    }
    this.pointAnchors = anchors;
  }

  build(ctx: EnvContext): void {
    const diorama = createDiorama(this.key);
    this.diorama = diorama;
    ctx.group.add(diorama.object);
    applyEnvironment(ctx.scene, getPalette(this.key));

    // One-shot art state starts neutral on every fresh build (the previous
    // playthrough may have consumed the finale cues).
    const fader = diorama as unknown as { setSnowFade?: (t: number) => void };
    if (typeof fader.setSnowFade === 'function') fader.setSnowFade(1);
    const revealer = diorama as unknown as { setEnvelopeReveal?: (t: number) => void };
    if (typeof revealer.setEnvelopeReveal === 'function') revealer.setEnvelopeReveal(0);
    const liner = diorama as unknown as { setEnvelopeLines?: (t: number) => void };
    if (typeof liner.setEnvelopeLines === 'function') liner.setEnvelopeLines(0);
    const blender = diorama as unknown as { setDawnBlend?: (t: number) => void };
    if (typeof blender.setDawnBlend === 'function') blender.setDawnBlend(0);

    // Camera-follow weather (Rainfall/Snowfall declare the unique
    // followTarget property, null until integration claims it) and the
    // DPR-reactive primitive list — both via one boot-time traversal.
    const self = this;
    diorama.object.traverse((o) => {
      const w = o as unknown as { followTarget?: unknown };
      if (w.followTarget === null) w.followTarget = ctx.camera;
      const r = o as unknown as { setPixelRatio?: unknown };
      if (typeof r.setPixelRatio === 'function') {
        self.ratioTargets.push(r as { setPixelRatio(ratio: number): void });
      }
    });

    // Memory-lights: one LanternPoint per message anchor (override-aware).
    this.pointAnchors.forEach((pos, id) => {
      const l = new LanternPoint({ id });
      l.object.position.copy(pos);
      ctx.group.add(l.object);
      this.lanternList.push(l);
      this.ratioTargets.push(l);
    });
  }

  /** Zero-allocation per-frame pass-through (dioramas share the discipline). */
  update(ctx: EnvFrameContext): void {
    if (this.diorama === null) return;
    this.diorama.update(ctx.dt);
    for (let i = 0; i < this.lanternList.length; i++) {
      this.lanternList[i].update(ctx.dt);
    }
  }

  destroy(ctx: EnvContext): void {
    for (let i = 0; i < this.lanternList.length; i++) {
      const l = this.lanternList[i];
      ctx.group.remove(l.object);
      l.dispose();
    }
    this.lanternList.length = 0;
    this.ratioTargets.length = 0;
    if (this.diorama !== null) {
      ctx.group.remove(this.diorama.object);
      this.diorama.dispose();
      this.diorama = null;
    }
    if (ctx.scene.fog !== null) ctx.scene.fog = null;
  }

  getLantern(id: string): LanternPoint | undefined {
    for (let i = 0; i < this.lanternList.length; i++) {
      const l = this.lanternList[i];
      if (l.anchor.userData['interactId'] === id) return l;
    }
    return undefined;
  }

  applyPixelRatio(ratio: number): void {
    for (let i = 0; i < this.ratioTargets.length; i++) {
      this.ratioTargets[i].setPixelRatio(ratio);
    }
  }

  /** Drive the finale chest lid (true = open on the final letter, false =
   *  the 演出順序 close at credits time). No-op until the accessor exists. */
  applyChestLid(open: boolean): void {
    const d = this.diorama;
    if (d === null) return;
    const c = d as unknown as { chest?: { setOpened?: (v: boolean) => void } };
    if (c.chest !== undefined && typeof c.chest.setOpened === 'function') {
      c.chest.setOpened(open);
    }
  }

  /**
   * This env's finale cue surface (FinaleDirector registration table from
   * t5's finale-capable dioramas: snowfield all four cues w/ snowfall-fade
   * inverted internally; rainfield the three her script needs). Null when
   * not built or the wrapped diorama carries no cue table — the director
   * then warns on begin() per its contract (qa-plan S15 FAIL row).
   */
  finaleCues(): FinaleCueTable | null {
    const d = this.diorama;
    if (d === null) return null;
    const table = d as unknown as { finaleCues?: FinaleCueTable };
    return table.finaleCues ?? null;
  }
}

/** Owns every system and routes signals between them. */
class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly postfx: PostFX;
  private readonly loop = new Loop();
  private readonly input = new InputController();
  private readonly ui: UIController;
  /** Save v2 (migrates v1 saves in place; qa-plan S7 tolerant load). */
  private readonly saveMgr = new SaveManagerV2();
  private readonly smgr: SceneManager;
  private readonly envs: DioramaEnv[] = [];
  private readonly inter = new InteractionSystem();
  private readonly audio: AudioEngine;
  /** Per-cast adapted narrative source — rebuilt at every run start/resume. */
  private source: ChapterSource | null = null;
  /** Dual-route state machine: cast, traversal order, cursor, finale. */
  private readonly route = new RouteMachine(NARRATIVE_ENV_KEYS);
  /** Finale cue timeline driver (gameplay/finale.ts, t7 wiring). */
  private readonly finaleDirector = new FinaleDirector();

  // ── v2 gameplay systems (t3 modules, wired t9) ──
  /** Ground traversal driver (auto-walk keeps the v1 hands-free pacing). */
  private readonly walk = new WalkController({ parent: document.body });
  private readonly inventory = new ShardInventory();
  private readonly shardPickups = new ShardPickupSystem(this.inventory);
  private photo!: PhotoMode;

  private readonly discovered = new Set<string>();
  /** Casts seen across runs (restart preserves; union on persist). */
  private readonly seenCasts = new Set<CharacterKey>();
  /**
   * The active run's chapter list IN ROUTE ORDER (amy = narrative order,
   * elma = reversed). Every idx-based lookup (goToChapter/footsteps/finale)
   * reads this, so `chapterIndex` stays "position along the current route".
   */
  private ordered: ChapterData[] = [];
  /**
   * rev5 free-roam: soft light pillar marking the chapter exit (RPG-style
   * quest beacon). Built lazily, repositioned per chapter, hidden when the
   * chapter has no armed exit (finale chapter).
   */
  private exitBeacon: THREE.Group | null = null;
  private exitBeaconMat: THREE.MeshBasicMaterial | null = null;
  private beaconPhase = 0;
  private chapterIndex = 0;
  private transitioning = false;
  private finaleShown = false;
  private firstFramePending = true;
  /** Message point currently in prompt range (hover state for lanterns). */
  private hoverId: string | null = null;
  /** Prompt merge state — letter points outrank shards when both are close. */
  private pointPrompt: string | null = null;
  private shardPrompt: string | null = null;
  /** Photo viewfinder open (gates confirm/walk input). */
  private photoOpen = false;
  /** Boot-restored capturedTargets; merged into chapter target seeding. */
  private restoredCapturedTargets: string[] = [];
  /** Drawn-but-not-yet-confirmed cast (t10 reveal flow); null when idle. */
  private pendingRevealCast: CharacterKey | null = null;
  /** Reveal confirm handler kept between draw and confirm (t10). */
  private pendingRevealResolve: ((cast: CharacterKey) => void) | null = null;
  /** One-time onboarding card latch — mirrors save v2 `onboarded` (t4/g2). */
  private onboarded = false;
  /** Pure-manual walking (user-directed): stationary-time accumulator and
   * once-per-chapter latch for the "hold W" nudge. Rearmed in goToChapter. */
  private idleNudgeTimer = 0;
  private idleNudged = false;
  /** Cinematic idle: timestamp of the last genuine input (pointer/key/wheel).
   * HUD chrome hides only when the player is BOTH still AND not touching
   * anything, so a mouse moving toward a button always wakes the UI. */
  private lastInputAt = 0;
  /** F6: pending end-of-chapter handoff timer while the unread hint reads. */
  private hintHoldTimer = 0;
  /**
   * Dawn companion-grade tween state, snapshotted at finale T0 (wiring-time
   * allocs only; per-frame lerp is copy-in-place). Driven by the registered
   * 'dawn-blend' closure — see beginFinaleFx().
   */
  private fogFrom: THREE.Color | null = null;
  private readonly fogTo = new THREE.Color();
  private bloomFromStrength = 0;
  private bloomFromRadius = 0;
  private bloomFromThreshold = 0;
  /** Null until a finale registers its dawn-blend cue. */
  private dawnBloomTo: { strength: number; radius: number; threshold: number } | null = null;

  /* Item 9b (scene-artist spec §5): prealloc per-frame render stats, exposed
   * at __ELMA_DEBUG__.art.snapshot. Refreshed each tick right after the
   * composed frame finishes; renderer.info runs autoReset=false with a manual
   * reset before the pass chain so calls/tris are true whole-frame totals. */
  private readonly artSnap = {
    tier: 'high' as DebugArtTier,
    calls: 0,
    triangles: 0,
    programs: 0,
  };

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    // Item 9b / CP-7: default autoReset=true resets info at EVERY
    // renderer.render() call — i.e. every composer pass — so a read after the
    // frame only ever saw the final OutputPass quad (calls=1). Manage resets
    // manually around the pass chain instead (see tick).
    this.renderer.info.autoReset = false;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, DPR_CAP));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // far must clear the largest diorama sky sphere (snowfield/lake: r=420).
    this.camera = new THREE.PerspectiveCamera(
      58,
      window.innerWidth / window.innerHeight,
      0.1,
      600,
    );
    // N2: parent the camera into the graph so QA/CDP scene traversals (and
    // __ELMA_DEBUG__.camera) can read its live world pose; render() keeps
    // matrixWorld current as part of the normal scene update. SceneManager
    // only swaps per-env groups, so the camera persists across chapters.
    this.scene.add(this.camera);

    this.postfx = new PostFX(this.renderer, this.scene, this.camera);
    this.smgr = new SceneManager(this.scene, this.camera);
    for (let i = 0; i < ENV_KEYS.length; i++) {
      const env = new DioramaEnv(ENV_KEYS[i]);
      this.envs.push(env);
      this.smgr.registerEnv(env);
    }
    const initialPr = this.renderer.getPixelRatio();
    for (let i = 0; i < this.envs.length; i++) {
      this.envs[i].applyPixelRatio(initialPr);
    }
    this.ui = new UIController(document.body);
    // F4(b): boot always begins in a narrative surface (loading overlay →
    // reveal card), so start with the chrome hidden; syncWalkGate owns the
    // class from the first call on.
    document.body.classList.add('is-narrative');

    // ── Save v2 load / cast selection ──
    // No usable save → the cast-select screen decides the route (qa-plan S15
    // needs BOTH routes reachable deterministically); a valid v2 or
    // migrated-v1 state resumes RouteMachine directly.
    const loaded = this.saveMgr.load();
    if (loaded !== null) this.ui.setMuted(loaded.muted);

    // Photo gallery continuity survives restarts and pre-selection boots;
    // save v2 stores thumb URLs only, restored entries get synthetic ids
    // (collectible state lives in capturedTargets).
    const restoreThumbs: PersistedPhoto[] = (loaded?.photoThumbs ?? []).map((url, i) => ({
      id: `rst-${i}`,
      ts: 0,
      thumbDataUrl: url,
    }));
    this.photo = new PhotoMode({
      restore: restoreThumbs,
      parent: document.body,
      // F4(a): entering the viewfinder is blocked during every narrative
      // state (letter card, route entry/reveal, one-time onboarding card,
      // finale credits, scene transitions). Exiting stays always allowed.
      canToggle: () =>
        !this.ui.isOpen &&
        !this.ui.isSelectOpen &&
        !this.ui.isOnboardingOpen &&
        !this.finaleShown &&
        !this.transitioning,
    });
    // Photo-target capture ledger from save v2 (t7 brief item 3); merged
    // into setTargets' alreadyCaptured on every chapter build until restart.
    this.restoredCapturedTargets = loaded?.capturedTargets.slice() ?? [];

    // ── Generative audio (hardware init only AFTER first gesture — qa S1).
    // The select-screen click IS a gesture, so latching intent here still
    // initializes AudioContext on the user's very first interaction.
    this.audio = new AudioEngine(this.input.firstGesture);
    this.audio.start('rain', loaded?.muted ?? false);

    if (loaded !== null) {
      void this.resumeFromState(loaded);
    } else {
      // Living rainfield backdrop behind the select screen (no walk, no
      // message points); the picked cast triggers a full goToChapter build.
      this.smgr.switchTo('rainfield');
      const pal = getPalette('rainfield');
      this.postfx.setBloom(pal.bloom.strength, pal.bloom.radius, pal.bloom.threshold);
      this.camera.position.set(-2, 1.6, 3.4);
      this.camera.lookAt(-5, 1.3, -1);
      this.showCastSelect();
    }

    // Debug v2 (P4): getters close over the Game instance so QA reads LIVE
    // run state (cursor/shards/photos) rather than a boot-time snapshot.
    const game = this;
    /* Item 9a: art sub-object per scene-artist's interface spec (§1–§4).
     * Boot-once fixed handle (their sanctioned alternative to a per-access
     * literal) — zero steady-state alloc. The flat P4 list below stays
     * frozen; everything QA-facing lives under `art`. */
    const artHandle = {
      get quality(): typeof artQuality {
        return artQuality;
      },
      setQuality(preset: 'high' | 'medium' | 'low', overrides?: Partial<DebugArtFlags>) {
        // Spec §4 dual-layer passthrough: write the singleton AND push it
        // into the live composer, else grade uniforms never move. Returns
        // the live ref (setArtQuality semantics, §2).
        game.postfx.applyQuality(setArtQuality(preset, overrides));
        return artQuality;
      },
      tierLabel(): DebugArtTier {
        return artTierLabel(artQuality);
      },
      get snapshot() {
        return game.artSnap;
      },
    };
    /* F2 mode exposure (subtle, debug-only): mirrors the art-handle pattern
     * so QA can read the walk controller's auto-walk state without new UI.
     * Boot-once handle — zero steady-state alloc. */
    const walkHandle = {
      get autoWalk(): boolean {
        return game.walk.isAutoWalk();
      },
      /** rev5 free-roam QA: current exit point (null on the finale chapter). */
      getExit(): { x: number; y: number; z: number } | null {
        return game.walk.getExit();
      },
      /** rev5 free-roam QA: hard-teleport the player (verification only). */
      teleport(x: number, z: number): void {
        game.walk.debugTeleport(x, z);
      },
      /** rev5 free-roam QA: live gate state. */
      getEnabled(): boolean {
        return game.walk.isEnabled();
      },
    };
    installDebugHook({
      renderer: this.renderer,
      scene: this.scene,
      composer: this.postfx.composer,
      camera: this.camera,
      walk: walkHandle,
      get CHAPTERS() {
        // Null until a run starts (select screen up) — QA reads it mid-run.
        return game.source?.chapters ?? [];
      },
      get cast() {
        return game.cast;
      },
      get cursor() {
        return game.chapterIndex;
      },
      get order() {
        return game.route.order;
      },
      get shardCollected() {
        return game.inventory.size;
      },
      get shardTotal() {
        const c = game.cast;
        return c === null ? 0 : SHARDS[c].length;
      },
      get shardIds() {
        return game.inventory.toArray();
      },
      get photoThumbs() {
        return game.photo.persisted().length;
      },
      get capturedTargets() {
        return game.photo.capturedTargetIds();
      },
      /* Captain ruling (t7 close-out): the flat tier field reflects LIVE
       * QualityFlags state — S16 asserts through it after setArtQuality.
       * Frozen union is 'high'|'med'|'low'|null and has no 'custom', so
       * override-made flag combos report null (=indeterminate), never a
       * wrong tier. For the spelled-out label use art.tierLabel(). */
      get qualityTier(): 'high' | 'med' | 'low' | null {
        switch (artTierLabel(artQuality)) {
          case 'high':
            return 'high';
          case 'medium':
            return 'med';
          case 'low':
            return 'low';
          default:
            return null;
        }
      },
      art: artHandle,
    });

    this.wireSignals();

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.applyReducedMotion(mq.matches);
    mq.addEventListener('change', (e) => this.applyReducedMotion(e.matches));

    window.addEventListener('resize', this.onResizeBound);

    // Cinematic-idle input watch: any genuine interaction stamps the clock so
    // HUD chrome stays (or comes back) while the player is actually engaged.
    this.lastInputAt = performance.now();
    const markInput = (): void => {
      this.lastInputAt = performance.now();
    };
    for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const) {
      window.addEventListener(ev, markInput, { passive: true });
    }

    this.loop.add(this.tick);

    // Boot path already decided above: resumeFromState() drove the saved
    // chapter, or the select screen is up awaiting a cast pick.
    this.loop.start();
  }

  /* ── Orchestration ── */

  /** Active run's chapters in traversal order ([] until a run starts). */
  private get chapters(): readonly ChapterData[] {
    return this.ordered;
  }

  /** Selected cast, or null before pick/resume (select screen showing). */
  private get cast(): CharacterKey | null {
    return this.route.cast;
  }

  /**
   * Rebuild per-run state around a cast: adapt the data file for that cast,
   * reorder chapters along the route (amy forward / elma reversed), re-anchor
   * shard placements, shade the score. Call ONLY after RouteMachine knows
   * the cast (startAs/resume) — route.order drives the reorder.
   */
  private applyRunSetup(cast: CharacterKey): void {
    this.source = createSource(cast);
    const byEnv = new Map<EnvKey, ChapterData>();
    const adapted = this.source.chapters;
    for (let i = 0; i < adapted.length; i++) byEnv.set(adapted[i].envKey, adapted[i]);
    const ordered: ChapterData[] = [];
    const order = this.route.order;
    for (let i = 0; i < order.length; i++) {
      const ch = byEnv.get(order[i]);
      if (ch !== undefined) ordered.push(ch);
    }
    this.ordered = ordered;
    this.shardPickups.setPlacements(buildShardPlacements(cast));
    // Narrator-identity shade hook (bible §B).
    this.audio.setRouteShade(cast);
  }

  /** Fresh run from the select screen: startAs → full setup → chapter 0. */
  private startRunAs(cast: CharacterKey): void {
    const meta = this.route.startAs(cast);
    this.seenCasts.add(cast);
    this.applyRunSetup(cast);
    this.ui.setTagline(meta.tagline);
    void this.goToChapter(0, true);
  }

  /** Continue a loaded v2 / migrated-v1 save along its stored route. */
  private resumeFromState(state: SaveStateV2): void {
    // t4/g2: resumed runs already saw (or skipped) the one-time card —
    // absent flag on early v2 writes normalizes to false in save2.load().
    this.onboarded = state.onboarded === true;
    const order = asEnvKeys(state.order, ENV_KEYS);
    const meta = this.route.resume(state.cast, order, state.cursor);
    this.seenCasts.add(state.cast);
    for (let i = 0; i < state.seenCasts.length; i++) {
      this.seenCasts.add(state.seenCasts[i]);
    }
    // The shards array is the canonical collection store; migrated v1 saves
    // keep letter-point ids there (ch* prefix) — mirror those into runtime
    // discovered so lanterns/letters render collected.
    this.inventory.load(state.shards);
    for (let i = 0; i < state.shards.length; i++) {
      if (state.shards[i].startsWith('ch')) this.discovered.add(state.shards[i]);
    }
    this.applyRunSetup(state.cast);
    this.ui.setTagline(meta.tagline);
    void this.goToChapter(Math.min(state.cursor, this.ordered.length), false);
  }

  /**
   * Route entry (t10 semantics: reveal-not-choose). The night draws the
   * reader via pickCast(rng); the reveal card then presents this run's
   * traveller. Fresh boot / post-finale restart only.
   */
  private showCastSelect(): void {
    const drawn = pickCast();
    const meta = CASTS[drawn];
    this.pendingRevealCast = drawn;
    // The orchestrator holds the resolve; confirm paths (button or
    // Enter/Space via onConfirm) both funnel through confirmCastReveal.
    void new Promise<CharacterKey>((resolve) => {
      this.pendingRevealResolve = resolve;
    }).then((cast) => {
      this.audio.playUiTick();
      // hideSelect closes BOTH overlays and clears selectOpen (walk gate +
      // onConfirm guard read that flag).
      this.ui.hideSelect();
      this.startRunAs(cast);
      // t4/g2: first-ever run gets the one-time onboarding card over the
      // fading-in chapter. Any confirm/click dismisses; dismissal latches
      // save v2 `onboarded` via onOnboardingClosed. Restarts keep the
      // in-memory latch (saveMgr.clear() wipes disk but the card is
      // once-per-browser by design).
      if (!this.onboarded) this.ui.showOnboarding();
    });
    this.ui.showCastReveal(
      { key: meta.key, name: meta.name, blurb: meta.blurb },
      (key) => {
        if (!isCharacterKey(key) || key !== this.pendingRevealCast) return;
        this.confirmCastReveal();
      },
    );
    // Name entrance beat after the overlay opens.
    window.setTimeout(() => this.ui.playRevealName(), 60);
    this.syncWalkGate();
  }

  /** Confirm the drawn traveller (reveal button or Enter/Space). */
  private confirmCastReveal(): void {
    const cast = this.pendingRevealCast;
    if (cast === null) return;
    this.pendingRevealCast = null;
    const resolve = this.pendingRevealResolve;
    this.pendingRevealResolve = null;
    resolve?.(cast);
  }

  private async goToChapter(idx: number, fade: boolean): Promise<void> {
    if (idx >= this.chapters.length) {
      await this.showFinale();
      return;
    }
    this.transitioning = true;
    this.syncWalkGate();
    // Leaving finale context (if any): stop mid-timeline cues. Handlers are
    // re-registered fresh by the next finale via beginFinaleFx().
    this.finaleDirector.cancel();

    // Outro beat: the finished chapter's closing line holds through the black.
    if (fade && idx > 0) {
      const prev = this.chapters[idx - 1];
      if (prev !== undefined && prev.outroText !== undefined) {
        this.ui.showOutro(prev.outroText);
      }
    }

    if (fade) await this.ui.fade(true);
    this.chapterIndex = idx;
    // Pure-manual walking: each chapter re-arms the stationary nudge.
    this.idleNudgeTimer = 0;
    this.idleNudged = false;
    // Engine drives traversal directly; keep the machine in lockstep so
    // route.cursor/route.phase stay the queryable source of truth.
    this.route.cursor = Math.min(Math.max(idx, 0), this.route.order.length - 1);
    if (this.route.phase === 'idle') this.route.phase = 'playing';
    const ch = this.chapters[idx];
    if (!this.smgr.has(ch.envKey)) {
      console.warn(`[letters-to-elma] no environment registered for "${ch.envKey}"`);
    } else {
      this.smgr.switchTo(ch.envKey);
    }
    const env = this.smgr.active;
    if (env !== null) {
      // v3 free-roam: the authored path now supplies SPAWN (waypoint 0),
      // opening heading, eye height, and the EXIT point (last waypoint) —
      // movement itself is camera-relative free walk. Elma's reversed array
      // simply mirrors her spawn/exit (data-contract-v2 log #3 intent kept).
      const base = env.cameraPath;
      this.walk.setPath(this.cast === 'elma' ? base.slice().reverse() : base);
      this.walk.setBounds(WALK_BOUNDS[ch.envKey] ?? null);
      if (idx >= this.chapters.length - 1) this.walk.clearExit();
      // Park the exit beacon (rev5): the rail used to carry players through
      // every waypoint; free-roam needs a visible "way out" marker.
      const exit = this.walk.getExit();
      if (exit !== null) {
        const beacon = this.ensureExitBeacon();
        beacon.position.set(exit.x, exit.y, exit.z);
        beacon.visible = true;
      } else if (this.exitBeacon !== null) {
        this.exitBeacon.visible = false;
      }
    }
    this.buildInteractivePoints(ch, env);

    // Per-chapter art direction straight from the palette table.
    const pal = getPalette(ch.envKey);
    this.postfx.setBloom(pal.bloom.strength, pal.bloom.radius, pal.bloom.threshold);
    // rev5 MV pass: per-chapter split-tone — the shadow-lift colour IS the
    // chapter's "night air" (rain-steel blue / dusk violet / lake indigo…),
    // so blacks sink into atmosphere instead of crushing to video black.
    if (pal.grade !== undefined) {
      this.postfx.setGrade({
        shadowLiftColor: pal.grade.shadowLiftColor,
        shadowLift: pal.grade.shadowLift,
        vignette: pal.grade.vignette,
        grain: pal.grade.grain,
      });
    }

    // Points already discovered (restored saves, replays) render as embers.
    if (env instanceof DioramaEnv) {
      for (let i = 0; i < ch.points.length; i++) {
        const pid = ch.points[i].id;
        if (this.discovered.has(pid)) env.getLantern(pid)?.markCollected();
      }
    }
    this.audio.setMood(chapterMood(ch));
    this.refreshStars(ch);
    this.ui.showIntro(ch.introLine);
    this.persist();
    if (fade) await this.ui.fade(false);
    this.transitioning = false;
    this.syncWalkGate();
  }

  private buildInteractivePoints(ch: ChapterData, env: ChapterEnv | null): void {
    const pts: InteractivePoint[] = [];
    const targets: PhotoTarget[] = [];
    for (let i = 0; i < ch.points.length; i++) {
      const data = ch.points[i];
      let position = env?.pointAnchors?.get(data.id);
      if (position === undefined) {
        // Fallback: stagger along the walk path if an anchor is ever missing.
        const path = env?.cameraPath;
        if (path !== undefined && path.length >= 2) {
          const seg = ((i + 1) / (ch.points.length + 1)) * (path.length - 1);
          const a = Math.floor(seg);
          const f = seg - a;
          const p0 = path[a];
          const p1 = path[Math.min(a + 1, path.length - 1)];
          position = new THREE.Vector3(
            p0.x + (p1.x - p0.x) * f,
            p0.y + (p1.y - p0.y) * f + 1.0,
            p0.z + (p1.z - p0.z) * f,
          );
        } else {
          position = new THREE.Vector3(0, 2, 0);
        }
      } else {
        position = position.clone();
      }
      pts.push({
        id: data.id,
        data,
        position,
        radius: POINT_RADIUS,
        discovered: this.discovered.has(data.id),
      });
      // Same anchors double as photo-mode viewfinder targets (captain t7
      // brief item 3): one marker per message point, id shared with the
      // point id so capturedTargets persistence stays id-stable.
      targets.push({ id: data.id, label: data.label, position });
    }
    this.inter.setPoints(pts);
    // setTargets REPLACES the photo-mode capture ledger, so pass the union
    // of in-run captures and boot-restored ids; unknown ids are ignored.
    const mergedCaptures = new Set(this.photo.capturedTargetIds());
    for (let i = 0; i < this.restoredCapturedTargets.length; i++) {
      mergedCaptures.add(this.restoredCapturedTargets[i]);
    }
    this.photo.setTargets(targets, Array.from(mergedCaptures));
  }

  private countChapterDiscovered(ch: ChapterData): number {
    let n = 0;
    for (let i = 0; i < ch.points.length; i++) {
      if (this.discovered.has(ch.points[i].id)) n++;
    }
    return n;
  }

  private refreshStars(ch?: ChapterData): void {
    const c = ch ?? this.chapters[this.chapterIndex];
    if (c) this.ui.setStars(this.countChapterDiscovered(c), c.points.length);
  }

  private async showFinale(): Promise<void> {
    this.transitioning = true;

    // The snowfield chapter's closing line rides through the last fade;
    // the §4 visual beats (lid close → envelope → dawn) then play behind
    // the translucent credits backdrop, synced to the letter cascade.
    const last = this.chapters[this.chapters.length - 1];
    if (last !== undefined && last.outroText !== undefined) {
      this.ui.showOutro(last.outroText);
    }

    await this.ui.fade(true);
    // Persist PAST the last chapter so a reload after the finale boots back
    // into the credits screen instead of replaying the final chapter.
    this.chapterIndex = this.chapters.length;
    if (this.cast !== null) this.route.phase = 'finale';
    this.persist();
    const src = this.source;
    if (src !== null) this.ui.showCredits(src.finaleText, src.gameTitleEn);
    // T0: stage lid-close → envelope → snow-stop → dawn behind the credits.
    this.beginFinaleFx();
    await this.ui.fade(false);
    this.transitioning = false;
    this.finaleShown = true;
    this.syncWalkGate();
  }

  /**
   * Stage the finale visual sequence at the credits-reveal moment T0
   * (story.md §4 演出順序; timings in the consts block above). Runs behind
   * the translucent credits backdrop. No-op when no diorama is active
   * (boot-straight-to-finale over an empty scene).
   */
  private beginFinaleFx(): void {
    const aenv = this.smgr.active;
    if (!(aenv instanceof DioramaEnv)) return;
    const cast = this.cast;
    if (cast === null) return;
    aenv.applyChestLid(false);

    // Register THIS env's cue surface (wiring-time closures), composing the
    // engine-owned fog/bloom companion onto the dawn-blend cue. Script ids
    // with no registered handler warn inside FinaleDirector.begin — qa-plan
    // S15 treats that warn during her finale as a FAIL row, so rainfield
    // must expose all three elma cues (it does: finaleCues in rainfield.ts).
    this.finaleDirector.clearHandlers();
    const cues = aenv.finaleCues();
    if (cues !== null) {
      if (cues['snowfall-fade'] !== undefined) {
        this.finaleDirector.register('snowfall-fade', cues['snowfall-fade']);
      }
      if (cues['envelope-reveal'] !== undefined) {
        this.finaleDirector.register('envelope-reveal', cues['envelope-reveal']);
      }
      if (cues['envelope-lines'] !== undefined) {
        this.finaleDirector.register('envelope-lines', cues['envelope-lines']);
      }
      const blend = cues['dawn-blend'];
      if (blend !== undefined) {
        this.beginDawnCompanionGrade();
        this.finaleDirector.register('dawn-blend', (k) => {
          blend(k);
          this.applyDawnCompanionGrade(k);
        });
      }
    }
    this.finaleDirector.begin(FINALE_CUE_SCRIPTS[cast]);
  }

  /**
   * Snapshot the dawn companion-grade lerp sources and per-env targets at
   * finale T0 (wiring-time allocs; per-frame work is copy-in-place).
   * snowfield (his end): v1's soft pre-dawn rose, values verbatim.
   * rainfield (her end): 夜紛い burning horizon from getDawnPalette() —
   * deliberately NOT an EnvKey, so no SceneManager ripple (t5 note).
   */
  private beginDawnCompanionGrade(): void {
    const fog = this.scene.fog;
    this.fogFrom = fog !== null ? (fog as THREE.Fog).color.clone() : null;
    if (this.smgr.activeKey === 'rainfield') {
      const pal = getDawnPalette();
      this.fogTo.set(pal.fog.color);
      this.dawnBloomTo = {
        strength: pal.bloom.strength,
        radius: pal.bloom.radius,
        threshold: pal.bloom.threshold,
      };
    } else {
      this.fogTo.set(FOG_DAWN);
      this.dawnBloomTo = {
        strength: BLOOM_DAWN.strength,
        radius: BLOOM_DAWN.radius,
        threshold: BLOOM_DAWN.threshold,
      };
    }
    const lastCh = this.chapters[this.chapters.length - 1];
    if (lastCh !== undefined) {
      const pal = getPalette(lastCh.envKey);
      this.bloomFromStrength = pal.bloom.strength;
      this.bloomFromRadius = pal.bloom.radius;
      this.bloomFromThreshold = pal.bloom.threshold;
    }
  }

  /** Per-frame copy-in-place fog/bloom ease driven by the dawn-blend cue k. */
  private applyDawnCompanionGrade(k: number): void {
    if (this.fogFrom !== null && this.scene.fog !== null) {
      (this.scene.fog as THREE.Fog).color.copy(this.fogFrom).lerp(this.fogTo, k);
    }
    if (this.dawnBloomTo !== null) {
      this.postfx.setBloom(
        this.bloomFromStrength + (this.dawnBloomTo.strength - this.bloomFromStrength) * k,
        this.bloomFromRadius + (this.dawnBloomTo.radius - this.bloomFromRadius) * k,
        this.bloomFromThreshold + (this.dawnBloomTo.threshold - this.bloomFromThreshold) * k,
      );
    }
  }

  private restart(): void {
    void (async () => {
      this.transitioning = true;
      this.finaleShown = false;
      // Kill any live finale timeline + dawn tween leftovers.
      this.finaleDirector.cancel();
      this.finaleDirector.clearHandlers();
      this.fogFrom = null;
      this.dawnBloomTo = null;
      this.saveMgr.clear();
      this.discovered.clear();
      // Fresh journey: shards reset; seenCasts survive (captain ruling) and
      // photos stay as session mementos. seenCasts re-persist on next save.
      this.inventory.clear();
      this.chapterIndex = 0;
      this.route.reset();
      this.ordered = [];
      this.inter.clearPoints();
      this.shardPickups.clearPlacements();
      // Target capture ledger resets with the run (photos stay as mementos);
      // the boot-restored id list must not leak into the next route either.
      this.photo.clearTargets();
      this.restoredCapturedTargets = [];
      this.ui.hideCredits();
      await this.ui.fade(true);
      this.transitioning = false;
      // Back to the cast-select screen: the other route must be one click
      // away (qa-plan S15 second-route pass); same-cast replay = re-pick.
      this.showCastSelect();
    })();
  }

  /**
   * Single source of truth for the walk controller's master gate: disabled
   * during transitions, the finale, letter cards, and the photo viewfinder.
   * Also drives the F4(b) body-level narrative class — one toggle point so
   * HUD chrome (elma hud, controls legend, photo hud) can never drift out
   * of sync with the gates.
   */
  /**
   * rev5: build the exit beacon once — two crossed additive glow planes
   * (always readable from any heading) over a soft ground pool. One shared
   * material pulses in the tick loop; 3 draw calls total.
   */
  private ensureExitBeacon(): THREE.Group {
    if (this.exitBeacon !== null) return this.exitBeacon;
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      map: getRadialGlowTexture(),
      color: new THREE.Color('#ffe9b8'),
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    });
    const pillarGeo = new THREE.PlaneGeometry(3.4, 26);
    const pillarA = new THREE.Mesh(pillarGeo, mat);
    pillarA.position.y = 13;
    const pillarB = new THREE.Mesh(pillarGeo, mat);
    pillarB.position.y = 13;
    pillarB.rotation.y = Math.PI / 2;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), mat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.06;
    group.add(pillarA, pillarB, pool);
    group.visible = false;
    this.scene.add(group);
    this.exitBeacon = group;
    this.exitBeaconMat = mat;
    return group;
  }

  private syncWalkGate(): void {
    this.walk.setEnabled(
      !this.transitioning &&
        !this.finaleShown &&
        !this.ui.isOpen &&
        !this.photoOpen &&
        !this.ui.isSelectOpen,
    );
    // F4(b): both UI roots mount on document.body (not #app), so the class
    // lives there. Photo mode itself is deliberately NOT narrative — its
    // own chrome must stay interactive while shooting. Boot starts
    // narrative (ctor adds the class before the first frame).
    document.body.classList.toggle(
      'is-narrative',
      this.transitioning ||
        this.finaleShown ||
        this.ui.isOpen ||
        this.ui.isSelectOpen ||
        this.ui.isOnboardingOpen,
    );
  }

  private persist(): void {
    const cast = this.cast;
    if (cast === null) return; // pre-selection boot: nothing to persist yet
    const res = this.saveMgr.save({
      v: 2,
      cast,
      order: this.route.order.slice(),
      cursor: this.chapterIndex,
      shards: this.inventory.toArray(),
      photoThumbs: this.photo.persisted().map((p) => p.thumbDataUrl),
      muted: this.ui.isMuted,
      seenCasts: Array.from(this.seenCasts),
      capturedTargets: this.photo.capturedTargetIds(),
      onboarded: this.onboarded,
    });
    if (res === false) {
      console.warn('[letters-to-elma] save failed (storage unavailable)');
    }
  }

  private applyReducedMotion(reduced: boolean): void {
    // v3: the orchestrator no longer caches a private copy — every consumer
    // (walk free-look, postfx, ui) receives it via its own setter below.
    this.walk.setReducedMotion(reduced);
    this.postfx.setReducedMotion(reduced);
    this.ui.setReducedMotion(reduced);
  }

  /* ── Signal wiring ── */

  private wireSignals(): void {
    // (v1's wheel/arrow rig.advance wiring is gone — WalkController owns
    // traversal input now; auto-walk keeps hands-free pacing.)

    // F3: pointerdown confirms ONLY while an interact prompt is actually
    // visible (letter point or shard in range — the same merge refreshPrompt
    // shows). Idle clicks elsewhere are camera-look and must never pop
    // letters/cards open. Keyboard confirm keeps full semantics.
    this.input.pointerConfirmGate = () => (this.pointPrompt ?? this.shardPrompt) !== null;

    this.input.onConfirm.on(() => {
      // One-time onboarding card (t4/g2): any confirm dismisses it.
      if (this.ui.isOnboardingOpen) {
        this.ui.closeOnboarding();
        return;
      }
      // Reveal card (t10): Enter/Space confirms the drawn traveller.
      if (this.pendingRevealCast !== null) {
        this.confirmCastReveal();
        return;
      }
      if (this.transitioning || this.finaleShown || this.photoOpen || this.ui.isSelectOpen) {
        return;
      }
      if (this.ui.isOpen) {
        this.ui.closeLetter();
        return;
      }
      const p =
        this.inter.activeId !== null && !this.ui.isOpen ? this.inter.activateCurrent() : null;
      if (p !== null) {
        p.discovered = true;
        this.discovered.add(p.id);
        this.inventory.add(p.id); // canonical collection store (save v2)
        const aenv = this.smgr.active;
        if (aenv instanceof DioramaEnv) {
          aenv.getLantern(p.id)?.markCollected();
          if (p.id === FINALE_CHEST_POINT_ID) aenv.applyChestLid(true);
        }
        this.ui.openLetter(p.data.letterTitle, p.data.letterBody);
        this.audio.playLetterOpen();
        this.syncWalkGate(); // hold traversal while the letter is up
        this.refreshStars();
        this.persist();
      } else {
        // No letter point in range — try a memory shard instead.
        const sh = this.shardPickups.tryCollect();
        if (sh === null && !this.photoOpen) {
          // (v1 nudged the rail camera here; walk-era no-op.)
        }
      }
    });

    this.input.onCancel.on(() => {
      if (this.ui.isOpen) this.ui.closeLetter();
    });

    // Prompt merge: letter points outrank shards when both are in range.
    this.inter.onPromptChange.on((label) => {
      this.pointPrompt = label;
      this.refreshPrompt();
    });
    this.shardPickups.onPromptChange.on((label) => {
      this.shardPrompt = label;
      this.refreshPrompt();
    });

    this.inventory.onCollect.on(() => {
      this.audio.playShardCollect(this.chapterIndex);
      this.persist();
    });

    // Photo mode (P viewfinder / Space shutter).
    this.photo.onShutterPressed.on(() => this.audio.playShutter());
    this.photo.onActiveChanged.on((on) => {
      this.photoOpen = on;
      this.syncWalkGate();
    });
    this.photo.onChanged.on(() => this.persist());
    this.photo.onTargetCaptured.on(() => this.persist());
    this.photo.onCaptureFailed.on(() => {
      console.warn('[letters-to-elma] photo capture aborted (blank-frame guard)');
    });

    this.ui.onLetterClosed.on(() => {
      this.syncWalkGate(); // resume traversal unless another gate holds it
      // The point is discovered now, so its prompt stays gone; next frames
      // recompute naturally.
      this.ui.showPrompt(null);
    });

    this.walk.onEnd.on(() => {
      if (this.transitioning || this.finaleShown) return;
      const ch = this.chapters[this.chapterIndex];
      const unread = ch !== undefined && this.countChapterDiscovered(ch) < ch.points.length;
      if (unread) {
        // F6: let the unread hint actually read (~1.6s motionless beat)
        // before starting the handoff; transitioning parks the walk/photo/
        // confirm gates meanwhile. goToChapter then swaps in the chapter's
        // outro line, which rides through the fade as designed.
        this.ui.toastUnreadHint();
        this.transitioning = true;
        this.syncWalkGate();
        if (this.hintHoldTimer !== 0) window.clearTimeout(this.hintHoldTimer);
        this.hintHoldTimer = window.setTimeout(() => {
          this.hintHoldTimer = 0;
          void this.goToChapter(this.chapterIndex + 1, true);
        }, HINT_HOLD_MS);
        return;
      }
      void this.goToChapter(this.chapterIndex + 1, true);
    });

    this.ui.onMuteToggle.on(() => {
      this.ui.setMuted(!this.ui.isMuted);
      this.audio.setMuted(this.ui.isMuted);
      this.persist();
    });

    this.ui.onRestart.on(() => this.restart());

    // t4/g2: latch the one-time card as seen and persist it. persist()
    // no-ops pre-selection, but the card only ever shows post-reveal.
    // The sync clears the body-level narrative class the card held on.
    this.ui.onOnboardingClosed.on(() => {
      if (!this.onboarded) {
        this.onboarded = true;
        this.persist();
      }
      this.syncWalkGate();
    });
  }

  /** Letter-point prompts win when both scanners are live. */
  private refreshPrompt(): void {
    this.ui.showPrompt(this.pointPrompt ?? this.shardPrompt);
  }

  /* ── Frame + resize ── */

  private readonly tick = (dt: number, elapsed: number): void => {
    this.walk.update(dt, this.camera);
    // Pure-manual walking (user-directed): while the walk gate is clear and
    // the player has not moved for a while, remind them once that holding W
    // is what advances them. Any movement cancels further nudges this chapter.
    if (
      !this.transitioning &&
      !this.finaleShown &&
      !this.ui.isOpen &&
      !this.photoOpen &&
      !this.ui.isSelectOpen &&
      this.walk.isEnabled()
    ) {
      if (this.walk.getSpeed() > 0.05) {
        this.idleNudgeTimer = 0;
        this.idleNudged = true;
      } else {
        this.idleNudgeTimer += dt;
        if (!this.idleNudged && this.idleNudgeTimer >= IDLE_NUDGE_SECONDS) {
          this.ui.toastMoveHint();
          this.idleNudged = true;
        }
      }
    } else {
      this.idleNudgeTimer = 0;
    }
    // Cinematic idle (vision QA round): with the walk gate clear and the
    // player still, melt HUD chrome away so the frame reads like an MV
    // still. Any movement or open overlay restores it on the same tick.
    const cinematic =
      !this.transitioning &&
      !this.finaleShown &&
      !this.ui.isOpen &&
      !this.photoOpen &&
      !this.ui.isSelectOpen &&
      this.walk.isEnabled() &&
      this.idleNudgeTimer >= CINEMATIC_IDLE_SECONDS &&
      performance.now() - this.lastInputAt >= 1500;
    document.body.classList.toggle('is-cinematic', cinematic);
    // v3: the old ±0.10/±0.06 rad pointer lean was removed here — free mouse
    // look (drag-to-look + spring recenter + reduced-motion gate) now lives
    // inside WalkController and is applied right after walk.update() poses
    // the camera above, so ordering is preserved with zero orchestrator code.
    this.smgr.update(dt, elapsed);
    const cx = this.camera.position.x;
    const cy = this.camera.position.y;
    const cz = this.camera.position.z;
    this.inter.update(cx, cy, cz);
    this.shardPickups.update(cx, cy, cz);
    // Footsteps: speed from the walk controller, timbre from the environment.
    const curCh = this.chapters[this.chapterIndex];
    if (curCh !== undefined) {
      this.audio.updateFootsteps(dt, this.walk.getSpeed(), SURFACE_BY_ENV[curCh.envKey]);
    }
    // Exit beacon pulse (rev5): gentle breathing so it reads as "way out",
    // never as an alarm. Zero allocation — scalar phase + opacity write.
    if (this.exitBeacon !== null && this.exitBeacon.visible && this.exitBeaconMat !== null) {
      this.beaconPhase = (this.beaconPhase + dt * 2.2) % (Math.PI * 2);
      this.exitBeaconMat.opacity = 0.3 + Math.sin(this.beaconPhase) * 0.12;
    }
    // Lantern hover state follows prompt-range transitions (edge-diffed).
    const aid = this.inter.activeId;
    if (aid !== this.hoverId) {
      const aenv = this.smgr.active;
      if (aenv instanceof DioramaEnv) {
        if (this.hoverId !== null) {
          const prev = aenv.getLantern(this.hoverId);
          if (prev !== undefined) prev.setHover(false);
        }
        if (aid !== null) {
          const next = aenv.getLantern(aid);
          if (next !== undefined) next.setHover(true);
        }
      }
      this.hoverId = aid;
    }
    // Finale choreography: FinaleDirector advances the registered cue sheet
    // (v1-verbatim timings) and drives each env-side handler + the dawn
    // fog/bloom companion grade. Self-idles once every cue reaches k=1.
    if (this.finaleShown) this.finaleDirector.update(dt);
    // Photo targeting runs pre-render; capture must stay same-task with the
    // frame just drawn (preserveDrawingBuffer=false contract).
    this.photo.updateTargets(this.camera);
    // Item 9b (CP-7): manual reset BEFORE the pass chain (autoReset is off)
    // so the reads below capture every pass of the composed frame.
    this.renderer.info.reset();
    this.postfx.render(dt);
    this.artSnap.calls = this.renderer.info.render.calls;
    this.artSnap.triangles = this.renderer.info.render.triangles;
    this.artSnap.programs = this.renderer.info.programs?.length ?? 0;
    this.artSnap.tier = artTierLabel(artQuality);
    this.photo.afterRender(this.renderer);
    if (this.firstFramePending) {
      this.firstFramePending = false;
      dismissLoadingOverlay();
    }
  };

  private readonly onResizeBound = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, DPR_CAP));
    this.renderer.setSize(w, h);
    this.postfx.setSize(w, h);
    const pr = this.renderer.getPixelRatio();
    for (let i = 0; i < this.envs.length; i++) {
      this.envs[i].applyPixelRatio(pr);
    }
  };
}

function dismissLoadingOverlay(): void {
  const overlay = document.getElementById('loading');
  if (!overlay || overlay.classList.contains('is-hidden')) return;
  overlay.classList.add('is-hidden');
  window.setTimeout(() => overlay.remove(), 1000);
}

try {
  const host = document.getElementById('app');
  if (!host) throw new Error('#app mount point not found');
  new Game(host);
} catch (err) {
  console.error('[letters-to-elma] boot failed:', err);
  const hint = document.querySelector('.loading-hint');
  if (hint) hint.textContent = '無法啟動 WebGL，請確認瀏覽器支援。';
}
