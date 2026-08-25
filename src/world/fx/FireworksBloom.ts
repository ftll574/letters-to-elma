/**
 * FireworksBloom.ts — 〈夕凪、某、花惑い〉distant horizon fireworks.
 *
 * A single launch point far out on the horizon: a thin rising streak, a
 * hold beat, then a soft radial bloom that expands and dies into the dusk.
 * Bursts come in sparse clusters (one every ~7–13 s) so they read as a
 * festival happening somewhere else — never as a light show aimed at the
 * player. Two sprites, one shared canvas ring texture; ≤2 draw calls.
 *
 * Contract:
 *  - update() allocation-free; internal clock only.
 *  - setReducedMotion(true) disables the effect entirely (flashes).
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';
import { getRadialGlowTexture } from './shared';

export interface FireworksBloomParams {
  /** Horizon anchor (world space) the bursts bloom above. */
  position: [number, number, number];
  /** Base height of the bloom above the anchor. Default 26. */
  burstHeight?: number;
  /** Palette cycle for successive bursts. */
  colors?: THREE.ColorRepresentation[];
  /** Seconds between burst clusters (randomised ±40%). Default 9. */
  cadenceSeconds?: number;
  /** Max bloom sprite width at peak. Default 34. */
  size?: number;
  seed?: number;
}

/** One shared ring-puff texture: soft filled disc with feathered rim. */
let ringTex: THREE.CanvasTexture | null = null;
function getRingTexture(): THREE.CanvasTexture {
  if (ringTex !== null) return ringTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx === null) throw new Error('FireworksBloom: 2d context unavailable');
  // Feathered disc: bright core → transparent rim, drawn as stacked strokes.
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  // Petal notches around the rim give the classic chrysanthemum read.
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(64 + Math.cos(ang) * 60, 64 + Math.sin(ang) * 60, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ringTex = new THREE.CanvasTexture(c);
  return ringTex;
}

type Phase = 'idle' | 'launch' | 'bloom' | 'hold';

export class FireworksBloom implements FXPrimitive {
  readonly object: THREE.Group;

  private readonly streak: THREE.Sprite;
  private readonly bloom: THREE.Sprite;
  private readonly bloomMat: THREE.SpriteMaterial;
  private readonly colors: THREE.Color[] = [];
  private colorIdx = 0;

  private t = 0;
  private phase: Phase = 'idle';
  private phaseT = 0;
  private nextIn = 2.5; // first show arrives quickly but not instantly
  private reduced = false;

  private readonly burstH: number;
  private readonly cadence: number;
  private readonly size: number;
  private readonly rng: () => number;

  constructor(params: FireworksBloomParams) {
    this.burstH = params.burstHeight ?? 26;
    this.cadence = params.cadenceSeconds ?? 9;
    this.size = params.size ?? 34;
    const seed = params.seed ?? 7;
    this.rng = (() => {
      let s = seed >>> 0;
      return () => {
        s = (Math.imul(s ^ (s >>> 15), 1 + s)) | 0;
        return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
      };
    })();
    for (const c of params.colors ?? ['#ffd9a0', '#ffb28a', '#f3e2b8']) {
      this.colors.push(new THREE.Color(c));
    }

    this.object = new THREE.Group();
    this.object.position.set(
      params.position[0],
      params.position[1],
      params.position[2],
    );

    const glow = getRadialGlowTexture();
    const streakMat = new THREE.SpriteMaterial({
      map: glow,
      color: '#ffe9c0',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.streak = new THREE.Sprite(streakMat);
    this.streak.scale.set(0.7, 5.5, 1);
    this.streak.position.y = 0;

    this.bloomMat = new THREE.SpriteMaterial({
      map: getRingTexture(),
      color: '#ffd9a0',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.bloom = new THREE.Sprite(this.bloomMat);
    this.bloom.position.y = this.burstH;

    this.object.add(this.streak, this.bloom);
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    if (reduced) {
      this.phase = 'idle';
      this.nextIn = Number.POSITIVE_INFINITY;
      this.streak.material.opacity = 0;
      this.bloomMat.opacity = 0;
    }
  }

  update(dt: number): void {
    if (this.reduced) return;
    this.t += dt;
    this.phaseT += dt;

    switch (this.phase) {
      case 'idle': {
        if (this.t >= this.nextIn) {
          this.colorIdx = (this.colorIdx + 1) % this.colors.length;
          this.bloomMat.color.copy(this.colors[this.colorIdx]);
          (
            this.streak.material as THREE.SpriteMaterial
          ).color.copy(this.colors[this.colorIdx]);
          this.phase = 'launch';
          this.phaseT = 0;
        }
        break;
      }
      case 'launch': {
        // Streak rises from the treeline to burst height over ~0.9 s.
        const k = Math.min(1, this.phaseT / 0.9);
        this.streak.position.y = k * this.burstH;
        this.streak.material.opacity = 0.85 * (1 - k * 0.35);
        if (k >= 1) {
          this.phase = 'bloom';
          this.phaseT = 0;
          this.streak.material.opacity = 0;
          this.streak.position.y = 0;
        }
        break;
      }
      case 'bloom': {
        // Fast expansion with a slow, ember-like fade (two-beat envelope).
        const k = Math.min(1, this.phaseT / 1.7);
        const sizeK = 0.25 + 0.75 * (1 - Math.pow(1 - Math.min(1, k * 2.4), 2));
        this.bloom.scale.setScalar(this.size * sizeK);
        this.bloomMat.opacity = k < 0.25 ? k / 0.25 : Math.pow(1 - (k - 0.25) / 0.75, 1.6) * 0.92;
        if (k >= 1) {
          this.phase = 'idle';
          this.phaseT = 0;
          this.bloomMat.opacity = 0;
          this.nextIn =
            this.t +
            this.cadence * (0.6 + this.rng() * 0.8) *
              (this.rng() < 0.22 ? 0.35 : 1); // occasional quick double-tap
        }
        break;
      }
      default:
        break;
    }
  }

  dispose(): void {
    this.streak.material.dispose();
    this.bloomMat.dispose();
  }
}
