/**
 * PhotoMode — v2 photo mode (route-agnostic).
 *
 * Freezes exploration (orchestrator gates WalkController via onActiveChanged),
 * shows a viewfinder overlay, and captures the live frame.
 *
 * Capture pipeline (deliberate choice — see gatekeeper QA hint, recorded here):
 * - NOT preserveDrawingBuffer:true. That taxes EVERY composited frame
 *   (bandwidth/battery, steady-state) to benefit one rare event (shutter) —
 *   against the v1 perf discipline (DPR ≤ 2, zero steady-state waste). If it
 *   were ever chosen, it must move behind the renderer-creation init path
 *   alongside PostFX config (main.ts), not here.
 * - Primary path: STRICT same-task capture. requestCapture() latches a flag;
 *   the orchestrator calls updateTargets(camera) BEFORE postfx.render each
 *   tick (scene-marker projection — no-op when closed/empty), and MUST call
 *   afterRender(renderer) synchronously immediately
 *   after postfx.render(dt) each tick; canvas.toDataURL then snapshots the
 *   still-valid drawing buffer (preserveDrawingBuffer=false is safe ONLY in
 *   the same task as the render).
 * - Black-frame guard: before snapshotting, probe 9 scattered pixels via
 *   gl.readPixels; an all-zero buffer cannot occur under the GRAIN_VIGNETTE
 *   grade (uGrain .045 noise), so all-zero means a stale/composited buffer —
 *   capture aborts, warns, and fires onCaptureFailed instead of storing a
 *   silent black polaroid. Escalation path if some platform ever fails the
 *   probe legitimately: on-demand re-render into a WebGLRenderTarget +
 *   readRenderTargetPixels (full option b).
 *
 * Storage model:
 * - Full-resolution JPEG dataURLs live only for the session (memory).
 * - Small thumbnails (≤256px, q≈0.62) are handed to onPersist for save-v2;
 *   SaveManagerV2 drops them automatically if localStorage quota is hit.
 *
 * Constraints carried from v1: gesture-latched audio (onShutterPressed lets
 * AudioEngine hook a shutter sound without coupling), DPR already capped ≤2
 * upstream, reduced-motion skips overlay transitions.
 */
import { Signal, Signal0 } from '../core/emitter';
import { UI_GUARD_ATTR } from '../core/input';
import { Vector3 } from 'three';
import type { Camera, WebGLRenderer } from 'three';

const DEFAULT_MAX_PHOTOS = 12;
const THUMB_MAX_EDGE = 256;
const FULL_JPEG_QUALITY = 0.85;
const THUMB_JPEG_QUALITY = 0.62;

// --- composition scoring (t3: "scene marker in frame" mechanic) ------------
/** NDC distance to frame center below which a shot scores as composed. */
const TARGET_CENTER_DIST_MAX = 0.55;
/** World distance beyond which a target is too far to score. */
const TARGET_WORLD_RANGE = 26;
/** Minimum world distance (prevents degenerate full-score at zero range). */
const TARGET_WORLD_MIN = 2.5;
/** Score ≥ this marks the target captured (collected polaroid). */
const TARGET_CAPTURE_THRESHOLD = 0.6;
/** NDC off-screen margin used by updateTargets() for marker culling. */
const TARGET_NDC_CULL = 1.25;

// Black-frame guard: deterministic scatter across the drawing buffer.
// All-zero samples are impossible under the GRAIN_VIGNETTE grade (hash noise),
// so all-zero ⇒ stale/cleared buffer ⇒ abort instead of storing black photos.
const PROBE_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [0.5, 0.5],
  [0.25, 0.25],
  [0.75, 0.25],
  [0.25, 0.75],
  [0.75, 0.75],
  [0.5, 0.15],
  [0.5, 0.85],
  [0.12, 0.5],
  [0.88, 0.5],
];
const PX_PIXEL = new Uint8Array(4); // module scratch — synchronous use only

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

const STR_TOGGLE = '拍照';
const STR_GALLERY = '相簿';
const STR_SHUTTER = '快門';
const STR_HINT = '空白鍵或點擊快門';
const STR_EXIT = '離開';
const STR_DELETE = '刪除';
const STR_DOWNLOAD = '下載';
const STR_EMPTY = '還沒有照片。';
const STR_TITLE = '夜空相簿';
const STR_MARK_HINT = '將景點置於框線內，構圖更佳';
const STR_MARK_DONE = '已收錄';

