import type { CharacterKey, MotifKey } from './types';

/**
 * Generative audio engine (Web Audio, fully procedural — no binary assets).
 *
 * Contract:
 * - start() is safe to call at boot; the AudioContext is created only AFTER
 *   the first user gesture resolves (qa-plan S1: no sound before interaction,
 *   no unhandled resume warnings).
 * - Moods crossfade on chapter changes; every voice is built from oscillators,
 *   a shared pink-noise bed and scheduled sparkle blips — nothing sampled.
 * - 'lake' is a pad-only variant of the sea family per captain's ruling:
 *   ~2x slower swell, near-silent noise floor, sparse HIGH-register sparkles
 *   (mirror-still water at night).
 *
 * v2 additions (t6):
 * - SFX bus with one-shot procedural cues (shutter, shard collect, letter
 *   open/close, UI tick). Every play*() is safe before audio init — it just
 *   does nothing until the gesture-latched context exists.
 * - updateFootsteps(dt, speed01, surface): a footstep driver for the walk
 *   controller era. Call each tick; steps fire on an internal timer whose
 *   rate tracks speed. Surface changes only filter colour.
 * - setRouteShade(cast): narrator-identity timbre shading (story-bible §B).
 *   Elma's route reads slightly darker/sparser than Amy's baseline; applied
 *   whenever a mood voice is (re)built, so plain setMood() calls keep working.
 */

/** Footstep surface colours — orchestrator maps env/walk context onto these. */
export type FootstepSurface =
  | 'grass'
  | 'gravel'
  | 'wood'
  | 'snow'
  | 'wet'; // rain-slick platform / harbour stone

interface SparkleConfig {
  minGapSec: number;
  maxGapSec: number;
  gain: number;
  freqLow: number;
  freqHigh: number;
  decaySec: number;
}

interface MoodConfig {
  chordHz: number[];
  padLevel: number;
  padWave: OscillatorType;
  filterBaseHz: number;
  filterLfoHz: number;
  filterLfoDepthHz: number;
  noiseLevel: number;
  noiseFilter: BiquadFilterType;
  noiseCutoffHz: number;
  /** Slow amplitude LFO on the noise bed — ocean/lake swells. */
  noiseSwellHz: number;
  noiseSwellDepth: number;
  sparkle: SparkleConfig | null;
}

