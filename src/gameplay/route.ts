/**
 * RouteMachine — dual-character random-route state machine (route-agnostic).
 *
 * User-facing concept: each run randomly casts you as Amy or Elma. The two
 * routes are mirrored perspectives of one timeline — Amy journeys out along
 * the narrative env order, Elma retraces it in reverse. Replay invites the
 * other side (see seenCasts in save-v2 + otherOf()).
 *
 * Ordering (v2 contract, agreed with story-weaver): the DATA layer owns the
 * per-route chapter arrays — `ROUTES[cast].chapters` in src/data/chapters.ts
 * carries each route's order and beats. The engine iterates what it gets;
 * routeOrder()/NARRATIVE_ENV_KEYS below remain only as engine-side fallbacks
 * for bootstrapping before data lands (fresh saves, tests).
 *
 * Display names below are provisional placeholders pending lore-keeper canon
 * (t1); they are presentation-only and safe to reword centrally here.
 */
import { Signal } from '../core/emitter';
import type { CharacterKey, EnvKey } from '../core/types';

/** Canonical union lives in core/types.ts; re-exported here for convenience. */
export type { CharacterKey };

export interface CastMeta {
  key: CharacterKey;
  name: string;
  tagline: string;
  /**
   * Character-select card blurb (zh-Hant one-liner). Authored by story-weaver,
   * housed engine-side per data-contract-v2 Agreement log #4 / Addendum A #4;
   * delivered post-t4 (names already canon via bible §R-NAMES).
   */
  blurb?: string;
}

/** zh-Hant display metadata per cast (names canon: bible §9 R-NAMES; blurbs: story-weaver t4). */
export const CASTS: Readonly<Record<CharacterKey, CastMeta>> = {
  amy: {
    key: 'amy',
    name: '艾米',
    tagline: '啟程 —— 把夜寫成一封信',
    blurb: '把夜走完的人——辭去音樂的青年，帶著筆、相機與一口木箱北上。',
  },
  elma: {
    key: 'elma',
    name: '艾爾瑪',
    tagline: '回程 —— 順著信走回那一夜',
    blurb: '把故事讀回來的人——一年後，她沿著信上的地名，反向走完他的旅程。',
  },
};

/**
 * Narrative env order (mirrors v1 main.ts ENV_KEYS): Amy's outbound journey.
 * Elma's retracing order is its reverse.
 */
export const NARRATIVE_ENV_KEYS: readonly EnvKey[] = [
  'rainfield',
  'meadow',
  'auroraforest',
  'lake',
  'harbor',
  'snowfield',
];

export function isCharacterKey(x: unknown): x is CharacterKey {
  return x === 'amy' || x === 'elma';
}

export function otherOf(cast: CharacterKey): CharacterKey {
  return cast === 'amy' ? 'elma' : 'amy';
}

/** Randomly pick a cast; injectable rng keeps this testable. */
export function pickCast(rng: () => number = Math.random): CharacterKey {
  return rng() < 0.5 ? 'amy' : 'elma';
}

/**
 * Route order for a cast: Amy walks the narrative order out, Elma retraces it
 * backwards. Returns a fresh array every call.
 */
export function routeOrder(
  cast: CharacterKey,
  envKeys: readonly EnvKey[] = NARRATIVE_ENV_KEYS,
): EnvKey[] {
  const order = [...envKeys];
  if (cast === 'elma') order.reverse();
  return order;
}

export type RoutePhase = 'idle' | 'playing' | 'finale';

export interface ChapterEnterEvent {
  envKey: EnvKey;
  cursor: number;
  cast: CharacterKey;
}

/**
 * Finite-state machine for one run. Signals mirror the lifecycle the
 * orchestrator already knows from v1 goToChapter():
 * begin() → onCastAssigned → onChapterEnter(0) → advance()* → onFinale.
 */
export class RouteMachine {
  phase: RoutePhase = 'idle';
  cast: CharacterKey | null = null;
  order: EnvKey[] = [];
  cursor = 0;

  readonly onCastAssigned = new Signal<CastMeta>();
  readonly onChapterEnter = new Signal<ChapterEnterEvent>();
  readonly onFinale = new Signal<CharacterKey>();

  constructor(private readonly envKeys: readonly EnvKey[] = NARRATIVE_ENV_KEYS) {}

  /** Start a fresh run with a random cast. Returns the assigned cast meta. */
  begin(rng?: () => number): CastMeta {
    const cast = pickCast(rng);
    return this.startAs(cast);
  }

  /** Deterministic variant of begin() (e.g. replay-the-other-side flow). */
  startAs(cast: CharacterKey): CastMeta {
    this.cast = cast;
    this.order = routeOrder(cast, this.envKeys);
    this.cursor = -1; // first advance()/enterChapter() lands on chapter 0
    this.phase = 'playing';
    const meta = CASTS[cast];
    this.onCastAssigned.emit(meta);
    return meta;
  }

  /** Restore an in-progress run from save v2. Emits assigned + chapter enter. */
  resume(cast: CharacterKey, order: readonly EnvKey[], cursor: number): CastMeta {
    this.cast = cast;
    this.order = order.filter((k) => this.envKeys.includes(k));
    if (this.order.length === 0) this.order = routeOrder(cast, this.envKeys);
    this.cursor = Math.min(Math.max(cursor, 0), this.order.length - 1);
    this.phase = 'playing';
    const meta = CASTS[cast];
    this.onCastAssigned.emit(meta);
    this.enterCurrent();
    return meta;
  }

  enterChapter(index: number): void {
    if (this.cast === null) throw new Error('RouteMachine.enterChapter before start');
    this.cursor = Math.min(Math.max(index, 0), this.order.length - 1);
    this.phase = 'playing';
    this.enterCurrent();
  }

  /**
   * Advance to the next chapter of the active route.
   * @returns true when more chapters remain, false when the finale fired.
   */
  advance(): boolean {
    if (this.phase !== 'playing' || this.cast === null) return false;
    if (this.cursor + 1 < this.order.length) {
      this.cursor += 1;
      this.enterCurrent();
      return true;
    }
    this.phase = 'finale';
    this.onFinale.emit(this.cast);
    return false;
  }

  currentEnvKey(): EnvKey | null {
    if (this.phase !== 'playing') return null;
    return this.order[this.cursor] ?? null;
  }

  reset(): void {
    this.phase = 'idle';
    this.cast = null;
    this.order = [];
    this.cursor = 0;
  }

  private enterCurrent(): void {
    const envKey = this.currentEnvKey();
    if (envKey === null || this.cast === null) return;
    this.onChapterEnter.emit({ envKey, cursor: this.cursor, cast: this.cast });
  }
}
