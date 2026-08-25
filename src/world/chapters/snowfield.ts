/**
 * src/world/chapters/snowfield.ts — ch5 finale: icy Baltic shore (エイミー ×
 * 海底、月明かり mood).
 *
 * Pale snow shelf ends at a tide line; beyond it the frozen-dark sea carries a
 * cyan moonlight column straight ahead (-Z). The wooden chest rests just
 * above the tide line, glowing faintly like a tiny lighthouse. Gentle snow,
 * fading stars, pre-dawn rose on the horizon.
 */
import {
  DioramaBase,
  type PointAnchor,
  type FinaleCueTable,
} from './types';
import * as THREE from 'three';
import { makeGround, makeEnvelopeConstellation } from './props';
import {
  DawnGrade,
  SkyGradient,
  Starfield,
  Snowfall,
  WaterPlane,
  PineInstances,
  WoodenChest,
  MistBank,
  SkyWhale,
  getPalette,
  getRadialGlowTexture,
  skyParams,
  waterParams,
} from '../fx';

export const SNOWFIELD_POINT_ANCHORS: readonly PointAnchor[] = [
  { id: 'ch5-first-1', pos: [0, 0.9, 8] },
  { id: 'ch5-sign-1', pos: [2.5, 0.9, -2] },
  { id: 'ch5-chest-1', pos: [1.1, 1.0, -31.2] },
  { id: 'ch5-dawn-1', pos: [-2, 0.9, -22] },
];

export class SnowfieldDiorama extends DioramaBase {
  private readonly snowPrim: Snowfall;
  private readonly skyPrim: SkyGradient;
  private readonly starPrim: Starfield;
  private readonly waterPrim: WaterPlane;
  private readonly envelopeReveal: (t: number) => void;
  private readonly envelopeLines: (t: number) => void;

  /** The finale chest — integration drives setOpened(true) on ch5-chest-1. */
  readonly chest: WoodenChest;

  // Finale dawn transition (story.md §4 motif `dawn`): delegated to the
  // shared fx/DawnGrade helper, snapshotted from the live sky/star/water
  // uniforms once construction finishes. His finale keeps the original soft
  // pre-dawn rose targets (bible §9: "existing snowfield cues" stay).
  private readonly dawnGrade: DawnGrade;

  /**
   * Cue handlers for gameplay/finale.ts `FinaleDirector` (his finale, §9).
   * Integration registers these right after the env builds:
   *   for (const [id, apply] of Object.entries(env.finaleCues))
   *     if (apply) director.register(id as FinaleCueId, apply);
   * Handlers are wiring-time closures over THIS env's surfaces; k is the
   * director's eased progress [0,1]. Note 'snowfall-fade' inverts k (full
   * snow at cue start → stopped at k=1), matching v1 SNOW_FADE semantics.
   */
  readonly finaleCues: FinaleCueTable = {
    'snowfall-fade': (k) => this.setSnowFade(1 - k),
    'envelope-reveal': (k) => this.setEnvelopeReveal(k),
    'envelope-lines': (k) => this.setEnvelopeLines(k),
    'dawn-blend': (k) => this.setDawnBlend(k),
  };

