/**
 * Minimal typed signals. Listeners must not unsubscribe while an emit is in
 * progress (iteration is a plain indexed loop). on/off allocate transiently at
 * wiring time only — never per frame.
 */
export class Signal<T> {
  private listeners: ((payload: T) => void)[] = [];

  on(fn: (payload: T) => void): void {
    this.listeners.push(fn);
  }

  off(fn: (payload: T) => void): void {
    const i = this.listeners.indexOf(fn);
    if (i >= 0) this.listeners.splice(i, 1);
  }

  emit(payload: T): void {
    for (let i = 0; i < this.listeners.length; i++) {
      this.listeners[i](payload);
    }
  }
}

/** Signal without a payload. */
export class Signal0 {
  private listeners: (() => void)[] = [];

  on(fn: () => void): void {
    this.listeners.push(fn);
  }

  off(fn: () => void): void {
    const i = this.listeners.indexOf(fn);
    if (i >= 0) this.listeners.splice(i, 1);
  }

  emit(): void {
    for (let i = 0; i < this.listeners.length; i++) {
      this.listeners[i]();
    }
  }
}
