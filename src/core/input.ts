import { Signal, Signal0 } from './emitter';

export const UI_GUARD_ATTR = 'data-elma-ui';

/** Click-vs-drag slop: pointer confirms fire on release only inside this radius. */
const DRAG_CONFIRM_SLOP_PX = 6;

function clampUnit(v: number): number {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}

/**
 * Pointer / wheel / keyboard input. Emits raw intents only; the orchestrator
 * (main.ts) decides semantics: confirm resolves to close-card / open-letter /
 * nudge-forward depending on state. Events targeting elements inside
 * `[data-elma-ui]` are ignored so DOM buttons never double-fire scene actions.
 *
 * v3: POINTER confirms are deferred to pointerup so a look-drag (WalkController
 * free-look) never fires a scene confirm mid-drag. The F3 visibility gate is
 * evaluated at down-time and honored on release only if the pointer stayed
 * inside DRAG_CONFIRM_SLOP_PX. Keyboard Enter/Space keep their immediate,
 * ungated semantics.
 */
export class InputController {
  /** Raw pointer position normalized to [-1, 1] (screen center = 0). */
  pointerNX = 0;
  pointerNY = 0;

  /** Wheel / arrow-key advance steps (+1 forward, −1 backward). */
  readonly onAdvance = new Signal<number>();
  /** Click / tap / Enter / Space primary action. */
  readonly onConfirm = new Signal0();
  /** Escape. */
  readonly onCancel = new Signal0();
  /**
   * Resolves after the very first user gesture — the audio engine awaits this
   * before creating/resuming its AudioContext (qa-plan S1).
   */
  readonly firstGesture: Promise<void>;

  private gestureDone = false;
  private gestureResolve: (() => void) | null = null;

  // Pending pointer-confirm state (v3 click-vs-drag discrimination).
  private pendingPointerId: number | null = null;
  private pendingX = 0;
  private pendingY = 0;
  private pendingGateOk = false;

  /**
   * Optional policy gate for POINTER confirms (F3): when set, a pointerdown
   * outside `[data-elma-ui]` may resolve to onConfirm only if the gate
   * returned true at down-time AND the pointer released within the slop
   * radius. The orchestrator injects "interact prompt currently visible" so
   * idle clicks stay camera-look only; KEYBOARD confirm is deliberately
   * ungated (Enter/Space keep their full close-card / open-letter semantics).
   * Assigned once at wiring time — no per-event allocation.
   */
  pointerConfirmGate: (() => boolean) | null = null;

  constructor() {
    this.firstGesture = new Promise<void>((resolve) => {
      this.gestureResolve = resolve;
    });
    window.addEventListener('wheel', this.onWheelBound, { passive: true });
    window.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerCancelBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('keydown', this.onKeyDownBound);
  }

  dispose(): void {
    window.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerCancelBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
  }

  private markGesture(): void {
    if (this.gestureDone) return;
    this.gestureDone = true;
    if (this.gestureResolve) {
      const resolve = this.gestureResolve;
      resolve();
      this.gestureResolve = null; // allow GC of the closure chain
    }
  }

  private isUiEvent(e: Event): boolean {
    const t = e.target;
    return !!(t instanceof Element && t.closest(`[${UI_GUARD_ATTR}]`));
  }

  private readonly onWheelBound = (e: WheelEvent): void => {
    this.markGesture();
    if (this.isUiEvent(e)) return;
    const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
    this.onAdvance.emit(delta > 0 ? 1 : -1);
  };

  private readonly onPointerDownBound = (e: PointerEvent): void => {
    this.markGesture();
    if (this.isUiEvent(e)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Arm a potential confirm; emission happens on release (v3 click≠drag).
    this.pendingPointerId = e.pointerId;
    this.pendingX = e.clientX;
    this.pendingY = e.clientY;
    this.pendingGateOk =
      this.pointerConfirmGate !== null ? this.pointerConfirmGate() : true;
  };

  private readonly onPointerUpBound = (e: PointerEvent): void => {
    if (e.pointerId !== this.pendingPointerId) return;
    const dx = e.clientX - this.pendingX;
    const dy = e.clientY - this.pendingY;
    this.pendingPointerId = null;
    const slopSq = DRAG_CONFIRM_SLOP_PX * DRAG_CONFIRM_SLOP_PX;
    if (dx * dx + dy * dy <= slopSq && this.pendingGateOk) {
      this.onConfirm.emit();
    }
  };

  private readonly onPointerCancelBound = (e: PointerEvent): void => {
    if (e.pointerId === this.pendingPointerId) this.pendingPointerId = null;
  };

  private readonly onPointerMoveBound = (e: PointerEvent): void => {
    this.pointerNX = clampUnit((e.clientX / window.innerWidth) * 2 - 1);
    this.pointerNY = clampUnit((e.clientY / window.innerHeight) * 2 - 1);
  };

  private readonly onKeyDownBound = (e: KeyboardEvent): void => {
    this.markGesture();
    switch (e.key) {
      case 'ArrowRight':
      case 'd':
      case 'D':
        if (!this.isUiEvent(e)) this.onAdvance.emit(1);
        break;
      case 'ArrowLeft':
      case 'a':
      case 'A':
        if (!this.isUiEvent(e)) this.onAdvance.emit(-1);
        break;
      case 'Enter':
      case ' ':
        if (!this.isUiEvent(e)) this.onConfirm.emit();
        break;
      case 'Escape':
        this.onCancel.emit();
        break;
      default:
        break;
    }
  };
}