  constructor() {
    super('snowfield');
    const pal = getPalette('snowfield');
    const wp = waterParams(pal);
    if (!wp) throw new Error('snowfield palette must define water');

    // Sky radius must stay < camera.far (integration: far >= 500).
    this.skyPrim = this.use(new SkyGradient({ ...skyParams(pal), radius: 420 }));
    const starBaseBrightness = 0.7;
    this.starPrim = this.use(
      new Starfield({
        count: 650,
        radius: 400,
        brightness: starBaseBrightness,
        twinkleAmount: 0.3,
        seed: 62,
      }),
    );

    const snow = this.use(
      new Snowfall({
        count: 900,
        fallMin: 0.3,
        fallMax: 0.85,
        windX: 0.35,
        windZ: 0.1,
        opacity: 0.8,
        sizeMin: 0.9,
        sizeMax: 2.0,
        seed: 63,
      }),
    );
    snow.center.set(0, 7, -6);
    this.snowPrim = snow;

    // Icy sea with the moon column aimed down the -Z axis (glowDirection).
    const water = this.use(
      new WaterPlane({
        ...wp,
        size: 700,
        segments: 64,
        moonStrength: 1.8,
        rippleScale: 0.16,
        flowSpeed: 0.45,
        bump: 0.2,
        waveHeight: 0.04,
      }),
    );
    water.object.position.y = -0.05;
    this.waterPrim = water;

    // Snapshot the night ramp NOW that sky/stars/water exist. Dawn-side
    // targets are the original finale art call (soft pre-dawn rose).
    this.dawnGrade = new DawnGrade({
      targets: { sky: this.skyPrim, stars: this.starPrim, water: this.waterPrim },
      dawn: { top: '#3a4a6e', horizon: '#e8b8a0', glow: '#ffd9b0' },
      glowStrengthRise: 0.2,
      starFloor: 0.22,
    });

    // Snow shelf centred inland; its rim is the tide line (~z = -38).
    const shore = makeGround(56, '#b9c3d4', { amp: 0.25, segments: 48 });
    shore.position.set(0, 0, 18);
    this.addProp(shore);

    // Sparse windswept pines flanking the final walk.
    for (const seed of [64, 65]) {
      this.use(
        new PineInstances({
          count: 45,
          area: seed === 64
            ? { minX: -70, maxX: -14, minZ: -60, maxZ: 10 }
            : { minX: 14, maxX: 70, minZ: -60, maxZ: 10 },
          clearRadius: 0,
          heightMin: 5,
          heightMax: 10,
          color: '#0e1723',
          sway: 0.05,
          seed,
        }),
      );
    }

    // The chest above the tide line — front (+Z) greets the walker.
    this.chest = new WoodenChest({ interactId: 'finale-chest' });
    const chest = this.chest;
    chest.object.position.set(0, 0.02, -32);
    this.add(chest.object);
    this.track(chest);
    this.onUpdate((dt) => chest.update(dt));

    // Finale payoff: the envelope constellation 「星光連成線」 over the
    // southern sea (story.md §4: 木箱闔上 → 星點連成信封 → 天色轉黎明).
    // On the -Z axis (south, toward Elma) aligned with the moon column;
    // starts HIDDEN — integration reveals it after the lid closes and can
    // tween group.position.y upward for the rising feel.
    const env = makeEnvelopeConstellation(62);
    env.group.position.set(0, 88, -300);
    env.group.rotation.z = -0.06;
    this.envelopeReveal = env.setReveal;
    this.envelopeLines = env.setLines;
    env.setReveal(0);
    this.addProp(env.group);

    // v3 polish — tide-line tableau (charter §5): a breathing surf line along
    // the shore rim, sea smoke drifting off the dark water, snow drifted
    // against the chest's flanks, and a faint warm under-glow that keeps the
    // chest reading as "a tiny lighthouse" (design brief).
    const foamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#dfe9f4'),
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: true,
    });
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(130, 1.7), foamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, 0.015, -37.6);
    this.addProp(foam);
    let foamClock = 0;
    this.onUpdate((dt) => {
      foamClock += dt;
      // 3s breathing surf + a slow sideways creep.
      foamMat.opacity = 0.35 + 0.1 * Math.sin((foamClock / 3) * Math.PI * 2);
      foam.position.x = Math.sin(foamClock * 0.11) * 2.4;
    });

    const smoke = this.use(
      new MistBank({
        count: 46,
        area: [150, 90],
        yRange: [0.05, 0.9],
        size: 20,
        drift: [-0.18, -0.22],
        tint: '#aebfd4',
        opacity: 0.11,
        seed: 81,
      }),
    );
    smoke.object.position.set(0, 0, -55);

    const driftMat = new THREE.MeshBasicMaterial({ color: '#aab4c6' });
    for (const dx of [-1.15, 1.15]) {
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), driftMat);
      mound.scale.set(1.25, 0.45, 1);
      mound.position.set(dx, 0.06, -31.7);
      this.addProp(mound);
    }
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({
        map: getRadialGlowTexture(),
        color: new THREE.Color('#ffd9b0'),
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, 0.03, -31.9);
    this.addProp(glow);

    // 〈ノーチラス〉finale echo: one last whale, far out over the Baltic
    // horizon at moon-column height — the companion that saw her off.
    this.use(
      new SkyWhale({
        color: '#2a3a55',
        pathRadiusX: 240,
        pathRadiusZ: 170,
        altitude: 58,
        scale: 2.4, // was 1.8 — read as stray blob; bigger = reads as creature
        periodSeconds: 320,
        phase: 5.1,
      }),
    );
  }

  /**
   * 雪停 beat hook — fade the snowfall out during the finale sequence.
   * t: 1 = full snow (default), 0 = stopped. Cheap uniform write.
   */
  setSnowFade(t: number): void {
    const k = Math.min(1, Math.max(0, t));
    this.snowPrim.object.material.uniforms.uOpacity.value = 0.8 * k;
  }

  /**
   * Finale formation hook — reveal the envelope constellation.
   * t: 0 = hidden (state after construction), 1 = fully formed. Cheap
   * material-opacity write; pair with a gentle rise of
   * envelope group.position.y for the 「星點升起」 feel.
   * Canon cues (FINALE_TEXT letter block, chapters.ts): index 1 「星光連成線」
   * → optionally setEnvelopeLines(0→1) here; index 3 「雪停了。早安，艾爾瑪。」
   * → setSnowFade reaches 0 as this line lands.
   */
  setEnvelopeReveal(t: number): void {
    this.envelopeReveal(t);
  }

  /**
   * Optional line-cue hook — brighten ONLY the connective lines of the
   * envelope (nodes keep their reveal state). Cue per story-weaver: tween
   * 0→1 when FINALE_TEXT index 1 「星光連成線，一路指向南方」 displays;
   * lines default fully on within the reveal, so calling this is optional.
   */
  setEnvelopeLines(t: number): void {
    this.envelopeLines(t);
  }

  /**
   * Dawn transition hook (story.md §4: 天色由雪夜轉為黎明, motif `dawn`).
   * t: 0 = full night palette (default), 1 = pre-dawn rose. Delegates to
   * fx/DawnGrade — lerps sky top/horizon/glow uniforms, mirrors them into
   * the water reflection, and dims the stars. Allocation-free.
   *
   * Note for integration: scene.fog and bloom are owned outside this
   * diorama — ease fog color toward '#a99ba8' and consider a small bloom /
   * exposure ease alongside t for the full dawn read.
   */
  setDawnBlend(t: number): void {
    this.dawnGrade.apply(t);
  }
}
