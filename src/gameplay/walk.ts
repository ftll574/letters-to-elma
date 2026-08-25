/**
 * WalkController — v3 FREE-ROAM movement (true-RPG style), replacing the
 * v2 rail walker after user direction 「腳色移動可以像是真正的RPG遊戲」.
 *
 * Model: first-person free walk on the ground plane.
 *  - WASD / arrows / left stick move RELATIVE TO THE CAMERA HEADING
 *    (W = where you look, A/D strafe), like a classic RPG.
 *  - Drag-look steers the view and PERSISTS — no spring recenter, no auto
 *    turning (rev: 「不要自己移動就要轉向」/「視角也不要一直滾動」). The view
 *    only rotates when the player drags it.
 *  - No bob, no roll, no procedural shake: the camera glides (rev4).
 *  - The authored CHAPTER_PATHS still matter: waypoint[0] is the SPAWN,
 *    its y sets the eye height, the tangent toward waypoint[1] sets the
 *    initial heading, and the LAST waypoint becomes the chapter EXIT point —
 *    walking within EXIT_RADIUS of it emits onEnd exactly like the old rail
 *    end did (same unread-hint handoff in main.ts).
 *  - A soft circular bound (setBounds) keeps the player on each diorama's
 *    ground disc / shore shelf; the last chapter can clearExit() because it
 *    ends through its own finale instead.
 *
 * Preserved contracts:
 *  - Zero steady-state allocations in update(); wiring-time allocation OK.
 *  - Touch virtual joystick guarded by `[data-elma-ui]`; touch look-drag is
 *    right-half-screen only.
 *  - prefers-reduced-motion disables the drag-look layer entirely.
 *  - autoWalk stays OFF by default (user-directed pure-manual change);
 *    setAutoWalk(true) remains an accessibility hatch (auto forward walk).
 *  - Debug surface: walk.autoWalk default false; orchestrator reads
 *    isEnabled()/getSpeed()/onEnd as before.
 *  - rev5: exit is a generous capture disc (r 6.5) around the last waypoint,
 *    marked by a light-pillar beacon the orchestrator parks via getExit() —
 *    free-roam approaches from any angle, so the target must be visible.
 *    Held keys survive letter/transition gates — browsers send ONE keydown
 *    per physical press, so clearing the held-set on disable dead-stopped
 *    every player (CDP-verified).
 */
import { Vector3 } from 'three';
import type { Camera } from 'three';
import { Signal0 } from '../core/emitter';
import { UI_GUARD_ATTR } from '../core/input';

const DEFAULT_FORWARD_SPEED = 3.4; // world units / second
const DEFAULT_STRAFE_SPEED = 2.4;
const MOVE_SMOOTH_RATE = 10; // accel/decel easing for both axes
const LOOK_DRAG_RAD_PER_PX = 0.0022;
const LOOK_ARM_PX = 9; // pointer must travel this far before look engages
const LOOK_PITCH_UP = 0.72;
const LOOK_PITCH_DOWN = -0.55;
const LOOK_EASE_RATE = 14;
// Free-roam approaches the exit from any angle (the rail used to guarantee
// a through-pass) — the capture disc must be generous, and the beacon in
// main.ts makes the target findable at all.
const EXIT_RADIUS = 6.5;
const EXIT_MIN_TRAVEL = 4.0; // spawn-adjacent waypoints don't count as exits
const JOYSTICK_RADIUS_PX = 56;
const JOYSTICK_DEADZONE = 0.16;
const TOUCH_LOOK_MIN_X_FRAC = 0.45; // right-half-screen drag = look

export interface WalkBounds {
  /** Circle centre + radius of walkable ground (world space, XZ plane). */
  x: number;
  z: number;
  r: number;
}

export interface WalkControllerOptions {
  /**
   * Authored waypoints (world space). [0] spawns the player (its y IS the
   * eye height — F1: never offset again), [1] sets the initial heading,
   * the last one is the chapter exit. Copied.
   */
  path?: readonly Vector3[];
  forwardSpeed?: number;
  strafeSpeed?: number;
  /** Parent for the touch joystick DOM. Defaults to document.body. */
  parent?: HTMLElement;
}

export class WalkController {
  /** Emitted once the player reaches the chapter exit point. */
  readonly onEnd = new Signal0();