const MOODS: Record<MotifKey, MoodConfig> = {
  rain: {
    chordHz: [146.83, 174.61, 220.0], // D3 F3 A3
    padLevel: 0.12,
    padWave: 'sine',
    filterBaseHz: 900,
    filterLfoHz: 0.06,
    filterLfoDepthHz: 260,
    noiseLevel: 0.5,
    noiseFilter: 'lowpass',
    noiseCutoffHz: 1400,
    noiseSwellHz: 0.11,
    noiseSwellDepth: 0.12,
    sparkle: null,
  },
  aurora: {
    chordHz: [110.0, 164.81, 246.94], // A2 E3 B3
    padLevel: 0.14,
    padWave: 'triangle',
    filterBaseHz: 1100,
    filterLfoHz: 0.045,
    filterLfoDepthHz: 420,
    noiseLevel: 0.05,
    noiseFilter: 'bandpass',
    noiseCutoffHz: 600,
    noiseSwellHz: 0.07,
    noiseSwellDepth: 0.02,
    sparkle: { minGapSec: 5, maxGapSec: 11, gain: 0.05, freqLow: 1400, freqHigh: 2400, decaySec: 2.4 },
  },
  fireflies: {
    chordHz: [130.81, 196.0, 293.66], // C3 G3 D4
    padLevel: 0.12,
    padWave: 'triangle',
    filterBaseHz: 1000,
    filterLfoHz: 0.09,
    filterLfoDepthHz: 300,
    noiseLevel: 0.03,
    noiseFilter: 'lowpass',
    noiseCutoffHz: 500,
    noiseSwellHz: 0.13,
    noiseSwellDepth: 0.01,
    sparkle: { minGapSec: 2.5, maxGapSec: 6, gain: 0.06, freqLow: 900, freqHigh: 1800, decaySec: 1.6 },
  },
  sea: {
    chordHz: [82.41, 123.47, 185.0], // E2 B2 F#3
    padLevel: 0.13,
    padWave: 'sine',
    filterBaseHz: 700,
    filterLfoHz: 0.05,
    filterLfoDepthHz: 240,
    noiseLevel: 0.18,
    noiseFilter: 'lowpass',
    noiseCutoffHz: 420,
    noiseSwellHz: 0.08,
    noiseSwellDepth: 0.09,
    sparkle: { minGapSec: 6, maxGapSec: 14, gain: 0.03, freqLow: 1200, freqHigh: 2000, decaySec: 2.8 },
  },
  lake: {
    // Pad-only variant of the sea mood (see module docblock).
    chordHz: [82.41, 123.47, 185.0], // E2 B2 F#3 — sea family
    padLevel: 0.11,
    padWave: 'sine',
    filterBaseHz: 640,
    filterLfoHz: 0.025, // ~2x slower than sea
    filterLfoDepthHz: 150,
    noiseLevel: 0.02, // lower noise floor
    noiseFilter: 'lowpass',
    noiseCutoffHz: 300,
    noiseSwellHz: 0.04,
    noiseSwellDepth: 0.008,
    sparkle: { minGapSec: 6, maxGapSec: 12, gain: 0.03, freqLow: 2000, freqHigh: 4000, decaySec: 3.2 }, // sparse high sparkles
  },
  snow: {
    chordHz: [87.31, 130.81, 174.61], // F2 C3 F3
    padLevel: 0.1,
    padWave: 'sine',
    filterBaseHz: 800,
    filterLfoHz: 0.03,
    filterLfoDepthHz: 180,
    noiseLevel: 0.06,
    noiseFilter: 'highpass',
    noiseCutoffHz: 2600,
    noiseSwellHz: 0.06,
    noiseSwellDepth: 0.02,
    sparkle: { minGapSec: 9, maxGapSec: 18, gain: 0.025, freqLow: 2600, freqHigh: 4200, decaySec: 2.6 },
  },
  dawn: {
    chordHz: [220.0, 277.18, 329.63], // A3 C#4 E4
    padLevel: 0.12,
    padWave: 'triangle',
    filterBaseHz: 1200,
    filterLfoHz: 0.07,
    filterLfoDepthHz: 500,
    noiseLevel: 0.02,
    noiseFilter: 'lowpass',
    noiseCutoffHz: 400,
    noiseSwellHz: 0.05,
    noiseSwellDepth: 0.008,
    sparkle: { minGapSec: 4, maxGapSec: 9, gain: 0.04, freqLow: 1000, freqHigh: 2200, decaySec: 2.0 },
  },
};

const CROSSFADE_SEC = 2.2;
const MASTER_LEVEL = 0.9;
const SFX_BUS_LEVEL = 0.5;

// Footstep tuning: stride interval shrinks as speed rises; per-surface filter
// colour for the noise burst + thump body pitch.
const STEP_INTERVAL_SLOW_SEC = 0.62; // speed01 = 0.05 (barely moving)
const STEP_INTERVAL_FAST_SEC = 0.34; // speed01 = 1
const STEP_MIN_SPEED = 0.04; // below this, no steps at all

interface StepColor {
  noiseHz: number;
  noiseQ: number;
  noiseLevel: number;
  thumpHz: number;
}

const STEP_COLORS: Record<FootstepSurface, StepColor> = {
  grass: { noiseHz: 900, noiseQ: 0.7, noiseLevel: 0.5, thumpHz: 95 },
  gravel: { noiseHz: 1500, noiseQ: 1.1, noiseLevel: 0.6, thumpHz: 120 },
  wood: { noiseHz: 700, noiseQ: 2.2, noiseLevel: 0.55, thumpHz: 140 },
  snow: { noiseHz: 2400, noiseQ: 0.8, noiseLevel: 0.45, thumpHz: 70 },
  wet: { noiseHz: 3200, noiseQ: 0.9, noiseLevel: 0.5, thumpHz: 110 },
};

/**
 * Route shade (story-bible §B narrator-identity): Elma's retracing year reads
 * a touch darker/sparser than Amy's baseline. Values are multiplicative or
 * additive tweaks applied inside buildVoice(); null = unshaded baseline.
 */
interface RouteShade {
  padDetuneCents: number;
  padLevelScale: number;
  filterScale: number;
  sparkleGapScale: number;
}

const ROUTE_SHADES: Record<CharacterKey, RouteShade> = {
  amy: { padDetuneCents: 0, padLevelScale: 1, filterScale: 1, sparkleGapScale: 1 },
  elma: { padDetuneCents: -6, padLevelScale: 0.92, filterScale: 0.94, sparkleGapScale: 1.25 },
};

