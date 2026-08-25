import * as THREE from 'three';
import { Signal0 } from './emitter';

const WHEEL_STEP = 0.02;
const CLICK_STEP = 0.05;
const PROGRESS_LAMBDA = 2.6;
const POINTER_LAMBDA = 6;
const LOOK_AHEAD = 3.4;
const PARALLAX_AMP = 0.9;
const UP = new THREE.Vector3(0, 1, 0);

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Dollies the camera along a Catmull-Rom path with eased progress and a
 * pointer-parallax look target. All per-frame math writes into preallocated
 * scratch vectors — zero allocations once the path is installed.
 */
export class CameraRig {
  reducedMotion = false;
  /** Normalized progress along the current path [0..1]. */
  progress = 0;
  /** Fired once when the player reaches the end of the path. */
  readonly onEnd = new Signal0();

  private target = 0;
  private curve: THREE.CatmullRomCurve3 | null = null;
  private nx = 0;
  private ny = 0;
  private snx = 0;
  private sny = 0;
  private endFired = false;

  private readonly pos = new THREE.Vector3();
  private readonly tan = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly side = new THREE.Vector3();

  /**
   * Install a chapter path (≥ 2 world-space waypoints). The array is copied,
   * so callers may mutate their source afterwards.
   */
  setPath(points: readonly THREE.Vector3[]): void {
    this.curve =
      points.length >= 2
        ? new THREE.CatmullRomCurve3(points.slice(), false, 'catmullrom', 0.35)
        : null;
    this.progress = 0;
    this.target = 0;
    this.endFired = false;
    this.snx = 0;
    this.sny = 0;
  }

  hasPath(): boolean {
    return this.curve !== null;
  }

  /** Sample a point along the current path; out receives the result. */
  sampleAt(t: number, out: THREE.Vector3): boolean {
    if (this.curve === null) return false;
    this.curve.getPointAt(clamp01(t), out);
    return true;
  }

  /** steps > 0 forward, < 0 backward (wheel/arrow granularity). */
  advance(steps: number): void {
    this.setTarget(this.target + steps * WHEEL_STEP);
  }

  /** Small click-nudge forward. */
  nudge(): void {
    this.setTarget(this.target + CLICK_STEP);
  }

  /** Feed normalized pointer position from InputController each frame. */
  setPointer(nx: number, ny: number): void {
    this.nx = nx;
    this.ny = ny;
  }

  update(dt: number, camera: THREE.PerspectiveCamera): void {
    // Ease the smoothed parallax pointer toward the raw one.
    const pk = 1 - Math.exp(-dt * POINTER_LAMBDA);
    this.snx += (this.nx - this.snx) * pk;
    this.sny += (this.ny - this.sny) * pk;

    if (this.curve === null) return;

    // Exponential damping toward the scroll target — no timers, no snapping.
    const k = 1 - Math.exp(-dt * PROGRESS_LAMBDA);
    this.progress += (this.target - this.progress) * k;
    this.progress = clamp01(this.progress);

    const t = this.progress;
    this.curve.getPointAt(t, this.pos);
    this.curve.getTangentAt(t, this.tan);

    const amp = this.reducedMotion ? PARALLAX_AMP * 0.25 : PARALLAX_AMP;
    this.look.copy(this.pos).addScaledVector(this.tan, LOOK_AHEAD);
    this.side.copy(this.tan).cross(UP);
    if (this.side.lengthSq() > 1e-8) {
      this.side.normalize();
    } else {
      this.side.set(1, 0, 0); // degenerate vertical tangent fallback
    }
    this.look.addScaledVector(this.side, this.snx * amp);
    this.look.y += -this.sny * amp * 0.5;

    camera.position.copy(this.pos);
    camera.lookAt(this.look);

    if (!this.endFired && this.target >= 1 && this.progress > 0.995) {
      this.endFired = true;
      this.onEnd.emit();
    }
  }

  private setTarget(v: number): void {
    this.target = v < 0 ? 0 : v > 1 ? 1 : v;
  }
}
