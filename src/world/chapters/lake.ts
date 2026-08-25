/**
 * src/world/chapters/lake.ts — ch3: mirror lake, stars doubled in still water.
 *
 * Violet night; the shore disc's rim is the waterline — WaterPlane lies just
 * below everywhere else and reads as open lake past the edge. A blue rowboat
 * sits beached in the grass near the path (陸地上的舟). Far pines line the
 * opposite shore for reflections.
 */
import { DioramaBase, type PointAnchor } from './types';
import { makeGround, makeRowboat, makeContactShadow } from './props';
import {
  SkyGradient,
  Starfield,
  WaterPlane,
  PineInstances,
  MistBank,
  SkyWhale,
  getPalette,
  skyParams,
  waterParams,
} from '../fx';

export const LAKE_POINT_ANCHORS: readonly PointAnchor[] = [
  { id: 'ch3-still-1', pos: [0, 0.85, 4] },
  { id: 'ch3-stars-1', pos: [-4, 0.8, -10] },
  { id: 'ch3-boat-1', pos: [8.5, 0.95, 9.0] },
  { id: 'ch3-name-1', pos: [2, 0.85, -20] },
];

export class LakeDiorama extends DioramaBase {
  constructor() {
    super('lake');
    const pal = getPalette('lake');
    const wp = waterParams(pal);
    if (!wp) throw new Error('lake palette must define water');

    // Sky radius must stay < camera.far (integration: far >= 500).
    this.use(new SkyGradient({ ...skyParams(pal), radius: 420 }));
    this.use(
      new Starfield({
        count: 900,
        radius: 400,
        brightness: 1.0,
        twinkleAmount: 0.55,
        seed: 42,
      }),
    );

    const water = this.use(
      new WaterPlane({
        ...wp,
        size: 700,
        segments: 72,
        moonStrength: 1.25,
        rippleScale: 0.22,
        flowSpeed: 0.55,
        bump: 0.28,
        waveHeight: 0.05,
      }),
    );
    water.object.position.y = -0.02;

    // Shore disc centred inland; its rim is the visible waterline.
    const shore = makeGround(48, '#141126', { amp: 0.2, segments: 56 });
    shore.position.set(0, 0, 20);
    this.addProp(shore);

    // Opposite-shore silhouettes across the water.
    this.use(
      new PineInstances({
        count: 160,
        area: { minX: -170, maxX: 170, minZ: -150, maxZ: -105 },
        clearRadius: 0,
        heightMin: 7,
        heightMax: 13,
        color: '#0b1420',
        sway: 0.05,
        seed: 43,
      }),
    );

    // The beached blue rowboat, far from the water on purpose.
    const boat = makeRowboat('#31506e');
    boat.position.set(8.5, 0.03, 9.5);
    boat.rotation.y = -0.65;
    this.addProp(boat);
    // Beached-boat grounding shadow, aligned to the hull.
    const boatShadow = makeContactShadow(3.8, 2.0, 0.32);
    boatShadow.position.set(8.5, 0, 9.5);
    boatShadow.rotation.z = 0.65;
    this.addProp(boatShadow);

    // v3 polish — night mist lying over the mirror water (charter §3): thin,
    // silver-violet, drifting toward the far shore so the star reflections
    // shimmer behind it.
    const mist = this.use(
      new MistBank({
        count: 44,
        area: [130, 110],
        yRange: [0.15, 1.4],
        size: 20,
        drift: [0.22, -0.14],
        tint: '#8f9ac0',
        opacity: 0.09,
        seed: 61,
      }),
    );
    mist.object.position.set(0, 0, -40);

    // 〈ノーチラス〉: the sky-sea whale. One silhouette on a wide elliptic
    // circuit above the far shore, fog-melted into the violet night — the
    // MV's most-quoted image, kept barely-moving so it reads as weather.
    this.use(
      new SkyWhale({
        color: '#1a2140',
        pathRadiusX: 170,
        pathRadiusZ: 120,
        altitude: 64,
        scale: 3.2,
        periodSeconds: 240,
        phase: 4.2, // start front-left above the far shore (camera faces −Z)
      }),
    );
  }
}