// Bible §D5 motif pair: one shared 3-note melodic cell heard as amy's theme
// and, on the elma route, its mirrored variation — retrograde, one octave
// lower, slower and sparser — so the reversed journey is audible.
const MOTIF_CELL_AMY = {
  hz: [392.0, 440.0, 587.33], // G4 A4 D5
  stepSec: 0.42,
  gapSec: 3.4,
  level: 0.055,
} as const;
const MOTIF_CELL_ELMA = {
  hz: [293.66, 220.0, 196.0], // D4 A3 G3 — retrograde of amy's cell, −1 octave
  stepSec: 0.66,
  gapSec: 5.2,
  level: 0.05,
} as const;

interface MoodVoice {
  gain: GainNode;
  sources: (OscillatorNode | AudioBufferSourceNode)[];
  sparkleTimer: number;
  motifTimer: number;
}

/** Cheap Paul Kellet pink-ish noise — a few IIR taps over white. */
function makePinkNoiseBuffer(ctx: AudioContext, seconds = 3): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return buf;
}

export class AudioEngine {
  private readonly firstGesture: Promise<void>;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private voice: MoodVoice | null = null;
  private currentMood: MotifKey | null = null;
  private desiredMood: MotifKey | null = null;
  private muted = false;
  private started = false;

  // v2 (t6): narrator-identity shade + footstep driver state.
  private routeShadeCast: CharacterKey | null = null;
  /** Seconds until the next footstep fires (driven by updateFootsteps). */
  private stepTimer = 0;

  constructor(firstGesture: Promise<void>) {
    this.firstGesture = firstGesture;
  }

  /**
   * Register boot-time intent. Audio hardware initializes only after the
   * player's first gesture; `initialMood` plays once that happens.
   */
  start(initialMood: MotifKey, initialMuted: boolean): void {
    if (this.started) return;
    this.started = true;
    this.desiredMood = initialMood;
    this.muted = initialMuted;
    void this.firstGesture.then(() => this.initContext());
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(muted ? 0 : MASTER_LEVEL, t + 0.25);
  }

  /** Crossfade to another mood. No-op before audio init or when unchanged. */
  setMood(mood: MotifKey): void {
    this.desiredMood = mood;
    if (this.ctx === null || this.voice === null || this.currentMood === mood) return;
    this.crossfadeTo(this.ctx, mood);
  }

  /**
   * Route-shade the score (story-bible §B narrator identity): Elma's retracing
   * year reads a touch darker/sparser than Amy's baseline; null restores the
   * neutral timbre. Rebuilds the live voice so the change is heard at once,
   * and every later voice build (setMood etc.) keeps applying the shade.
   */
  setRouteShade(cast: CharacterKey | null): void {
    if (this.routeShadeCast === cast) return;
    this.routeShadeCast = cast;
    if (this.ctx === null || this.voice === null || this.currentMood === null) return;
    this.crossfadeTo(this.ctx, this.currentMood);
  }

