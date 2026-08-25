export interface SaveState {
  v: 1;
  chapter: number;
  discovered: string[];
  muted: boolean;
}

const STORAGE_KEY = 'letters-to-elma/save/v1';

function isSaveState(x: unknown): x is SaveState {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    o['v'] === 1 &&
    typeof o['chapter'] === 'number' &&
    Number.isFinite(o['chapter']) &&
    o['chapter'] >= 0 &&
    Array.isArray(o['discovered']) &&
    (o['discovered'] as unknown[]).every((s) => typeof s === 'string') &&
    typeof o['muted'] === 'boolean'
  );
}

/**
 * localStorage persistence. Any anomaly — invalid JSON, wrong shape, storage
 * failure — degrades to a fresh start instead of crashing (qa-plan S7).
 */
export class SaveManager {
  load(): SaveState | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === null) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!isSaveState(parsed)) return null;
      return {
        v: 1,
        chapter: Math.floor(parsed.chapter),
        discovered: parsed.discovered.slice(),
        muted: parsed.muted,
      };
    } catch {
      return null;
    }
  }

  save(state: SaveState): boolean {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  clear(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage unavailable — nothing to do; the game stays playable.
    }
  }
}
