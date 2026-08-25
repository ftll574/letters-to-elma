/**
 * Save v2 — dual-route save schema with v1 migration (route-aware but
 * data-agnostic). Corruption policy follows qa-plan S7: anything unreadable or
 * wrongly shaped degrades to a fresh start (load returns null), never throws.
 *
 * Schema:
 *   { v:2, cast, order:string[], cursor:number, shards:string[],
 *     photoThumbs:string[], muted:boolean, seenCasts:'amy'|'elma'[],
 *     capturedTargets:string[] }
 *
 * Migration: v1 `{v:1, chapter:number, discovered:string[], muted:boolean}`
 * (key letters-to-elma/save/v1) maps onto a fresh random cast walking the
 * forward route, cursor=chapter, shards=discovered. The v1 key string is
 * duplicated here deliberately — importing core/save would couple the v2
 * layer to v1 internals; integration may unify the constant.
 */
import { isCharacterKey, pickCast, routeOrder } from './route';
import type { CharacterKey } from './route';
import type { EnvKey } from '../core/types';

export interface SaveStateV2 {
  v: 2;
  cast: CharacterKey;
  /** Active route as env-key strings (persisted so reload resumes identically). */
  order: string[];
  cursor: number;
  shards: string[];
  /** Thumbnail JPEG dataURLs (small); dropped automatically under quota pressure. */
  photoThumbs: string[];
  muted: boolean;
  seenCasts: CharacterKey[];
  /** Photo-mode scene markers captured (composition ≥ threshold) — collectibles. */
  capturedTargets: string[];
  /** One-time onboarding card dismissed (t4/g2 additive; absent in early v2 writes). */
  onboarded?: boolean;
}

export const STORAGE_KEY_V2 = 'letters-to-elma/save/v2';
const LEGACY_KEY_V1 = 'letters-to-elma/save/v1';

interface SaveShapeV1 {
  chapter: number;
  discovered: string[];
  muted: boolean;
}

function isStringArray(x: unknown): x is string[] {
  return Array.isArray(x) && x.every((s) => typeof s === 'string');
}

function looksLikeV1(x: unknown): x is SaveShapeV1 {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o['chapter'] === 'number' &&
    Number.isInteger(o['chapter']) &&
    o['chapter'] >= 0 &&
    isStringArray(o['discovered']) &&
    typeof o['muted'] === 'boolean'
  );
}

function isValidV2(x: unknown): x is SaveStateV2 {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    o['v'] === 2 &&
    isCharacterKey(o['cast']) &&
    isStringArray(o['order']) &&
    isStringArray(o['shards']) &&
    isStringArray(o['photoThumbs']) &&
    typeof o['cursor'] === 'number' &&
    Number.isInteger(o['cursor']) &&
    o['cursor'] >= 0 &&
    typeof o['muted'] === 'boolean' &&
    isStringArray(o['seenCasts']) &&
    (o['seenCasts'] as unknown[]).every(isCharacterKey) &&
    // Additive field: absent in early v2 writes — tolerate missing/invalid as [].
    (o['capturedTargets'] === undefined || isStringArray(o['capturedTargets'])) &&
    // Additive field (t4/g2): absent in early v2 writes — tolerate as false.
    (o['onboarded'] === undefined || typeof o['onboarded'] === 'boolean')
  );
}

export function freshState(cast: CharacterKey = pickCast()): SaveStateV2 {
  return {
    v: 2,
    cast,
    order: routeOrder(cast).map(String),
    cursor: 0,
    shards: [],
    photoThumbs: [],
    muted: false,
    seenCasts: [cast],
    capturedTargets: [],
    onboarded: false,
  };
}

