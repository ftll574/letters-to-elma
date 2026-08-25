import type * as THREE from 'three';
import { Signal } from './emitter';
import type { MessagePointData } from './types';

/**
 * Sanity gate on the vertical axis (F1): message anchors sit near prop level
 * (y ≈ 0.9–1.25) while the camera rides the authored path at eye height
 * (y ≈ 1.5–1.8), so |dy| is normally < 1. Proximity itself is HORIZONTAL
 * (dx,dz) vs the point radius; this window only rejects gross mismatches
 * (e.g. an anchor left floating far above/below the walkable rail).
 */
const VERTICAL_WINDOW = 2.0;

export interface InteractivePoint {
  readonly id: string;
  readonly data: MessagePointData;
  /** World-space anchor; integration may nudge these with scene-artist. */
  position: THREE.Vector3;
  radius: number;
  discovered: boolean;
}

/**
 * Proximity-based memory-light discovery — no raycasting. Per-frame work is a
 * squared-distance scan writing only scalars; prompt changes are edge-triggered.
 */
export class InteractionSystem {
  /** Fires with the approach label when the in-range point changes. */
  readonly onPromptChange = new Signal<string | null>();
  /** Fires when the player confirms on the currently-in-range point. */
  readonly onActivate = new Signal<InteractivePoint>();

  private points: InteractivePoint[] = [];
  activeId: string | null = null;

  setPoints(points: readonly InteractivePoint[]): void {
    this.points = points.slice();
    this.setActive(null);
  }

  clearPoints(): void {
    this.points.length = 0;
    this.setActive(null);
  }

  getPoints(): readonly InteractivePoint[] {
    return this.points;
  }

  findById(id: string): InteractivePoint | null {
    for (let i = 0; i < this.points.length; i++) {
      if (this.points[i].id === id) return this.points[i];
    }
    return null;
  }

  countDiscovered(): number {
    let n = 0;
    for (let i = 0; i < this.points.length; i++) {
      if (this.points[i].discovered) n++;
    }
    return n;
  }

  markDiscovered(id: string): void {
    const p = this.findById(id);
    if (p !== null) p.discovered = true;
  }

  /** Called once per frame with the camera world position components. */
  update(camX: number, camY: number, camZ: number): void {
    let best: InteractivePoint | null = null;
    let bestD = Infinity;
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      if (p.discovered) continue;
      // F1: proximity is HORIZONTAL (dx,dz) vs radius — anchors sit at prop
      // height while the camera rides eye level, so folding dy into the
      // distance starved every trigger (~2.15u of the 2.4u budget). |dy| is
      // gated separately by VERTICAL_WINDOW.
      const dx = p.position.x - camX;
      const dz = p.position.z - camZ;
      const r = p.radius;
      const d2 = dx * dx + dz * dz;
      const dy = Math.abs(p.position.y - camY);
      if (d2 <= r * r && dy < VERTICAL_WINDOW && d2 < bestD) {
        best = p;
        bestD = d2;
      }
    }
    const id = best !== null ? best.id : null;
    if (id !== this.activeId) {
      this.setActive(id);
    }
  }

  /** Confirm the in-range point. Returns it, or null when nothing is in range. */
  activateCurrent(): InteractivePoint | null {
    if (this.activeId === null) return null;
    const p = this.findById(this.activeId);
    if (p === null) return null;
    this.onActivate.emit(p);
    return p;
  }

  private setActive(id: string | null): void {
    if (id === this.activeId) return;
    this.activeId = id;
    let label: string | null = null;
    if (id !== null) {
      const p = this.findById(id);
      label = p !== null ? p.data.label : null;
    }
    this.onPromptChange.emit(label);
  }
}