export interface PhotoRecord {
  id: string;
  ts: number;
  /** Session-only full-resolution JPEG dataURL. */
  fullDataUrl: string;
  /** Persistent thumbnail JPEG dataURL. */
  thumbDataUrl: string;
  /** Set when this shot captured a scene marker (composition ≥ threshold). */
  targetId?: string;
  /** Composition score at capture time (0..1); undefined for plain shots. */
  score?: number;
  /** Marker label resolved at capture time (survives chapter switches). */
  targetLabel?: string;
}

/** Shape handed to persistence (no full-res payloads). */
export interface PersistedPhoto {
  id: string;
  ts: number;
  thumbDataUrl: string;
}

/**
 * A photographable scene marker (t3 mechanic — "this IS Amy's mechanic").
 * Anchored to a world position; a shutter press while the marker is in frame
 * scores composition and, above threshold, records it as a collected polaroid.
 */
export interface PhotoTarget {
  /** Stable id — persisted in save v2 `capturedTargets`. */
  id: string;
  label: string;
  /** World-space anchor (copied on setTargets). */
  position: Vector3;
}

export interface TargetCaptureEvent {
  targetId: string;
  score: number;
  photoRecordId: string;
}

export interface PhotoModeOptions {
  maxPhotos?: number;
  /** Restore previously persisted thumbnails on boot (gallery continuity). */
  restore?: readonly PersistedPhoto[];
  onPersist?: (records: readonly PersistedPhoto[]) => void;
  parent?: HTMLElement;
  /** F4(a): gate consulted before ENTERING the viewfinder (KeyP or camera
   * button). Returning false blocks entry; exiting stays always allowed. */
  canToggle?: () => boolean;
}

export class PhotoMode {
  readonly onActiveChanged = new Signal<boolean>();
  readonly onChanged = new Signal0();
  /** Fired the instant the shutter triggers — audio hooks here. */
  readonly onShutterPressed = new Signal0();
  /** Fired when the black-frame guard aborts a capture (integration bug or lost context). */
  readonly onCaptureFailed = new Signal0();
  /** Fired when a shutter press scored ≥ threshold on an uncaptured target (t3 collectible polaroid). */
  readonly onTargetCaptured = new Signal<TargetCaptureEvent>();
  /** Fired when captured-target state changes (integration may refresh HUD/save). */
  readonly onTargetsChanged = new Signal0();

  private readonly maxPhotos: number;
  private readonly onPersist: ((records: readonly PersistedPhoto[]) => void) | undefined;
  private readonly canToggle: (() => boolean) | undefined;
  private readonly records: PhotoRecord[] = [];
  private restoredThumbs = new Map<string, string>(); // id → thumb (restored-only)
  private seq = 0;
  private capturePending = false;
  private active = false;
  private disposed = false;

  // Scene-marker mechanic state. Targets/marker elements are built once per
  // chapter via setTargets(); updateTargets() only repositions (quantized to
  // whole percent so idle frames write nothing) — no per-frame node churn.
  private readonly targets = new Map<string, PhotoTarget>();
  private readonly captured = new Set<string>();
  private readonly markerEls = new Map<string, HTMLSpanElement>();
  private readonly markerPos = new Map<string, { x: number; y: number }>();
  private bestScore: number | null = null;
  private bestId = '';
  private readonly proj = new Vector3(); // scratch — synchronous use only

  private root: HTMLDivElement;
  private viewfinder: HTMLDivElement;
  private markerLayer: HTMLDivElement;
  private hintEl: HTMLParagraphElement;
  private galleryPanel: HTMLDivElement;
  private galleryList: HTMLDivElement;
  private galleryEmpty: HTMLParagraphElement;
  private galleryBadge: HTMLSpanElement;
  private style: HTMLStyleElement;