export function migrateV1(old: SaveShapeV1, cast: CharacterKey = pickCast()): SaveStateV2 {
  const state = freshState(cast);
  // F5: the v1 `chapter` indexes v1's single forward rail; copied verbatim
  // onto a freshly-drawn cast's order it can exceed the route (looksLikeV1
  // accepts ANY ≥0 integer and the v2 validator has no upper bound — by
  // design, since cursor == order.length is the legit post-finale state).
  // Clamp into [0, order.length-1] so resume always lands on a real chapter.
  state.cursor = Math.min(Math.max(old.chapter, 0), state.order.length - 1);
  // Discovered ids map verbatim into shards (cosmetic inflation acceptable).
  // Unlock/star logic is safe from phantom entries: refreshStars counts via
  // countChapterDiscovered() (ids ∩ current chapter's points), never
  // inventory.size (debug surface only).
  state.shards = [...old.discovered];
  state.muted = old.muted;
  return state;
}

export class SaveManagerV2 {
  private readonly storage: Storage;

  constructor(storage: Storage = localStorage) {
    this.storage = storage;
  }

  /**
   * Load save v2; fall back to migrating save v1; return null for a fresh
   * start on any corruption (qa S7).
   */
  load(rng?: () => number): SaveStateV2 | null {
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(STORAGE_KEY_V2);
    } catch {
      raw = null;
    }
    let legacy: string | null = null;
    try {
      legacy = this.storage.getItem(LEGACY_KEY_V1);
    } catch {
      legacy = null;
    }
    if (raw !== null && raw.length > 0) {
      // Corruption is visible (console.warn) but never fatal (qa S7): every
      // path below still degrades to a silent-fresh-start return value.
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        console.warn(`[letters-to-elma] ${STORAGE_KEY_V2} corrupted (invalid JSON) — starting fresh`);
        return null;
      }
      if (isValidV2(parsed)) {
        // Early-v2 writes predate capturedTargets — normalize, don't reject.
        if (parsed.capturedTargets === undefined) parsed.capturedTargets = [];
        // Same normalization for the onboarding latch (t4/g2).
        if (parsed.onboarded === undefined) parsed.onboarded = false;
        return parsed;
      }
      if (looksLikeV1(parsed)) return migrateV1(parsed, pickCast(rng));
      console.warn(`[letters-to-elma] ${STORAGE_KEY_V2} rejected (unrecognized shape) — starting fresh`);
      return null;
    }
    if (legacy !== null && legacy.length > 0) {
      try {
        const parsed: unknown = JSON.parse(legacy);
        if (looksLikeV1(parsed)) return migrateV1(parsed, pickCast(rng));
        console.warn(`[letters-to-elma] ${LEGACY_KEY_V1} rejected (unrecognized shape) — ignored`);
      } catch {
        console.warn(`[letters-to-elma] ${LEGACY_KEY_V1} corrupted (invalid JSON) — ignored`);
      }
    }
    return null;
  }

  /**
   * Persist. Under quota pressure retries once without photo thumbnails and
   * returns 'partial'; full failure returns false.
   */
  save(state: SaveStateV2): boolean | 'partial' {
    try {
      this.storage.setItem(STORAGE_KEY_V2, JSON.stringify(state));
      // Migration hygiene: drop the v1 key once v2 persisted cleanly.
      try {
        this.storage.removeItem(LEGACY_KEY_V1);
      } catch {
        /* non-fatal */
      }
      return true;
    } catch {
      try {
        const trimmed: SaveStateV2 = { ...state, photoThumbs: [] };
        this.storage.setItem(STORAGE_KEY_V2, JSON.stringify(trimmed));
        return 'partial';
      } catch {
        return false;
      }
    }
  }

  clear(): void {
    try {
      this.storage.removeItem(STORAGE_KEY_V2);
    } catch {
      /* ignore */
    }
  }
}

/** Type guard used by the orchestrator when resuming route order from disk. */
export function asEnvKeys(order: readonly string[], known: readonly EnvKey[]): EnvKey[] {
  const set = new Set(known);
  return order.filter((k): k is EnvKey => set.has(k as EnvKey));
}
