/**
 * FinaleDirector — env-agnostic finale cue timeline (story-bible-v2 §9).
 *
 * §9 ruling (v2.0-r1): game-space is abstract memory-space; canonical facts
 * ride in the letter text, 3D staging borrows motifs WITHOUT asserting
 * geography. Concretely:
 * - his route (Amy) ends on the snowfield tide line — snow fade, envelope
 *   reveal, lines brighten, dawn blend (the four v1 snowfield cues);
 * - her route (Elma) ends on the rainfield platform wearing the 夜紛い
 *   burning-horizon grade — same envelope motif (R-E2 keeps it canon-perfect),
 *   dawn-blend reinterpreted art-side as the burning horizon (scene-artist
 *   ports the cue into ColorScript/diorama APIs at t5).
 *
 * This module therefore owns ONLY timing + routing:
 * - cue ids are stable strings; timings mirror v1 main.ts constants exactly;
 * - diorama/env side REGISTERS apply-handlers per cue at build time (handlers
 *   may touch fog, bloom, shaders, particles — the director never does);
 * - the orchestrator begins the per-cast script from FINALE_CUE_SCRIPTS and
 *   calls update(dt) in its tick until isComplete().
 *
 * Allocation discipline: registration/begin are wiring-time; update() runs a
 * preallocated Map with no allocations (Map.delete while iterating own
 * entries is spec-safe). Easing is v1's smoothstep so every cue shares the
 * exact v1 feel.
 */
import type { CharacterKey } from './route';

export type FinaleCueId =
  | 'envelope-reveal'
  | 'snowfall-fade'
  | 'envelope-lines'
  | 'dawn-blend';

export interface FinaleCueTiming {
  /** Seconds after finale start before this cue begins moving. */
  delay: number;
  /** Seconds the cue takes to travel k: 0→1. */
  fade: number;
}

/** Timings duplicated verbatim from v1 src/main.ts finale constants. */
export const FINALE_CUE_TIMINGS: Readonly<Record<FinaleCueId, FinaleCueTiming>> =
  Object.freeze({
    // v1 ENVELOPE_DELAY / ENVELOPE_REVEAL
    'envelope-reveal': { delay: 0.2, fade: 3.5 },
    // v1 SNOW_DELAY / SNOW_FADE
    'snowfall-fade': { delay: 0.8, fade: 2.2 },
    // v1 LINES_DELAY / LINES_BRIGHTEN
    'envelope-lines': { delay: 1.5, fade: 2.0 },
    // v1 DAWN_DELAY / DAWN_BLEND
    'dawn-blend': { delay: 4.0, fade: 4.5 },
  });

/** A cue handler receives the eased progress k ∈ [0,1] every tick while active. */
export type CueApply = (k: number) => void;

/**
 * Per-cast finale scripts (§9 Finale staging). Order is cosmetic — each cue
 * carries its own absolute delay — but lists read top-to-bottom like a cue
 * sheet. Handlers for cues absent from an env simply are not registered; the
 * director arms only registered ids and warns about the rest.
 */
export const FINALE_CUE_SCRIPTS: Readonly<
  Record<CharacterKey, readonly FinaleCueId[]>
> = Object.freeze({
  // His end — 8/31 tide line: existing snowfield staging.
  amy: Object.freeze<FinaleCueId[]>([
    'snowfall-fade',
    'envelope-reveal',
    'envelope-lines',
    'dawn-blend',
  ]),
  // Her end — platform-at-dawn abstraction, 夜紛い burning-horizon grade.
  elma: Object.freeze<FinaleCueId[]>([
    'envelope-reveal',
    'envelope-lines',
    'dawn-blend',
  ]),
});

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export class FinaleDirector {
  private readonly handlers = new Map<FinaleCueId, CueApply>();
  private readonly armed = new Map<FinaleCueId, number>(); // id → elapsed sec
  private active = false;

  /**
   * Install (or replace) the handler for one cue. Called by the orchestrator
   * right after a chapter env builds — handlers close over THAT env's apply
   * surface (e.g. `k => diorama.applySnowFade(k)` or a fog/bloom lerp).
   */
  register(id: FinaleCueId, apply: CueApply): void {
    this.handlers.set(id, apply);
  }

  /** Chapter teardown: drop all handlers (armed timers survive → cancel()). */
  clearHandlers(): void {
    this.handlers.clear();
  }

  hasHandler(id: FinaleCueId): boolean {
    return this.handlers.has(id);
  }

  /**
   * Arm the given cue sheet. Only ids WITH registered handlers actually arm;
   * missing ones warn once (integration bug — e.g. finale plays in an env
   * whose diorama forgot to expose the cue). Re-begin replaces the sheet.
   */
  begin(script: readonly FinaleCueId[]): void {
    this.armed.clear();
    for (const id of script) {
      if (!this.handlers.has(id)) {
        console.warn(`[finale] cue "${id}" has no registered handler — skipped`);
        continue;
      }
      this.armed.set(id, 0);
    }
    this.active = true;
  }

  /**
   * Advance the timeline and drive handlers with eased k. Zero allocation.
   * Cues finish at delay+fade with exactly k=1 (no float undershoot).
   */
  update(dt: number): void {
    if (!this.active || this.armed.size === 0) return;
    for (const [id, elapsed] of this.armed) {
      const next = elapsed + dt;
      const timing = FINALE_CUE_TIMINGS[id];
      const k = clamp01((next - timing.delay) / timing.fade);
      if (k >= 1) {
        this.armed.delete(id);
        this.handlers.get(id)?.(1);
      } else {
        this.armed.set(id, next);
        if (k > 0) this.handlers.get(id)?.(smooth(k));
      }
    }
    if (this.armed.size === 0) this.active = false;
  }

  /** Stop mid-timeline without applying final values (restart path). */
  cancel(): void {
    this.armed.clear();
    this.active = false;
  }

  isActive(): boolean {
    return this.active;
  }

  /** True when begun and every armed cue reached k=1 (or nothing was armed). */
  isComplete(): boolean {
    return this.armed.size === 0;
  }
}