  // Free-roam state (plain scalars — zero per-tick allocation).
  private posX = 0;
  private posZ = 0;
  private eyeY = 1.6;
  private yaw = 0; // radians; 0 faces −Z (three.js convention)
  private pitch = 0;
  private yawTarget = 0;
  private pitchTarget = 0;

  private exitX = 0;
  private exitZ = 0;
  private exitY = 0;
  private hasExit = false;
  private initialExitDist = 1;

  private bounds: WalkBounds | null = null;

  private endFired = false;
  private enabled = false;
  private reducedMotion = false;
  /** Legacy accessibility flag — OFF by default (pure-manual directive). */
  private autoWalk = false;
  /** Normalized speed ∈ [0,1] from the last update() tick (SFX hook). */
  private lastSpeed01 = 0;

  private readonly forwardSpeed: number;
  private readonly strafeSpeed: number;

  private readonly heldActions = new Set<'forward' | 'back' | 'left' | 'right'>();

  // Virtual joystick state (touch).
  private joyX = 0;
  private joyY = 0;
  private joyPointerId: number | null = null;
  private joyRoot: HTMLDivElement | null = null;
  private joyKnob: HTMLDivElement | null = null;
  private joyStyle: HTMLStyleElement | null = null;

  // Look-drag state.
  private lookPointerId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;
  private lookArmed = false;
  private lookArmDist = 0;