  /** Swap the live mood voice for a fresh (shade-aware) one over CROSSFADE_SEC. */
  private crossfadeTo(ctx: AudioContext, mood: MotifKey): void {
    const musicBus = this.musicBus;
    if (musicBus === null) return;
    if (this.voice !== null) {
      const old = this.voice;
      const t = ctx.currentTime;
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setValueAtTime(Math.max(old.gain.gain.value, 0.0001), t);
      old.gain.gain.exponentialRampToValueAtTime(0.0001, t + CROSSFADE_SEC);
      window.setTimeout(() => this.killVoice(old), (CROSSFADE_SEC + 0.4) * 1000);
    }
    const next = this.buildVoice(ctx, musicBus, mood);
    next.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    next.gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + CROSSFADE_SEC);
    this.voice = next;
    this.currentMood = mood;
  }

  // -------------------------------------------------------------------
  // One-shot SFX (t6). Fully procedural; each cue silently skips itself
  // until the gesture-latched context exists.

  /** Camera shutter: mechanical double-click (mirror slap-back ~70ms later). */
  playShutter(): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (ctx === null || bus === null || this.noiseBuffer === null) return;

    const click = (at: number, level: number): void => {
      // Snap: short high-passed noise burst.
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer!;
      nSrc.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.4 * level, at);
      nGain.gain.exponentialRampToValueAtTime(0.001, at + 0.045);
      nSrc.connect(hp);
      hp.connect(nGain);
      nGain.connect(bus);
      nSrc.start(at);
      nSrc.stop(at + 0.05);

      // Body: sine pitch-drop, the "clunk" of a leaf shutter.
      const body = ctx.createOscillator();
      body.type = 'sine';
      body.frequency.setValueAtTime(1200, at);
      body.frequency.exponentialRampToValueAtTime(180, at + 0.06);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.32 * level, at);
      bGain.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
      body.connect(bGain);
      bGain.connect(bus);
      body.start(at);
      body.stop(at + 0.08);

      // Teardown when the longest tail (body) ends.
      body.onended = () => {
        try {
          nSrc.disconnect();
          hp.disconnect();
          nGain.disconnect();
          body.disconnect();
          bGain.disconnect();
        } catch {
          /* already disconnected */
        }
      };
    };

    const t0 = ctx.currentTime;
    click(t0, 1);
    click(t0 + 0.07, 0.7);
  }

  /**
   * Shard pickup: small rising pentatonic chime (G5-A5-C6), warm and brief.
   * @param chapterIndex optional chapter position — detunes the whole chime
   * upward ~40 cents per chapter so a run's collection arc drifts audibly.
   */
  playShardCollect(chapterIndex = 0): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (ctx === null || bus === null) return;
    let cents = Math.round(chapterIndex) * 40;
    if (cents < 0) cents = 0;
    else if (cents > 200) cents = 200;
    const notes = [784, 880, 1046.5]; // G5 A5 C6
    const t0 = ctx.currentTime;
    for (let i = 0; i < notes.length; i++) {
      const at = t0 + i * 0.055;
      const dur = 0.38;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = notes[i]!;
      o.detune.value = cents;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.16 + i * 0.03, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g);
      g.connect(bus);
      o.start(at);
      o.stop(at + dur + 0.02);
      o.onended = () => {
        try {
          o.disconnect();
          g.disconnect();
        } catch {
          /* already disconnected */
        }
      };
    }
  }

  /** Letter card open: soft paper whoosh sweeping up. */
  playLetterOpen(): void {
    this.paperWhoosh(600, 1500, 0.24, 0.14);
  }

  /** Letter card close: paper settle sweeping down + soft thud. */
  playLetterClose(): void {
    this.paperWhoosh(1400, 700, 0.18, 0.1);
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (ctx === null || bus === null) return;
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(170, t0);
    o.frequency.exponentialRampToValueAtTime(75, t0 + 0.11);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13);
    o.connect(g);
    g.connect(bus);
    o.start(t0);
    o.stop(t0 + 0.14);
    o.onended = () => {
      try {
        o.disconnect();
        g.disconnect();
      } catch {
        /* already disconnected */
      }
    };
  }

  /** Neutral UI tick for toggles / select screen. */
  playUiTick(): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (ctx === null || bus === null || this.noiseBuffer === null) return;
    const t0 = ctx.currentTime;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    nSrc.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.03);
    nSrc.connect(hp);
    hp.connect(g);
    g.connect(bus);
    nSrc.start(t0);
    nSrc.stop(t0 + 0.04);
    nSrc.onended = () => {
      try {
        nSrc.disconnect();
        hp.disconnect();
        g.disconnect();
      } catch {
        /* already disconnected */
      }
    };
  }

  /**
   * Band-passed noise sweep with an envelope — the paper texture shared by
   * the letter open/close cues.
   */
  private paperWhoosh(fromHz: number, toHz: number, dur: number, level: number): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (ctx === null || bus === null || this.noiseBuffer === null) return;
    const t0 = ctx.currentTime;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    nSrc.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(fromHz, t0);
    bp.frequency.exponentialRampToValueAtTime(toHz, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    nSrc.connect(bp);
    bp.connect(g);
    g.connect(bus);
    nSrc.start(t0);
    nSrc.stop(t0 + dur + 0.03);
    nSrc.onended = () => {
      try {
        nSrc.disconnect();
        bp.disconnect();
        g.disconnect();
      } catch {
        /* already disconnected */
      }
    };
  }

  // -------------------------------------------------------------------
  // Footsteps (t6). The orchestrator calls updateFootsteps once per tick
  // with the walk controller's normalized speed; steps fire on an internal
  // timer whose interval tracks speed. Zero steady-state allocation.

  /**
   * @param speed01 normalized walk speed in [0,1] (WalkController.getSpeed())
   * @param surface surface colour for the step burst
   */
  updateFootsteps(dt: number, speed01: number, surface: FootstepSurface): void {
    const silent =
      this.ctx === null || this.sfxBus === null || speed01 < STEP_MIN_SPEED;
    if (silent) {
      // Park the timer mid-stride so the first step lands promptly on resume.
      this.stepTimer = Math.min(this.stepTimer, STEP_INTERVAL_SLOW_SEC * 0.5);
      return;
    }
    this.stepTimer -= dt;
    if (this.stepTimer > 0) return;

    let k = (speed01 - 0.05) / 0.95;
    if (k < 0) k = 0;
    else if (k > 1) k = 1;
    const interval =
      STEP_INTERVAL_SLOW_SEC +
      (STEP_INTERVAL_FAST_SEC - STEP_INTERVAL_SLOW_SEC) * k;
    this.stepTimer = interval;
    this.fireStep(surface, k);
  }

  private fireStep(surface: FootstepSurface, intensity: number): void {
    const ctx = this.ctx!;
    const bus = this.sfxBus!;
    const noise = this.noiseBuffer;
    if (noise === null) return;
    const c = STEP_COLORS[surface];
    // Volume tracks walk speed as well as cadence: slow steps are soft.
    const vol = 0.4 + 0.6 * Math.max(0, Math.min(1, intensity));
    const t0 = ctx.currentTime;

    // Scuff: band-passed noise burst, pitch/jitter randomized per step.
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = noise;
    nSrc.loop = true;
    nSrc.playbackRate.value = 0.9 + Math.random() * 0.2;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = c.noiseHz * (0.92 + Math.random() * 0.16);
    filt.Q.value = c.noiseQ;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(
      c.noiseLevel * vol * (0.85 + Math.random() * 0.3),
      t0,
    );
    nGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
    nSrc.connect(filt);
    filt.connect(nGain);
    nGain.connect(bus);
    nSrc.start(t0);
    nSrc.stop(t0 + 0.1);

    // Body: soft low thump.
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(c.thumpHz, t0);
    thump.frequency.exponentialRampToValueAtTime(c.thumpHz * 0.6, t0 + 0.08);
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.28 * vol, t0);
    tGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
    thump.connect(tGain);
    tGain.connect(bus);
    thump.start(t0);
    thump.stop(t0 + 0.1);

    nSrc.onended = () => {
      try {
        nSrc.disconnect();
        filt.disconnect();
        nGain.disconnect();
      } catch {
        /* already disconnected */
      }
    };
    thump.onended = () => {
      try {
        thump.disconnect();
        tGain.disconnect();
      } catch {
        /* already disconnected */
      }
    };
  }

  dispose(): void {
    if (this.voice !== null) this.killVoice(this.voice);
    this.voice = null;
    this.currentMood = null;
    const ctx = this.ctx;
    if (ctx !== null) {
      void ctx.close().catch(() => {
        /* closing an already-closed context is fine */
      });
    }
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.noiseBuffer = null;
    this.stepTimer = 0;
  }

  private initContext(): void {
    try {
      const ctx = new window.AudioContext();
      void ctx.resume();
      this.ctx = ctx;

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : MASTER_LEVEL;
      this.master.connect(ctx.destination);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 1;
      this.musicBus.connect(this.master);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = SFX_BUS_LEVEL;
      this.sfxBus.connect(this.master);

      this.noiseBuffer = makePinkNoiseBuffer(ctx);

      const mood = this.desiredMood ?? 'rain';
      const musicBus = this.musicBus;
      this.voice = this.buildVoice(ctx, musicBus, mood);
      this.currentMood = mood;
      this.voice.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.voice.gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 3);
    } catch (err) {
      console.warn('[letters-to-elma] audio unavailable:', err);
      this.ctx = null;
      this.master = null;
      this.musicBus = null;
      this.sfxBus = null;
    }
  }

  private buildVoice(ctx: AudioContext, musicBus: GainNode, mood: MotifKey): MoodVoice {
    const cfg = MOODS[mood];
    const shade = ROUTE_SHADES[this.routeShadeCast ?? 'amy'];

    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(musicBus);

    const sources: (OscillatorNode | AudioBufferSourceNode)[] = [];

    // Pad: detuned oscillators through one LFO-swept lowpass.
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = cfg.filterBaseHz * shade.filterScale;
    padFilter.Q.value = 0.6;
    const padMix = ctx.createGain();
    padMix.gain.value = cfg.padLevel * shade.padLevelScale;
    padFilter.connect(padMix);
    padMix.connect(bus);

    const filterLfo = ctx.createOscillator();
    filterLfo.frequency.value = cfg.filterLfoHz;
    const filterLfoAmt = ctx.createGain();
    filterLfoAmt.gain.value = cfg.filterLfoDepthHz;
    filterLfo.connect(filterLfoAmt);
    filterLfoAmt.connect(padFilter.frequency);
    filterLfo.start();
    sources.push(filterLfo);

    for (let i = 0; i < cfg.chordHz.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = cfg.padWave;
      osc.frequency.value = cfg.chordHz[i];
      osc.detune.value = (Math.random() - 0.5) * 12 + shade.padDetuneCents;
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = 1 / cfg.chordHz.length;
      osc.connect(voiceGain);
      voiceGain.connect(padFilter);
      osc.start();
      sources.push(osc);
    }

    // Noise bed with optional slow swell.
    if (cfg.noiseLevel > 0 && this.noiseBuffer !== null) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      nSrc.loop = true;
      const nFilt = ctx.createBiquadFilter();
      nFilt.type = cfg.noiseFilter;
      nFilt.frequency.value = cfg.noiseCutoffHz;
      const nGain = ctx.createGain();
      nGain.gain.value = cfg.noiseLevel;
      const swell = ctx.createOscillator();
      swell.frequency.value = cfg.noiseSwellHz;
      const swellAmt = ctx.createGain();
      swellAmt.gain.value = cfg.noiseSwellDepth;
      swell.connect(swellAmt);
      swellAmt.connect(nGain.gain);
      nSrc.connect(nFilt);
      nFilt.connect(nGain);
      nGain.connect(bus);
      nSrc.start();
      swell.start();
      sources.push(nSrc, swell);
    }

    // Sparkle events — randomized short high-register blips.
    let sparkleTimer = 0;
    if (cfg.sparkle !== null) {
      const sp = cfg.sparkle;
      const blip = (): void => {
        const t0 = ctx.currentTime;
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = sp.freqLow + Math.random() * (sp.freqHigh - sp.freqLow);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(sp.gain, t0 + 0.09);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + sp.decaySec);
        o.connect(g);
        g.connect(bus);
        o.start(t0);
        o.stop(t0 + sp.decaySec + 0.15);
        o.onended = () => {
          try {
            o.disconnect();
            g.disconnect();
          } catch {
            /* already disconnected */
          }
        };
      };
      const loopSparkles = (): void => {
        const gapMs =
          (sp.minGapSec + Math.random() * (sp.maxGapSec - sp.minGapSec)) *
          shade.sparkleGapScale *
          1000;
        sparkleTimer = window.setTimeout(() => {
          blip();
          loopSparkles();
        }, gapMs);
      };
      loopSparkles();
    }

    // Route motif (bible §D5): the shared melodic cell, shaded per cast.
    // Triangle wave, soft attack, quiet — a whisper under the pad bed.
    let motifTimer = 0;
    const cell = this.routeShadeCast === 'elma' ? MOTIF_CELL_ELMA : MOTIF_CELL_AMY;
    const motifPhrase = (): void => {
      for (let i = 0; i < cell.hz.length; i++) {
        const t0 = ctx.currentTime + i * cell.stepSec;
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = cell.hz[i]!;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(cell.level, t0 + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
        o.connect(g);
        g.connect(bus);
        o.start(t0);
        o.stop(t0 + 1.7);
        o.onended = () => {
          try {
            o.disconnect();
            g.disconnect();
          } catch {
            /* already disconnected */
          }
        };
      }
    };
    const loopMotif = (): void => {
      motifTimer = window.setTimeout(() => {
        motifPhrase();
        loopMotif();
      }, cell.gapSec * 1000);
    };
    loopMotif();

    return { gain: bus, sources, sparkleTimer, motifTimer };
  }

  private killVoice(v: MoodVoice): void {
    if (v.sparkleTimer !== 0) window.clearTimeout(v.sparkleTimer);
    if (v.motifTimer !== 0) window.clearTimeout(v.motifTimer);
    for (let i = 0; i < v.sources.length; i++) {
      const s = v.sources[i];
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
      try {
        s.disconnect();
      } catch {
        /* already disconnected */
      }
    }
    try {
      v.gain.disconnect();
    } catch {
      /* already disconnected */
    }
  }
}