  constructor(options: PhotoModeOptions = {}) {
    this.maxPhotos = options.maxPhotos ?? DEFAULT_MAX_PHOTOS;
    this.onPersist = options.onPersist;
    this.canToggle = options.canToggle;

    if (options.restore !== undefined) {
      for (const r of options.restore) {
        if (typeof r?.id === 'string' && typeof r.thumbDataUrl === 'string') {
          this.restoredThumbs.set(r.id, r.thumbDataUrl);
        }
      }
    }

    this.style = document.createElement('style');
    this.style.textContent = PHOTO_CSS;
    document.head.appendChild(this.style);

    const parent = options.parent ?? document.body;
    this.root = document.createElement('div');
    this.root.className = 'photo-ui';
    this.root.setAttribute(UI_GUARD_ATTR, '');

    // HUD toggle + gallery entry (always visible, compact).
    const hud = document.createElement('div');
    hud.className = 'photo-hud';
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'photo-btn photo-btn-camera';
    toggleBtn.textContent = `📷 ${STR_TOGGLE}`;
    toggleBtn.addEventListener('click', () => this.requestToggle());
    const galleryBtn = document.createElement('button');
    galleryBtn.type = 'button';
    galleryBtn.className = 'photo-btn photo-btn-gallery';
    galleryBtn.innerHTML = `🖼 ${STR_GALLERY}<span class="photo-badge">0</span>`;
    galleryBtn.addEventListener('click', () => this.toggleGallery());
    hud.append(toggleBtn, galleryBtn);

    this.galleryBadge = galleryBtn.querySelector('.photo-badge') as HTMLSpanElement;

    // Viewfinder overlay.
    this.viewfinder = document.createElement('div');
    this.viewfinder.className = 'photo-viewfinder';
    for (let i = 0; i < 4; i++) {
      const corner = document.createElement('span');
      corner.className = `photo-corner photo-corner-${i}`;
      this.viewfinder.appendChild(corner);
    }
    const grid = document.createElement('div');
    grid.className = 'photo-grid';
    this.viewfinder.appendChild(grid);
    this.markerLayer = document.createElement('div');
    this.markerLayer.className = 'photo-markers';
    this.viewfinder.appendChild(this.markerLayer);
    const hint = document.createElement('p');
    hint.className = 'photo-hint';
    hint.textContent = STR_HINT;
    this.hintEl = hint;
    this.viewfinder.appendChild(hint);
    const shutter = document.createElement('button');
    shutter.type = 'button';
    shutter.className = 'photo-shutter';
    shutter.setAttribute('aria-label', STR_SHUTTER);
    shutter.textContent = '●';
    shutter.addEventListener('click', () => this.requestCapture());
    this.viewfinder.appendChild(shutter);
    const exit = document.createElement('button');
    exit.type = 'button';
    exit.className = 'photo-exit';
    exit.textContent = `✕ ${STR_EXIT}`;
    exit.addEventListener('click', () => this.setActive(false));
    this.viewfinder.appendChild(exit);

    // Gallery drawer.
    this.galleryPanel = document.createElement('div');
    this.galleryPanel.className = 'photo-gallery';
    const galleryHead = document.createElement('header');
    galleryHead.className = 'photo-gallery-head';
    const title = document.createElement('h3');
    title.textContent = STR_TITLE;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'photo-btn';
    close.textContent = '✕';
    close.addEventListener('click', () => this.toggleGallery());
    galleryHead.append(title, close);
    this.galleryList = document.createElement('div');
    this.galleryList.className = 'photo-gallery-list';
    this.galleryEmpty = document.createElement('p');
    this.galleryEmpty.className = 'photo-empty';
    this.galleryEmpty.textContent = STR_EMPTY;
    this.galleryPanel.append(galleryHead, this.galleryList, this.galleryEmpty);

    this.root.append(hud, this.viewfinder, this.galleryPanel);
    parent.appendChild(this.root);

    window.addEventListener('keydown', this.onKeyDown);
    this.refreshGallery();
  }

  isActive(): boolean {
    return this.active;
  }

  /**
   * F4(a): narrative-gated toggle used by BOTH entry paths (KeyP + 📦 camera
   * button). Only the OFF→ON direction consults canToggle; leaving the
   * viewfinder must stay possible from every state.
   */
  private requestToggle(): void {
    const next = !this.active;
    if (next && this.canToggle !== undefined && !this.canToggle()) return;
    this.setActive(next);
  }

  setActive(active: boolean): void {
    if (this.disposed || active === this.active) return;
    this.active = active;
    this.capturePending = false;
    this.root.classList.toggle('is-shooting', active);
    if (!active) this.galleryPanel.classList.remove('is-open');
    this.onActiveChanged.emit(active);
  }

  /** Latch a capture; executed by the next afterRender() call. */
  requestCapture(): void {
    if (this.active) this.capturePending = true;
  }