  // Smoothed move axes ∈ [-1,1].
  private fwdSmooth = 0;
  private strafeSmooth = 0;

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target;
    if (
      target instanceof Element &&
      target.closest(`[${UI_GUARD_ATTR}]`) !== null
    ) {
      return;
    }
    const action = KEY_ACTIONS.get(e.code);
    if (action === undefined || !this.enabled) return;
    if (e.repeat) {
      e.preventDefault();
      return;
    }
    e.preventDefault(); // keep arrow keys from scrolling the page
    this.heldActions.add(action);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const action = KEY_ACTIONS.get(e.code);
    if (action !== undefined) this.heldActions.delete(action);
  };

  private readonly onBlur = (): void => {
    this.heldActions.clear();
  };

  // --- look-drag handlers (window-level, allocation-free) -------------------

  private readonly onLookDown = (e: PointerEvent): void => {
    if (!this.enabled || this.reducedMotion || this.lookPointerId !== null) {
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const t = e.target;
    if (t instanceof Element && t.closest(`[${UI_GUARD_ATTR}]`) !== null) return;
    if (
      e.pointerType !== 'mouse' &&
      e.clientX < window.innerWidth * TOUCH_LOOK_MIN_X_FRAC
    ) {
      return; // touch: the left side belongs to the joystick
    }
    this.lookPointerId = e.pointerId;
    this.lookLastX = e.clientX;
    this.lookLastY = e.clientY;
    this.lookArmed = false;
    this.lookArmDist = 0;
  };

  private readonly onLookMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.lookPointerId) return;
    const dx = e.clientX - this.lookLastX;
    const dy = e.clientY - this.lookLastY;
    this.lookLastX = e.clientX;
    this.lookLastY = e.clientY;
    if (!this.lookArmed) {
      this.lookArmDist += Math.hypot(dx, dy);
      if (this.lookArmDist < LOOK_ARM_PX) return; // dead-zone: no view motion
      this.lookArmed = true;
    }
    // Drag right → look right, drag up → look up (FPS-standard mapping).
    this.yawTarget -= dx * LOOK_DRAG_RAD_PER_PX;
    this.pitchTarget = clamp(
      this.pitchTarget - dy * LOOK_DRAG_RAD_PER_PX,
      LOOK_PITCH_DOWN,
      LOOK_PITCH_UP,
    );
  };

  private readonly onLookUp = (e: PointerEvent): void => {
    if (e.pointerId === this.lookPointerId) this.lookPointerId = null;
  };

  private readonly onJoyDown = (e: PointerEvent): void => {
    if (this.joyPointerId !== null) return;
    this.joyPointerId = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.updateJoyFromEvent(e);
    e.preventDefault();
  };

  private readonly onJoyMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.joyPointerId) return;
    this.updateJoyFromEvent(e);
    e.preventDefault();
  };

  private readonly onJoyUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.joyPointerId) return;
    this.joyPointerId = null;
    this.joyX = 0;
    this.joyY = 0;
    if (this.joyKnob !== null) this.joyKnob.style.transform = 'translate(-50%, -50%)';
  };

  constructor(options: WalkControllerOptions = {}) {
    this.forwardSpeed = options.forwardSpeed ?? DEFAULT_FORWARD_SPEED;
    this.strafeSpeed = options.strafeSpeed ?? DEFAULT_STRAFE_SPEED;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('pointerdown', this.onLookDown);
    window.addEventListener('pointermove', this.onLookMove);
    window.addEventListener('pointerup', this.onLookUp);
    window.addEventListener('pointercancel', this.onLookUp);

    if (options.path !== undefined) this.setPath(options.path);
    this.installJoystick(options.parent ?? document.body);
  }

  /**
   * Load a chapter: waypoint[0] = spawn (its y is the eye height), the
   * tangent toward [1] sets the initial heading, the LAST waypoint becomes
   * the exit point. Resets run-state (endFired/pitch); keeps the current
   * bounds until setBounds is called again.
   */
  setPath(points: readonly Vector3[]): void {
    if (points.length < 2) return;
    const a = points[0];
    const b = points[1];
    this.posX = a.x;
    this.posZ = a.z;
    this.eyeY = a.y;
    // Face along the authored opening tangent: forward = (−sin yaw, −cos yaw).
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    this.yaw = Math.atan2(-dx, -dz);
    this.yawTarget = this.yaw;
    this.pitch = 0;
    this.pitchTarget = 0;
    const last = points[points.length - 1];
    this.exitX = last.x;
    this.exitZ = last.z;
    this.exitY = last.y - 1.6; // waypoint y is eye height → ground level
    this.hasExit =
      Math.hypot(last.x - a.x, last.z - a.z) > EXIT_RADIUS + EXIT_MIN_TRAVEL;
    this.initialExitDist = Math.max(
      Math.hypot(this.exitX - a.x, this.exitZ - a.z),
      1e-4,
    );
    this.endFired = false;
  }

  /** Soft walkable circle (ground disc / shore shelf). Null disables clamping. */
  setBounds(bounds: WalkBounds | null): void {
    this.bounds = bounds === null ? null : { ...bounds };
    // rev5: NEVER relocate the player to fit a bound (an earlier draft
    // rim-pulled spawns up to 21 units — authored framing is sacred).
    // If the spawn sits outside the disc, grow the disc instead.
    if (this.bounds !== null) {
      const need =
        Math.hypot(this.posX - this.bounds.x, this.posZ - this.bounds.z) + 2;
      if (need > this.bounds.r) this.bounds.r = need;
    }
  }

  /** Disable the exit point (final chapter ends through its own finale). */
  clearExit(): void {
    this.hasExit = false;
  }

  /**
   * Current exit point (world XZ + ground Y) or null when the chapter has no
   * armed exit — the orchestrator parks its light-pillar beacon here.
   */
  getExit(): { x: number; y: number; z: number } | null {
    return this.hasExit ? { x: this.exitX, y: this.exitY, z: this.exitZ } : null;
  }

  /**
   * Master gate — false while letter cards / transitions / photo mode hold
   * input. rev5: disabling NO LONGER clears held keys — the browser sends
   * only ONE keydown per physical press, so clearing here made the character
   * dead-stop after every letter/transition until re-press (CDP-verified).
   * keyup is always observed (window-level), so stale holds can't linger.
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.lookPointerId = null;
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setReducedMotion(reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;
    if (reducedMotion) {
      this.lookPointerId = null;
    }
  }

  /**
   * Accessibility toggle — OFF by default since the user-directed pure-manual
   * change: when true the player walks forward automatically whenever no
   * manual forward/back input is held. Manual input overrides per-instant.
   */
  setAutoWalk(on: boolean): void {
    this.autoWalk = on;
  }

  isAutoWalk(): boolean {
    return this.autoWalk;
  }

  /** Progress toward the chapter exit ∈ [0,1]; 0 when no exit is armed. */
  getProgress(): number {
    if (!this.hasExit || this.endFired) return this.endFired ? 1 : 0;
    const d = Math.hypot(this.exitX - this.posX, this.exitZ - this.posZ);
    return clamp01(1 - d / this.initialExitDist);
  }

  /** Test hook: inject a normalized joystick vector directly. */
  setJoystickVector(x: number, y: number): void {
    this.joyX = clamp(x, -1, 1);
    this.joyY = clamp(y, -1, 1);
  }

  /**
   * QA hook (debug surface only): hard-teleport the free-roam player. Does
   * NOT touch endFired — the exit check stays honest after the jump.
   */
  debugTeleport(x: number, z: number): void {
    this.posX = x;
    this.posZ = z;
  }

  /** Live look angles in radians (QA probe hook; additive surface). */
  getLookOffsets(): { yaw: number; pitch: number } {
    return { yaw: this.yaw, pitch: this.pitch };
  }

  /**
   * Normalized movement speed in [0,1] (1 = full forward speed), refreshed by
   * the last update() tick — the hook the audio footstep driver reads.
   */
  getSpeed(): number {
    return this.lastSpeed01;
  }

  /**
   * Advance the free-roam simulation and drive `camera`. Zero allocations.
   * Early-outs (camera untouched) when disabled.
   */
  update(dt: number, camera: Camera): void {
    if (!this.enabled) {
      this.lastSpeed01 = 0; // disabled/idle reads as stationary to SFX drivers
      return;
    }

    let fwd = 0;
    let strafe = 0;
    if (this.heldActions.has('forward')) fwd += 1;
    if (this.heldActions.has('back')) fwd -= 1;
    if (this.heldActions.has('right')) strafe += 1;
    if (this.heldActions.has('left')) strafe -= 1;
    fwd = clamp(fwd + this.joyY, -1, 1); // stick up = forward
    strafe = clamp(strafe + this.joyX, -1, 1);
    if (this.autoWalk && fwd === 0) fwd = 1; // hands-free advance (a11y)

    // Exponential-smooth both axes so starts/stops ease.
    const kMove = 1 - Math.exp(-dt * MOVE_SMOOTH_RATE);
    this.fwdSmooth += (fwd - this.fwdSmooth) * kMove;
    this.strafeSmooth += (strafe - this.strafeSmooth) * kMove;
    if (this.fwdSmooth < 0.001 && this.fwdSmooth > -0.001) this.fwdSmooth = 0;
    if (this.strafeSmooth < 0.001 && this.strafeSmooth > -0.001) {
      this.strafeSmooth = 0;
    }

    // Camera-relative movement on the ground plane.
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const vx = (-sinY * this.fwdSmooth * this.forwardSpeed) +
      (cosY * this.strafeSmooth * this.strafeSpeed);
    const vz = (-cosY * this.fwdSmooth * this.forwardSpeed) +
      (-sinY * this.strafeSmooth * this.strafeSpeed);
    this.posX += vx * dt;
    this.posZ += vz * dt;

    // Soft circular bound — slide along the rim, never hard-block feel.
    if (this.bounds !== null) {
      const bx = this.posX - this.bounds.x;
      const bz = this.posZ - this.bounds.z;
      const d = Math.hypot(bx, bz);
      if (d > this.bounds.r) {
        const s = this.bounds.r / d;
        this.posX = this.bounds.x + bx * s;
        this.posZ = this.bounds.z + bz * s;
      }
    }

    const speedMag = Math.hypot(vx, vz);
    this.lastSpeed01 =
      this.forwardSpeed > 0 ? Math.min(1, speedMag / this.forwardSpeed) : 0;

    // Chapter exit: entered the beacon disc → same handoff as the old rail
    // end (unread-hint beat lives in the orchestrator). rev5 note: a travel-
    // arming gate (75% of path length) was tried and REMOVED — a free-roam
    // player can legitimately pass the exit before any distance threshold,
    // then never return; the visible beacon + generous disc is the honest
    // contract, and the unread-letter hint already guards pacing.
    if (
      !this.endFired &&
      this.hasExit &&
      Math.hypot(this.exitX - this.posX, this.exitZ - this.posZ) <= EXIT_RADIUS
    ) {
      this.endFired = true;
      this.onEnd.emit();
    }

    // Pose the camera: persistent look angles, zero procedural shake.
    const kEase = 1 - Math.exp(-dt * LOOK_EASE_RATE);
    this.yaw += (this.yawTarget - this.yaw) * kEase;
    this.pitch += (this.pitchTarget - this.pitch) * kEase;
    camera.position.set(this.posX, this.eyeY, this.posZ);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(this.pitch, this.yaw, 0);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pointermove', this.onJoyMove);
    window.removeEventListener('pointerup', this.onJoyUp);
    window.removeEventListener('pointercancel', this.onJoyUp);
    window.removeEventListener('pointerdown', this.onLookDown);
    window.removeEventListener('pointermove', this.onLookMove);
    window.removeEventListener('pointerup', this.onLookUp);
    window.removeEventListener('pointercancel', this.onLookUp);
    this.heldActions.clear();
    this.joyRoot?.remove();
    this.joyStyle?.remove();
    this.joyRoot = null;
    this.joyKnob = null;
    this.joyStyle = null;
  }

  // --- touch joystick -------------------------------------------------------

  private installJoystick(parent: HTMLElement): void {
    const style = document.createElement('style');
    style.textContent = [
      `.walk-joy{position:fixed;left:26px;bottom:30px;width:${JOYSTICK_RADIUS_PX * 2}px;height:${JOYSTICK_RADIUS_PX * 2}px;border-radius:50%;`,
      `border:1px solid rgba(255,255,255,.28);background:rgba(10,12,24,.35);display:none;align-items:center;justify-content:center;`,
      `touch-action:none;z-index:60;user-select:none;-webkit-user-select:none;}`,
      `.walk-joy.is-live{display:flex;}`,
      `.walk-joy-knob{position:absolute;left:50%;top:50%;width:52px;height:52px;border-radius:50%;`,
      `background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.45);transform:translate(-50%,-50%);pointer-events:none;}`,
    ].join('');
    document.head.appendChild(style);
    this.joyStyle = style;

    const root = document.createElement('div');
    root.className = 'walk-joy';
    root.setAttribute(UI_GUARD_ATTR, '');
    root.setAttribute('aria-hidden', 'true');
    const knob = document.createElement('div');
    knob.className = 'walk-joy-knob';
    root.appendChild(knob);
    parent.appendChild(root);
    this.joyRoot = root;
    this.joyKnob = knob;

    root.addEventListener('pointerdown', this.onJoyDown);
    window.addEventListener('pointermove', this.onJoyMove);
    window.addEventListener('pointerup', this.onJoyUp);
    window.addEventListener('pointercancel', this.onJoyUp);

    // Show only on coarse pointers (phones/tablets); desktop uses WASD.
    if (window.matchMedia('(pointer: coarse)').matches) {
      root.classList.add('is-live');
    }
  }

  private updateJoyFromEvent(e: PointerEvent): void {
    if (this.joyRoot === null || this.joyKnob === null) return;
    const rect = this.joyRoot.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let nx = (e.clientX - cx) / JOYSTICK_RADIUS_PX;
    let ny = (e.clientY - cy) / JOYSTICK_RADIUS_PX;
    const mag = Math.hypot(nx, ny);
    if (mag > 1) {
      nx /= mag;
      ny /= mag;
    }
    const m = Math.hypot(nx, ny);
    if (m < JOYSTICK_DEADZONE) {
      this.joyX = 0;
      this.joyY = 0;
    } else {
      const rescaled = (m - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE);
      this.joyX = (nx / m) * rescaled;
      this.joyY = (-ny / m) * rescaled; // screen up = forward
    }
    const kx = this.joyX * JOYSTICK_RADIUS_PX;
    const ky = -this.joyY * JOYSTICK_RADIUS_PX;
    this.joyKnob.style.transform = `translate(calc(-50% + ${kx.toFixed(1)}px), calc(-50% + ${ky.toFixed(1)}px))`;
  }
}

/** e.code → abstract action. */
const KEY_ACTIONS: ReadonlyMap<string, 'forward' | 'back' | 'left' | 'right'> = new Map([
  ['KeyW', 'forward'],
  ['ArrowUp', 'forward'],
  ['KeyS', 'back'],
  ['ArrowDown', 'back'],
  ['KeyA', 'left'],
  ['ArrowLeft', 'left'],
  ['KeyD', 'right'],
  ['ArrowRight', 'right'],
]);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
