export type UpdateFn = (dt: number, elapsed: number) => void;

const MAX_DT = 0.1;

/**
 * requestAnimationFrame driver with clamped delta time. One bound tick
 * function for the whole lifetime — no per-frame closures.
 */
export class Loop {
  private fns: UpdateFn[] = [];
  private rafId = 0;
  private running = false;
  private last = 0;
  private elapsedAccum = 0;

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > MAX_DT) dt = MAX_DT;
    if (dt < 0) dt = 0;
    this.elapsedAccum += dt;
    for (let i = 0; i < this.fns.length; i++) {
      this.fns[i](dt, this.elapsedAccum);
    }
    this.rafId = window.requestAnimationFrame(this.tick);
  };

  add(fn: UpdateFn): void {
    this.fns.push(fn);
  }

  remove(fn: UpdateFn): void {
    const i = this.fns.indexOf(fn);
    if (i >= 0) this.fns.splice(i, 1);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.rafId = window.requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.rafId !== 0) window.cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  get elapsed(): number {
    return this.elapsedAccum;
  }
}
