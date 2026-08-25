/**
 * ShardInventory — collectible "memory shard" inventory (route-agnostic).
 *
 * v2 evolution of v1's discovered-points Set: shards are the unit of
 * exploration progress across both routes. Pure data structure — chapter
 * grouping, HUD rendering, and lantern wiring stay with the orchestrator.
 *
 * Allocation discipline: add()/load() allocate events (event-time, click-driven,
 * never per-tick); has()/size/countByPrefix() are allocation-free.
 */
import { Signal, Signal0 } from '../core/emitter';
import { Vector3 } from 'three';

export interface ShardCollectEvent {
  id: string;
  total: number;
}

/**
 * World-space shard spawn (t3 pickup mechanic). Ids must match the route's
 * SHARDS entries (`${envKey}-${slug}` style per the frozen data contract);
 * the visual glow itself stays diorama-side (scene-artist / t5).
 */
export interface ShardPlacement {
  id: string;
  /** Prompt label shown when in range (zh-Hant, short). */
  label: string;
  /** World anchor (copied into the system). */
  position: Vector3;
  /** Pickup radius override. Default DEFAULT_PICKUP_RADIUS. */
  radius?: number;
}

const DEFAULT_PICKUP_RADIUS = 2.0;

/**
 * Proximity scanner for placed shards. Mirrors core/interaction.ts's shape
 * deliberately (edge-triggered onPromptChange + confirm-time activate) so the
 * orchestrator wires it exactly like letter points: update(cam) each tick,
 * input.onConfirm → tryCollect().
 *
 * Zero steady-state allocations: scan uses squared distances against a
 * preallocated delta vector; prompts fire only on state edges.
 * Collection is idempotent by construction — collected ids (per ShardInventory)
 * are skipped entirely, so re-approaching a taken shard never re-prompts
 * (qa-plan-v3 S14/G-C).
 */
export class ShardPickupSystem {
  /** Edge-triggered prompt text (null = nothing in range). */
  readonly onPromptChange = new Signal<string | null>();
  /** Fired by tryCollect() while a shard is in range — collect feedback hooks here. */
  readonly onActivate = new Signal<ShardPlacement>();

  private readonly inventory: ShardInventory;
  private readonly placements = new Map<string, ShardPlacement>();
  private activeId: string | null = null;
  private readonly _delta = new Vector3(); // scratch

  constructor(inventory: ShardInventory) {
    this.inventory = inventory;
  }

  /** Replace chapter placements. Copies each entry (wiring-time allocs OK). */
  setPlacements(list: ReadonlyArray<ShardPlacement>): void {
    this.placements.clear();
    for (const p of list) {
      if (!p || typeof p.id !== 'string' || !(p.position instanceof Vector3)) continue;
      this.placements.set(p.id, {
        id: p.id,
        label: p.label,
        position: p.position.clone(),
        radius: p.radius,
      });
    }
    this.setActive(null, '');
  }

  clearPlacements(): void {
    if (this.placements.size === 0) return;
    this.placements.clear();
    this.setActive(null, '');
  }

  get count(): number {
    return this.placements.size;
  }

  findById(id: string): ShardPlacement | undefined {
    return this.placements.get(id);
  }

  /**
   * Squared-distance scan over uncollected placements; nearest in-range wins.
   * Mirrors core/interaction.ts update(): no allocation, edge-triggered prompt.
   */
  update(camX: number, camY: number, camZ: number): void {
    let bestId: string | null = null;
    let bestLabel = '';
    let bestDist = Number.POSITIVE_INFINITY;
    for (const p of this.placements.values()) {
      if (this.inventory.has(p.id)) continue;
      this._delta.set(p.position.x - camX, p.position.y - camY, p.position.z - camZ);
      const r = p.radius ?? DEFAULT_PICKUP_RADIUS;
      const d2 = this._delta.lengthSq();
      if (d2 > r * r || d2 >= bestDist) continue;
      bestDist = d2;
      bestId = p.id;
      bestLabel = p.label;
    }
    if (bestId !== this.activeId) this.setActive(bestId, bestLabel);
  }

  /**
   * Confirm-time collection attempt. Returns and emits the in-range placement,
   * or null. The caller performs inventory.add(id) (or relies on the signal).
   */
  tryCollect(): ShardPlacement | null {
    if (this.activeId === null) return null;
    const p = this.placements.get(this.activeId);
    if (p === undefined) return null;
    this.onActivate.emit(p);
    return p;
  }

  private setActive(id: string | null, label: string): void {
    if (id === this.activeId) return;
    this.activeId = id;
    this.onPromptChange.emit(id === null ? null : label);
  }
}

/**
 * v1 point ids embed their chapter index as a prefix (`ch0-bench-1`,
 * `ch3-stars-1`); countByPrefix keeps that contract working without new data.
 */
export function chapterPrefix(chapterIndex: number): string {
  return `ch${chapterIndex}-`;
}

export class ShardInventory {
  private readonly ids = new Set<string>();

  /** Newly-collected notification (not fired by load()). */
  readonly onCollect = new Signal<ShardCollectEvent>();
  /** Any mutation incl. bulk load — HUD refresh hook. */
  readonly onChange = new Signal0();

  /** @returns true when the shard was newly collected. */
  add(id: string): boolean {
    if (this.ids.has(id)) return false;
    this.ids.add(id);
    this.onCollect.emit({ id, total: this.ids.size });
    this.onChange.emit();
    return true;
  }

  has(id: string): boolean {
    return this.ids.has(id);
  }

  get size(): number {
    return this.ids.size;
  }

  /** Shards collected within one chapter prefix (e.g. chapterPrefix(2)). */
  countByPrefix(prefix: string): number {
    let n = 0;
    for (const id of this.ids) {
      if (id.startsWith(prefix)) n += 1;
    }
    return n;
  }

  toArray(): string[] {
    return [...this.ids];
  }

  /** Bulk restore from save; replaces contents. Fires onChange once. */
  load(ids: readonly string[]): void {
    this.ids.clear();
    for (const id of ids) this.ids.add(id);
    this.onChange.emit();
  }

  clear(): void {
    if (this.ids.size === 0) return;
    this.ids.clear();
    this.onChange.emit();
  }
}
