/**
 * src/world/chapters/rainfield.ts — ch0 prologue: rainy departure platform.
 *
 * Grey-blue night, a wet platform beside rails, one sodium-warm lamp, an
 * open guitar case catching the rain. Rain volume is camera-follow capable
 * (integration may set followTarget); default centre hovers over the scene.
 */
import {
  makeGround,
  makePlatform,
  makeBench,
  makeOpenCase,
  makeRails,
  makeLampPost,
  makeUmbrellaFigure,
  makeEnvelopeConstellation,
} from './props';
import * as THREE from 'three';
import {
  DawnGrade,
  SkyGradient,
  Starfield,
  Rainfall,
  PineInstances,
  MistBank,
  getPalette,
  getDawnPalette,
  getRadialGlowTexture,
  skyParams,
} from '../fx';
import { DioramaBase, type PointAnchor, type FinaleCueTable } from './types';

/** Suggested anchors; ids match CHAPTERS prologue point order. */
export const RAINFIELD_POINT_ANCHORS: readonly PointAnchor[] = [
  { id: 'ch0-bench-1', pos: [-6.0, 1.05, -2.2] },
  { id: 'ch0-case-1', pos: [-5.15, 1.0, -1.55] },
  { id: 'ch0-ticket-1', pos: [-3.9, 1.0, 0.6] },
  { id: 'ch0-note-1', pos: [-3.6, 1.25, 1.8] },
];

export class RainfieldDiorama extends DioramaBase {
  private readonly dawnGrade: DawnGrade;
  private readonly envReveal: (t: number) => void;
  private readonly envLines: (t: number) => void;