  /**
   * Install chapter photo targets (t3 scene-marker mechanic). Elements are
   * created once here; updateTargets() only repositions them.
   * `alreadyCaptured` restores persisted state — unknown ids are ignored.
   */
  setTargets(targets: ReadonlyArray<PhotoTarget>, alreadyCaptured?: ReadonlyArray<string>): void {
    this.targets.clear();
    for (const t of targets) {
      if (t && typeof t.id === 'string' && t.position instanceof Vector3) {
        this.targets.set(t.id, { id: t.id, label: t.label, position: t.position.clone() });
      }
    }
    this.markerLayer.replaceChildren();
    this.markerEls.clear();
    this.markerPos.clear();
    for (const t of this.targets.values()) {
      const el = document.createElement('span');
      el.className = 'photo-marker';
      this.markerEls.set(t.id, el);
      this.markerPos.set(t.id, { x: -1, y: -1 });
      this.markerLayer.appendChild(el);
    }
    if (alreadyCaptured !== undefined) {
      this.captured.clear();
      for (const id of alreadyCaptured) {
        if (this.targets.has(id)) this.captured.add(id);
      }
    }
    this.syncMarkers();
    this.bestScore = null;
    this.bestId = '';
  }

  clearTargets(): void {
    if (this.targets.size === 0 && this.captured.size === 0) return;
    this.targets.clear();
    this.captured.clear();
    this.markerEls.clear();
    this.markerPos.clear();
    this.markerLayer.replaceChildren();
    this.bestScore = null;
    this.bestId = '';
    this.hintEl.textContent = STR_HINT;
    this.root.classList.remove('is-framed');
  }

  hasCaptured(id: string): boolean {
    return this.captured.has(id);
  }

  /** Persistable captured-target ids (save v2 `capturedTargets`). */
  capturedTargetIds(): string[] {
    return [...this.captured];
  }

  /**
   * Per-tick target projection + viewfinder markers. Call while photo mode is
   * open, BEFORE render, so a same-tick shutter sees fresh bestScore. Cheap
   * no-op with no targets or when inactive. Zero node churn; position style
   * writes quantized to whole percent to avoid per-frame string garbage.
   */
  updateTargets(camera: Camera): void {
    if (!this.active || this.targets.size === 0) return;
    let bestNdc = Number.POSITIVE_INFINITY;
    let nextBestId = '';
    let bestWorld = 0;
    for (const [id, t] of this.targets) {
      const el = this.markerEls.get(id);
      if (el === undefined) continue;
      this.proj.copy(t.position).project(camera);
      if (
        this.proj.z < -1 ||
        this.proj.z > 1 ||
        Math.abs(this.proj.x) > TARGET_NDC_CULL ||
        Math.abs(this.proj.y) > TARGET_NDC_CULL
      ) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = '';
      const ix = (((this.proj.x + 1) / 2) * 100) | 0;
      const iy = ((-this.proj.y + 1) / 2) * 100 | 0;
      const p = this.markerPos.get(id);
      if (p !== undefined) {
        if (p.x !== ix) {
          p.x = ix;
          el.style.left = `${ix}%`;
        }
        if (p.y !== iy) {
          p.y = iy;
          el.style.top = `${iy}%`;
        }
      }
      if (!this.captured.has(id)) {
        const ndc = Math.sqrt(this.proj.x * this.proj.x + this.proj.y * this.proj.y);
        if (ndc < bestNdc) {
          bestNdc = ndc;
          nextBestId = id;
          bestWorld = camera.position.distanceTo(t.position);
        }
      }
    }
    this.bestId = nextBestId;
    this.bestScore = nextBestId === '' ? null : captureScore(bestNdc, bestWorld);
    // Constant strings only — no interpolation in the hot path.
    this.hintEl.textContent = nextBestId === '' ? STR_HINT : STR_MARK_HINT;
    this.root.classList.toggle(
      'is-framed',
      this.bestScore !== null && this.bestScore >= TARGET_CAPTURE_THRESHOLD,
    );
  }

  private syncMarkers(): void {
    for (const [id, el] of this.markerEls) {
      const done = this.captured.has(id);
      el.classList.toggle('is-done', done);
      el.textContent = done ? STR_MARK_DONE : '◎';
    }
  }

