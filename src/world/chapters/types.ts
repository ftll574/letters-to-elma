/**
 * src/world/chapters/types.ts — shared contract for the six chapter dioramas.
 *
 * A diorama composes FX primitives (src/world/fx) plus bespoke props into one
 * Group with the SAME lifecycle contract as the primitives:
 *   update(dt)  allocation-free, dt pre-clamped by the engine loop
 *   dispose()   releases every GPU resource owned by the diorama
 *
 * Dioramas are self-contained: they read their art values from ColorScript
 * palettes and never reach into engine systems. Integration adds/removes
 * `object` and drives `update`.
 */
import * as THREE from 'three';
import type { EnvKey, FXPrimitive } from '../fx';

export interface ChapterDiorama {
  readonly envKey: EnvKey;
  readonly object: THREE.Group;
  /** Advance every internal primitive/prop animation. */
  update(dt: number): void;
  /** Release GPU resources. The instance must not be reused afterwards. */
  dispose(): void;
}

/** A suggested world-space anchor for one narrative message point.
 *  Positions are suggestions only — final placement happens at integration. */
export interface PointAnchor {
  id: string;
  pos: [number, number, number];
}

/**
 * Mirror of `FinaleCueId` in src/gameplay/finale.ts (source of truth lives
 * there — keep these literals in sync). A finale-capable diorama exposes its
 * apply-handlers as a FinaleCueTable; integration feeds the entries straight
 * into `FinaleDirector.register(id, apply)` right after the env builds.
 * Handlers receive the DIRECTOR'S EASED progress k ∈ [0,1] every active tick.
 */
export type FinaleCueKey =
  | 'envelope-reveal'
  | 'snowfall-fade'
  | 'envelope-lines'
  | 'dawn-blend';

/** Signature contract: `CueApply` in src/gameplay/finale.ts. */
export type FinaleCueApply = (k: number) => void;

/** The per-env handler table integration registers with FinaleDirector. */
export type FinaleCueTable = Partial<Record<FinaleCueKey, FinaleCueApply>>;

/**
 * Base class wiring the boilerplate: child registration, updater list,
 * disposable tracking.
 */
export abstract class DioramaBase implements ChapterDiorama {
  readonly envKey: EnvKey;
  readonly object: THREE.Group;

  private readonly updaters: Array<(dt: number) => void> = [];
  private readonly trash: Array<() => void> = [];

  constructor(envKey: EnvKey) {
    this.envKey = envKey;
    this.object = new THREE.Group();
    this.object.name = `diorama:${envKey}`;
  }

  protected add(...objects: THREE.Object3D[]): void {
    for (const o of objects) this.object.add(o);
  }

  /** Register a per-frame updater (allocation-free once registered). */
  protected onUpdate(fn: (dt: number) => void): void {
    this.updaters.push(fn);
  }

  /** Track anything with dispose() so diorama.dispose() releases it. */
  protected track<T extends { dispose(): void }>(disposable: T): T {
    this.trash.push(() => disposable.dispose());
    return disposable;
  }

  /**
   * External composition entry: track a disposal handle created OUTSIDE the
   * subclass (the diorama factory retrofits art-pipeline v2 passes onto the
   * finished subtree). Thin public delegator to `track`.
   */
  trackHandle<T extends { dispose(): void }>(disposable: T): T {
    return this.track(disposable);
  }

  /**
   * External composition entry: adopt an FXPrimitive built outside the
   * subclass (factory-added painted-cloud layers). Thin public delegator
   * to `use`.
   */
  adopt<T extends FXPrimitive>(prim: T): T {
    return this.use(prim);
  }

  /**
   * Adopt an FXPrimitive: attach its object, track disposal, wire update.
   * Returns the primitive for further configuration (position, followTarget…).
   */
  protected use<T extends FXPrimitive>(prim: T): T {
    this.add(prim.object);
    this.track(prim);
    this.onUpdate((dt) => prim.update(dt));
    return prim;
  }

  /** Attach a plain prop subtree; its geometries/materials join the trash. */
  protected addProp(prop: THREE.Object3D): void {
    this.add(prop);
    this.trash.push(() => disposeGroup(prop));
  }

  update(dt: number): void {
    for (const u of this.updaters) u(dt);
  }

  dispose(): void {
    for (const fn of this.trash) fn();
    this.trash.length = 0;
    this.updaters.length = 0;
    while (this.object.children.length > 0) {
      this.object.remove(this.object.children[this.object.children.length - 1]);
    }
  }
}

/**
 * Dispose every geometry/material in a subtree. Sprites carry three's shared
 * internal geometry, and Sprite is NOT a Mesh subclass, so the instanceof
 * guard below naturally skips them.
 */
export function disposeGroup(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points) {
      o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) m.dispose();
    }
  });
}