  constructor() {
    super('rainfield');
    const pal = getPalette('rainfield');
    const dawnPal = getDawnPalette();

    // Sky radius must stay < camera.far (integration: far >= 460).
    const sky = this.use(new SkyGradient({ ...skyParams(pal), radius: 380 }));
    const stars = this.use(
      new Starfield({
        count: 520,
        radius: 360,
        brightness: 0.55,
        twinkleAmount: 0.3,
        seed: 21,
      }),
    );

    // Her finale stage (bible-v2 §9 Finale staging): the platform-at-dawn
    // abstraction wears the 夜紛い burning-horizon grade from DAWN_PALETTE.
    // t=0 keeps the rainy departure-night palette; integration tweens
    // setDawnBlend through her closing sequence. Scene fog/bloom live
    // outside the diorama — ease fog toward dawnPal.fog.color ('#6f6386')
    // alongside for the full read.
    this.dawnGrade = new DawnGrade({
      targets: { sky, stars },
      dawn: {
        top: dawnPal.sky.top,
        horizon: dawnPal.sky.horizon,
        glow: dawnPal.sky.glowColor,
      },
      glowStrengthRise: 0.25,
      starFloor: 0.1,
    });

    const rain = this.use(
      new Rainfall({
        count: 1100,
        boxX: 80,
        boxY: 24,
        boxZ: 80,
        windX: 1.1,
        windZ: 0.3,
        opacity: 0.18,
        color: '#9fb2cc',
        seed: 22,
      }),
    );
    rain.center.set(0, 9, -4);

    const ground = makeGround(120, '#141b23', { amp: 0.15 });
    this.addProp(ground);

    const rotY = 0.42;
    const platform = makePlatform(6.0, 2.4, 0.55, '#1a222c', '#55636f');
    platform.position.set(-6.2, 0, -2.5);
    platform.rotation.y = rotY;
    this.addProp(platform);

    const rails = makeRails(40, '#232830');
    rails.position.set(-10.4, 0, -5.6);
    rails.rotation.y = rotY;
    this.addProp(rails);

    const bench = makeBench('#46311f');
    bench.position.set(-6.0, 0.55, -2.2);
    bench.rotation.y = rotY - Math.PI / 2;
    this.addProp(bench);

    const guitarCase = makeOpenCase();
    guitarCase.position.set(-5.15, 0.56, -1.55);
    guitarCase.rotation.y = rotY + 0.5;
    this.addProp(guitarCase);

    for (const [x, z] of [
      [-3.6, 1.8],
      [-8.8, -7.6],
    ] as const) {
      const lamp = makeLampPost('#ffca7a');
      lamp.position.set(x, 0, z);
      this.addProp(lamp);
      // v3 polish — wet-ground glow pool under each lamp (shared radial
      // texture laid flat, additive). Vision QA flagged over-burn: opacity
      // down, tighter footprint so the sheen stays a sheen.
      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(4.6, 7.5),
        new THREE.MeshBasicMaterial({
          map: getRadialGlowTexture(),
          color: new THREE.Color('#c89a5e'),
          transparent: true,
          opacity: 0.12,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x + 0.4, 0.02, z + 1.6);
      this.addProp(pool);
    }

    // 〈雨とカプチーノ〉: waiting-passenger silhouettes under the far lamp —
    // dark umbrellas tilted with the wind, faces never shown, exactly how
    // the MV stages its rainy-street background crowds.
    const fig1 = makeUmbrellaFigure('#10161f', '#1a2432');
    fig1.position.set(-3.0, 0.56, 0.6);
    fig1.rotation.y = rotY + Math.PI + 0.25;
    this.addProp(fig1);
    const fig2 = makeUmbrellaFigure('#121924', '#20293a');
    fig2.position.set(-3.95, 0.56, 0.15);
    fig2.rotation.y = rotY + Math.PI - 0.4;
    this.addProp(fig2);

    // v3 polish — the departure station house: a dark gabled silhouette with
    // one warm waiting-room window burning through the rain (charter §5).
    // Inline construction mirrors harbor.ts's rock-spit precedent.
    const station = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(7, 3.4, 4.6),
      new THREE.MeshBasicMaterial({ color: '#131a24' }),
    );
    body.position.y = 1.7;
    station.add(body);
    const roofGeo = new THREE.CylinderGeometry(0.01, 3.35, 7.2, 3, 1);
    const roof = new THREE.Mesh(roofGeo, new THREE.MeshBasicMaterial({ color: '#0d1219' }));
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    roof.position.y = 4.15;
    roof.scale.set(1, 1, 0.62);
    station.add(roof);
    const winMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffb26b').multiplyScalar(2.2),
    });
    for (const wx of [-1.7, 1.7]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.5), winMat);
      win.position.set(wx, 1.9, 2.32);
      station.add(win);
    }
    const windowLight = new THREE.PointLight(0xffb26a, 5.5, 13, 1.6);
    windowLight.position.set(0, 2, 3);
    station.add(windowLight);
    station.position.set(-12.5, 0, -3.4);
    station.rotation.y = rotY;
    this.addProp(station);

    // v3 polish — cold mist creeping along the treeline edge.
    const mist = this.use(
      new MistBank({
        count: 36,
        area: [90, 60],
        yRange: [0.3, 2],
        size: 15,
        drift: [0.5, 0.14],
        tint: '#8fa3ba',
        opacity: 0.1,
        seed: 62,
      }),
    );
    mist.object.position.set(-16, 0, -18);

    // Dark treeline behind the tracks.
    this.use(
      new PineInstances({
        count: 150,
        area: { minX: -60, maxX: -20, minZ: -70, maxZ: 40 },
        clearRadius: 0,
        heightMin: 5,
        heightMax: 9,
        color: '#0b1219',
        sway: 0.04,
        seed: 41,
      }),
    );

    // Her envelope motif over the south sky (§9: the 星光連成線 stays canon;
    // platform staging borrows it WITHOUT asserting geography — R-PRIME).
    // Aimed down -Z where DAWN_PALETTE's glow burns; starts HIDDEN until
    // the finale cue reveals it. Same additive Points/Lines as snowfield —
    // cel/outline passes skip them (not Mesh), so they stay luminous.
    const env = makeEnvelopeConstellation(56);
    env.group.position.set(0, 78, -268);
    env.group.rotation.z = -0.05;
    env.setReveal(0);
    this.addProp(env.group);
    this.envReveal = env.setReveal;
    this.envLines = env.setLines;
  }

  /**
   * Cue handlers for gameplay/finale.ts `FinaleDirector` (her finale, §9):
   * the shared envelope motif over the platform + the 夜紛い burning-horizon
   * grade via DawnGrade. No 'snowfall-fade' — her stage carries no snowfall
   * cue (FINALE_CUE_SCRIPTS.elma lists exactly these three). Integration:
   *   for (const [id, apply] of Object.entries(env.finaleCues))
   *     if (apply) director.register(id as FinaleCueId, apply);
   */
  readonly finaleCues: FinaleCueTable = {
    'envelope-reveal': (k) => this.envReveal(k),
    'envelope-lines': (k) => this.envLines(k),
    'dawn-blend': (k) => this.dawnGrade.apply(k),
  };

  /**
   * Finale dawn hook (夜紛い, bible-v2 §9 Finale staging): blend the rainy
   * departure night toward the burning-horizon pre-dawn. t: 0 = full night
   * palette (default), 1 = full 夜紛い grade. Clamped, allocation-free —
   * safe to tween per frame. Pair with an external scene.fog ease toward
   * '#6f6386' (DAWN_PALETTE.fog) owned by integration.
   */
  setDawnBlend(t: number): void {
    this.dawnGrade.apply(t);
  }
}