  /**
   * Call immediately after postfx.render(dt) each tick. Same-task execution
   * makes canvas.toDataURL() see the freshly rendered frame even though
   * preserveDrawingBuffer=false. Zero-cost when no capture was requested.
   */
  afterRender(renderer: WebGLRenderer): void {
    if (!this.capturePending) return;
    this.capturePending = false;
    if (!this.active || this.disposed) return;
    if (isBlankBuffer(renderer)) {
      console.warn(
        '[photo] blank drawing buffer — capture aborted (check afterRender is called synchronously after postfx.render)',
      );
      this.onCaptureFailed.emit();
      return;
    }
    this.captureNow(renderer.domElement, this.bestScore);
  }

  photos(): readonly PhotoRecord[] {
    return this.records;
  }

  /** Persistable subset (id/ts/thumb only). Restored photos included. */
  persisted(): PersistedPhoto[] {
    const out: PersistedPhoto[] = [];
    for (const [id, thumb] of this.restoredThumbs) out.push({ id, ts: 0, thumbDataUrl: thumb });
    for (const r of this.records) out.push({ id: r.id, ts: r.ts, thumbDataUrl: r.thumbDataUrl });
    return out;
  }

  deletePhoto(id: string): void {
    const idx = this.records.findIndex((r) => r.id === id);
    if (idx >= 0) this.records.splice(idx, 1);
    this.restoredThumbs.delete(id);
    this.refreshGallery();
    this.emitPersist();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    this.records.length = 0;
    this.restoredThumbs.clear();
    this.targets.clear();
    this.captured.clear();
    this.markerEls.clear();
    this.markerPos.clear();
    this.root.remove();
    this.style.remove();
  }

  private captureNow(canvas: HTMLCanvasElement, score: number | null): void {
    let full: string;
    try {
      full = canvas.toDataURL('image/jpeg', FULL_JPEG_QUALITY);
    } catch {
      return; // tainted canvas or transient loss — skip silently
    }
    const id = `ph-${Date.now().toString(36)}-${(++this.seq).toString(36)}`;
    // Target resolution is synchronous with the shutter's frame: bestScore was
    // produced by the updateTargets() pass of the same rendered frame.
    let targetId: string | undefined;
    let targetLabel: string | undefined;
    if (
      score !== null &&
      score >= TARGET_CAPTURE_THRESHOLD &&
      this.bestId !== '' &&
      !this.captured.has(this.bestId)
    ) {
      targetId = this.bestId;
      targetLabel = this.targets.get(targetId)?.label;
      this.captured.add(targetId);
      this.syncMarkers();
      this.onTargetCaptured.emit({ targetId, score, photoRecordId: id });
      this.onTargetsChanged.emit();
    }
    const img = new Image();
    img.onload = () => {
      const maxEdge = Math.max(img.width, img.height) || 1;
      const scale = Math.min(1, THUMB_MAX_EDGE / maxEdge);
      const tw = Math.max(1, Math.round(img.width * scale));
      const th = Math.max(1, Math.round(img.height * scale));
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d');
      if (ctx === null) return;
      ctx.drawImage(img, 0, 0, tw, th);
      const thumb = c.toDataURL('image/jpeg', THUMB_JPEG_QUALITY);
      this.records.push({
        id,
        ts: Date.now(),
        fullDataUrl: full,
        thumbDataUrl: thumb,
        targetId,
        score: score ?? undefined,
        targetLabel,
      });
      while (this.records.length > this.maxPhotos) this.records.shift();
      this.refreshGallery();
      this.emitPersist();
    };
    img.onerror = () => {
      /* thumb failed — keep session going */
    };
    img.src = full;
    this.onShutterPressed.emit();
  }

  private refreshGallery(): void {
    this.galleryList.replaceChildren();
    const total = this.records.length + this.restoredThumbs.size;
    this.galleryBadge.textContent = String(total);
    this.galleryEmpty.style.display = total === 0 ? '' : 'none';
    for (const [rid, thumb] of this.restoredThumbs) {
      this.galleryList.appendChild(this.buildGalleryItem(rid, thumb, null, undefined));
    }
    for (const rec of this.records) {
      const cap =
        rec.targetLabel !== undefined
          ? `${rec.targetLabel} ${Math.round((rec.score ?? 0) * 100)}%`
          : undefined;
      this.galleryList.appendChild(this.buildGalleryItem(rec.id, rec.thumbDataUrl, rec.fullDataUrl, cap));
    }
  }

