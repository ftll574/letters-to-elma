import type * as THREE from 'three';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { ChapterData, CharacterKey } from './types';

/**
 * Dev/QA debug hook (optional per qa-plan v1.1 P1). Lets gatekeeper read
 * renderer.info.render.{calls,triangles}, inspect the scene graph, verify the
 * composer pass chain (half-res bloom) and paste the CHAPTERS validator.
 * Cost: one property assignment. Removal: delete this module + the single
 * installDebugHook() call site in main.ts.
 *
 * v2 (P4 field list): the route/shard/photo/quality fields let QA read live
 * run state without new tooling — main.ts installs them as getters so the
 * values stay current across chapters/restarts instead of snapshotting boot
 * state.
 */
export interface ElmaDebugHandle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  composer: EffectComposer | null;
  /** Live perspective camera (N2). The Game also parents it into the scene
   * graph, so CDP/QA scene traversals read its world pose directly; render()
   * keeps matrixWorld current as part of the normal scene update. */
  camera: THREE.PerspectiveCamera;
  CHAPTERS: readonly ChapterData[] | null;
  /* ── v2 run state (all optional for backward compat) ── */
  cast?: CharacterKey | null;
  /** Traversal cursor into `order` (chapter index in the current route). */
  cursor?: number | null;
  order?: readonly string[] | null;
  shardCollected?: number | null;
  shardTotal?: number | null;
  shardIds?: readonly string[] | null;
  photoThumbs?: number | null;
  capturedTargets?: readonly string[] | null;
  qualityTier?: 'high' | 'med' | 'low' | null;
  /* ── item 9 (art-debug): nested sub-objects ONLY — the FLAT list above is
   * contract-frozen (P4/CP-1) except `camera`, added by the F1/F2/N2 captain
   * ruling (walk-era QA reads live camera pose); further QA-facing extras
   * must not expand it. ── */
  /** Live art-quality controls + per-frame snapshot (scene-artist spec). */
  art?: DebugArtHandle;
  /** Live walk-mode surface (F2): auto-walk is default-ON; manual WASD/
   * stick input overrides it only while held. */
  walk?: DebugWalkHandle;
}

/** Structural mirror of ArtQualityFlags (src/world/fx/QualityFlags.ts) so
 * core/debug.ts does not depend on src/world. */
export interface DebugArtFlags {
  celShading: boolean;
  outlines: boolean;
  paintedSky: boolean;
  filmGrain: boolean;
  vignette: boolean;
  chromaBleed: boolean;
}

/** Reverse-derived preset label ('custom' = non-preset flag combo). */
export type DebugArtTier = 'high' | 'medium' | 'low' | 'custom';

export interface DebugArtHandle {
  /** LIVE reference to the global flags singleton (mutable by convention;
   * named `quality` per captain seal-v2/v3.25 finalization — the single
   * canonical path; flags alias refused to avoid second interface churn.
   * Build-time features (cel/outlines/paintedSky) take effect on next
   * chapter rebuild; grade toggles need setQuality() / postfx.applyQuality(). */
  readonly quality: DebugArtFlags;
  /** Dual-layer passthrough: QualityFlags.setArtQuality THEN
   * postfx.applyQuality — without the second call the live composer's grade
   * uniforms never move (filmGrain/vignette/chromaBleed would stay frozen).
   * Returns the same live flags ref. */
  setQuality(preset: 'high' | 'medium' | 'low', overrides?: Partial<DebugArtFlags>): DebugArtFlags;
  /** Label derived from CURRENT flags on every read — never stale, names
   * override-made combinations 'custom'. */
  tierLabel(): DebugArtTier;
  /** LIVE per-frame render stats (QA-FR-02): preallocated singleton in
   * main.ts (`artSnap`), refreshed right after each composed frame.
   * Same object identity on every read — fields mutate in place, so
   * consumers must read fields immediately, never cache the object. */
  readonly snapshot: DebugArtSnapshot;
}

/** Live walk-mode surface for QA (F2). Nested sub-object per the art-handle
 * pattern — never expands the frozen flat field list. */
export interface DebugWalkHandle {
  /** Live auto-walk toggle (default true since F2; manual input overrides
   * only while held — see WalkController.update). */
  readonly autoWalk: boolean;
}

/** Preallocated per-frame stats, refreshed immediately after the composed
 * frame finishes. Engine keeps renderer.info.autoReset=false and resets
 * before the pass chain, so calls/triangles are TRUE whole-frame totals
 * (every composer pass), not just the final OutputPass quad (CP-7 trap).
 * Field names mirror renderer.info.render for zero-conversion QA asserts. */
export interface DebugArtSnapshot {
  tier: DebugArtTier;
  calls: number;
  triangles: number;
  programs: number;
}

declare global {
  interface Window {
    __ELMA_DEBUG__?: ElmaDebugHandle;
  }
}

export function installDebugHook(handle: ElmaDebugHandle): void {
  window.__ELMA_DEBUG__ = handle;
}
