/**
 * src/world/chapters/auroraforest.ts — ch2: pine forest under green aurora.
 *
 * Dense pine bands leave a clear walk corridor; the path ends at a small
 * wooden chapel (森の教会 canon anchor) with one warm oil lamp on its sill.
 * Aurora curtains hang far behind the clearing — camera.far must reach them
 * (integration: far >= 280).
 */
import { DioramaBase, type PointAnchor } from './types';
import { makeGround, makeChapel, makeBouquet, makeCandles, makeContactShadow } from './props';
import {
  SkyGradient,
  Starfield,
  AuroraRibbon,
  PineInstances,
  BirdFlock,
  GodRays,
  MistBank,
  getPalette,
  skyParams,
} from '../fx';

export const AURORAFOREST_POINT_ANCHORS: readonly PointAnchor[] = [
  { id: 'ch2-pine-1', pos: [-2.6, 1.0, -10] },
  { id: 'ch2-curtain-1', pos: [0, 1.1, -26] },
  { id: 'ch2-cabin-1', pos: [2.0, 1.15, -39] },
  { id: 'ch2-breath-1', pos: [-1.6, 1.0, -31] },
];

const PINE_COMMON = {
  heightMin: 7,
  heightMax: 14,
  color: '#081018',
  sway: 0.06,
} as const;

export class AuroraforestDiorama extends DioramaBase {
  constructor() {
    super('auroraforest');
    const pal = getPalette('auroraforest');

    // Sky radius must stay < camera.far.
    this.use(new SkyGradient({ ...skyParams(pal), radius: 400 }));
    this.use(
      new Starfield({
        count: 800,
        radius: 380,
        brightness: 0.95,
        twinkleAmount: 0.5,
        seed: 31,
      }),
    );

    // Aurora curtains behind the clearing; base rises from y=12.
    // v3 P0 (charter §5): desaturated ramp + lower emission — pixel forensics
    // had the turquoise family at ~47% frame share; this retune targets ≤25%
    // while keeping curtain presence (fewer, taller, calmer, higher).
    const aurora = this.use(
      new AuroraRibbon({
        ribbons: 4,
        width: 300,
        height: 82, // was 115 — vision QA flagged over-stretched curtains
        gapZ: 18,
        colorLow: '#2e6b63',
        colorMid: '#57b3a6',
        colorHigh: '#8a7fc0',
        intensity: 0.72,
        opacity: 0.5,
        seed: 33,
      }),
    );
    aurora.object.position.set(0, 12, -180);

    const ground = makeGround(120, '#0a1410', { amp: 0.3 });
    this.addProp(ground);

    // Pine walls flanking the corridor + a back wall framing the chapel.
    this.use(
      new PineInstances({
        count: 260,
        area: { minX: -75, maxX: -8, minZ: -85, maxZ: 45 },
        clearRadius: 0,
        seed: 32,
        ...PINE_COMMON,
      }),
    );
    this.use(
      new PineInstances({
        count: 260,
        area: { minX: 8, maxX: 75, minZ: -85, maxZ: 45 },
        clearRadius: 0,
        seed: 34,
        ...PINE_COMMON,
      }),
    );
    this.use(
      new PineInstances({
        count: 220,
        area: { minX: -75, maxX: 75, minZ: -90, maxZ: -58 },
        clearRadius: 0,
        seed: 35,
        ...PINE_COMMON,
      }),
    );

    // The chapel from the photograph — front (+Z door/tower) greets the walker.
    const chapel = makeChapel();
    chapel.position.set(0, 0, -40);
    this.addProp(chapel);
    // Grounding shadow so the building sits IN the clearing, not on it.
    const chapelShadow = makeContactShadow(5.2, 6.4, 0.3);
    chapelShadow.position.set(0, 0, -40);
    this.addProp(chapelShadow);

    // Graveyard vocabulary beside the chapel door — her 7/22 widow-grave
    // beat (bible-v2 §9 R-E1 / §4.2). Amy route reuses this scene for the
    // eave rain-shelter memory WITHOUT naming the church: geography
    // unchanged, these offerings simply read as tended remembrance.
    const bouquet = makeBouquet();
    bouquet.position.set(1.45, 0, -38.55);
    bouquet.rotation.y = -0.35;
    this.addProp(bouquet);
    const candles = makeCandles(3);
    candles.position.set(0.72, 0, -38.4);
    this.addProp(candles);

    // v3 polish — ambient life (charter §3): moon-dust shafts slanting
    // between the pine walls, ground mist pooling in the clearing, and a
    // distant flock wheeling above the treeline.
    const rays = this.use(
      new GodRays({
        count: 5,
        color: '#bcd8ff',
        intensity: 0.22,
        width: 2.2,
        height: 24,
        spreadX: 14,
        tiltDeg: 11,
        seed: 43,
      }),
    );
    rays.object.position.set(0, 0.5, -34);
    const mist = this.use(
      new MistBank({
        count: 40,
        area: [70, 70],
        yRange: [0.3, 2.2],
        size: 14,
        drift: [0.28, 0.1],
        tint: '#9fb8c8',
        opacity: 0.12,
        seed: 41,
      }),
    );
    mist.object.position.set(0, 0, -30);
    this.use(
      new BirdFlock({
        count: 7,
        center: [10, 26, -60],
        radius: [26, 4, 18],
        speed: 0.32,
        wingHz: 2.6,
        tint: '#050a10',
        scale: 1.1,
        seed: 45,
      }),
    );
  }
}