  private buildGalleryItem(
    id: string,
    thumb: string,
    full: string | null,
    caption: string | undefined,
  ): HTMLDivElement {
    const item = document.createElement('div');
    item.className = 'photo-item';
    const imgEl = document.createElement('img');
    imgEl.src = thumb;
    imgEl.alt = caption ?? '';
    imgEl.loading = 'lazy';
    item.appendChild(imgEl);
    if (caption !== undefined) {
      const cap = document.createElement('div');
      cap.className = 'photo-item-cap';
      cap.textContent = caption;
      item.appendChild(cap);
    }
    const row = document.createElement('div');
    row.className = 'photo-item-row';
    if (full !== null) {
      const dl = document.createElement('a');
      dl.className = 'photo-btn';
      dl.href = full;
      dl.download = `${id}.jpg`;
      dl.textContent = STR_DOWNLOAD;
      row.appendChild(dl);
    }
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'photo-btn';
    del.textContent = STR_DELETE;
    del.addEventListener('click', () => this.deletePhoto(id));
    row.appendChild(del);
    item.appendChild(row);
    return item;
  }

  private toggleGallery(): void {
    this.galleryPanel.classList.toggle('is-open');
  }

  private emitPersist(): void {
    // B2 round-trip fix: the persisted set changes exactly here (capture
    // thumb encode / gallery delete). Previously NEITHER channel reached the
    // save layer on a plain shot — onChanged had no emit site (main.ts's
    // handler was dead) and onPersist was never wired by the orchestrator —
    // so thumbs stayed session-only until an unrelated persist() happened.
    this.onChanged.emit();
    this.onPersist?.(this.persisted());
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target;
    if (target instanceof Element && target.closest(`[${UI_GUARD_ATTR}]`) !== null) return;
    if (e.code === 'KeyP' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      this.requestToggle();
      return;
    }
    if (this.active && e.code === 'Space') {
      e.preventDefault();
      this.requestCapture();
    }
  };
}

/**
 * Black-frame guard: samples 9 scattered pixels from the default drawing
 * buffer. Returns true when every sampled pixel is exactly zero — impossible
 * under the grain grade, so it indicates a stale/cleared buffer (wrong tick
 * ordering or lost context). Never throws: probe failure counts as "not
 * blank" and lets the normal capture path proceed.
 */
function isBlankBuffer(renderer: WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    if (w === 0 || h === 0) return true;
    for (let i = 0; i < PROBE_POSITIONS.length; i++) {
      const [fx, fy] = PROBE_POSITIONS[i];
      PX_PIXEL.fill(0);
      gl.readPixels(
        Math.min(w - 1, Math.round(fx * w)),
        Math.min(h - 1, Math.round(fy * h)),
        1,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        PX_PIXEL,
      );
      if (PX_PIXEL[0] !== 0 || PX_PIXEL[1] !== 0 || PX_PIXEL[2] !== 0 || PX_PIXEL[3] !== 0) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Composition score for a target given its screen-frame distance (NDC radius
 * from center) and world distance from the camera. Both factors are clamped
 * ramps; their product rewards "close to frame center AND reasonably near".
 * Pure function — no allocation, synchronous use in updateTargets().
 */
function captureScore(ndcDist: number, worldDist: number): number {
  const centerFactor = clamp01((TARGET_CENTER_DIST_MAX - ndcDist) / TARGET_CENTER_DIST_MAX);
  const range =
    worldDist <= TARGET_WORLD_MIN
      ? 1
      : 1 - (worldDist - TARGET_WORLD_MIN) / (TARGET_WORLD_RANGE - TARGET_WORLD_MIN);
  const distFactor = clamp01(range);
  return centerFactor * distFactor;
}

const PHOTO_CSS = [
  `.photo-ui{position:fixed;inset:0;pointer-events:none;z-index:70;font-family:'Noto Serif TC',serif;color:#eef;}`,
  `.photo-hud{position:absolute;top:14px;right:64px;display:flex;gap:8px;pointer-events:auto;}`,
  `.photo-btn{pointer-events:auto;display:inline-flex;align-items:center;gap:4px;padding:6px 10px;border-radius:999px;`,
  `border:1px solid rgba(255,255,255,.35);background:rgba(10,12,24,.55);color:#eef;font:inherit;font-size:13px;cursor:pointer;}`,
  `.photo-btn:hover{background:rgba(255,255,255,.14);}`,
  `.photo-badge{margin-left:2px;padding:0 6px;border-radius:999px;background:rgba(255,255,255,.22);font-size:11px;line-height:16px;}`,
  `.photo-viewfinder{position:absolute;inset:0;display:none;pointer-events:auto;opacity:0;transition:opacity .25s ease;`,
  `background:radial-gradient(ellipse at center,transparent 58%,rgba(4,6,14,.5) 100%);}`,
  `.photo-ui.is-shooting .photo-viewfinder{display:block;opacity:1;}`,
  `.photo-grid{position:absolute;inset:8%;border-radius:6px;`,
  `background-image:linear-gradient(rgba(255,255,255,.16) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.16) 1px,transparent 1px);`,
  `background-size:33.34% 33.34%,33.34% 33.34%;background-position:center;outline:1px solid rgba(255,255,255,.35);}`,
  `.photo-corner{position:absolute;width:26px;height:26px;border:2px solid rgba(255,255,255,.85);}`,
  `.photo-corner-0{left:calc(8% - 4px);top:calc(8% - 4px);border-right:none;border-bottom:none;}`,
  `.photo-corner-1{right:calc(8% - 4px);top:calc(8% - 4px);border-left:none;border-bottom:none;}`,
  `.photo-corner-2{left:calc(8% - 4px);bottom:calc(8% - 4px);border-right:none;border-top:none;}`,
  `.photo-corner-3{right:calc(8% - 4px);bottom:calc(8% - 4px);border-left:none;border-top:none;}`,
  `.photo-hint{position:absolute;left:50%;bottom:15%;transform:translateX(-50%);font-size:13px;letter-spacing:.14em;`,
  `color:rgba(238,238,255,.75);text-shadow:0 1px 4px rgba(0,0,0,.6);white-space:nowrap;}`,
  `.photo-markers{position:absolute;inset:8%;pointer-events:none;overflow:hidden;}`,
  `.photo-marker{position:absolute;transform:translate(-50%,-50%);color:rgba(255,255,255,.92);font-size:18px;line-height:1;`,
  `text-shadow:0 1px 6px rgba(0,0,0,.7);pointer-events:none;display:block;}`,
  `.photo-marker.is-done{color:rgba(170,225,190,.9);font-size:12px;letter-spacing:.1em;}`,
  `.photo-ui.is-framed .photo-grid{outline-color:rgba(185,235,205,.9);background-image:linear-gradient(rgba(185,235,205,.2) 1px,transparent 1px),linear-gradient(90deg,rgba(185,235,205,.2) 1px,transparent 1px);}`,
  `.photo-ui.is-framed .photo-corner{border-color:rgba(185,235,205,.95);}`,
  `.photo-shutter{position:absolute;left:50%;bottom:5.5%;transform:translateX(-50%);width:62px;height:62px;border-radius:50%;`,
  `border:3px solid rgba(255,255,255,.9);background:rgba(238,238,255,.16);color:#fff;font-size:20px;line-height:1;cursor:pointer;pointer-events:auto;}`,
  `.photo-shutter:hover{background:rgba(238,238,255,.32);}`,
  `.photo-exit{position:absolute;top:16px;right:16px;pointer-events:auto;}`,
  `.photo-gallery{position:absolute;top:56px;right:14px;width:min(340px,86vw);max-height:min(70vh,560px);display:none;`,
  `flex-direction:column;gap:10px;padding:14px;border-radius:12px;border:1px solid rgba(255,255,255,.22);`,
  `background:rgba(8,10,20,.88);pointer-events:auto;overflow:hidden;}`,
  `.photo-gallery.is-open{display:flex;}`,
  `.photo-gallery-head{display:flex;align-items:center;justify-content:space-between;}`,
  `.photo-gallery-head h3{margin:0;font-size:15px;font-weight:500;letter-spacing:.2em;}`,
  `.photo-gallery-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;overflow-y:auto;}`,
  `.photo-item{display:flex;flex-direction:column;gap:4px;}`,
  `.photo-item img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:6px;border:1px solid rgba(255,255,255,.18);}`,
  `.photo-item-cap{font-size:10px;color:rgba(238,238,255,.78);text-align:center;letter-spacing:.05em;`,
  `white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}`,
  `.photo-item-row{display:flex;gap:4px;}`,
  `.photo-item-row .photo-btn{padding:2px 6px;font-size:11px;border-radius:6px;}`,
  `.photo-empty{margin:0;font-size:12px;color:rgba(238,238,255,.6);text-align:center;}`,
  `@media (prefers-reduced-motion: reduce){.photo-viewfinder{transition:none;}}`,
].join('');
