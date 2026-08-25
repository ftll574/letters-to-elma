/**
 * src/world/chapters/meadow.ts — ch1: late-summer grass sea at dusk edge.
 *
 * Rolling dark-green meadow, dense swaying grass with fireflies drifting low,
 * one lone tree at the field's end (the photo tree), far pine line under an
 * indigo-to-honey sky.
 */
import { DioramaBase, type PointAnchor } from './types';
import { makeGround, makeLoneTree, makeContactShadow } from './props';
import {
  SkyGradient,
  Starfield,
  FireflyField,
  GrassInstances,
  PineInstances,
  BirdFlock,
  GodRays,
  MistBank,
  FireworksBloom,
  getPalette,
  skyParams,
} from '../fx';

export const MEADOW_POINT_ANCHORS: readonly PointAnchor[] = [
  { id: 'ch1-wind-1', pos: [0, 0.9, 3] },
  { id: 'ch1-firefly-1', pos: [3.5, 0.8, -6] },
  { id: 'ch1-camera-1', pos: [-11.6, 2.4, -26.5] },
  { id: 'ch1-dusk-1', pos: [-2, 0.9, -14] },
];

export class MeadowDiorama extends DioramaBase {
  constructor() {
    super('meadow');
    const pal = getPalette('meadow');

    // Sky radius must stay < camera.far (integration: far >= 480).
    this.use(new SkyGradient({ ...skyParams(pal), radius: 400 }));
    this.use(
      new Starfield({
        count: 750,
        radius: 380,
        brightness: 0.85,
        twinkleAmount: 0.45,
        seed: 23,
      }),
    );

    const fireflies = this.use(
      new FireflyField({
        count: 130,
        centerY: 1.2,
        extentX: 20,
        extentY: 2,
        extentZ: 24,
        wanderAmp: 1.3,
        brightness: 1.3,
        color: '#dcffa2',
        seed: 24,
      }),
    );
    fireflies.object.position.set(0, 0, -4);

    const ground = makeGround(140, '#16231a', { amp: 0.55, segments: 64 });
    this.addProp(ground);

    this.use(
      new GrassInstances({
        count: 3400,
        area: { minX: -38, maxX: 38, minZ: -44, maxZ: 30 },
        clearRadius: 3,
        heightMin: 0.45,
        heightMax: 1.05,
        colorBase: '#131f10',
        colorTip: '#3e6b46',
        sway: 0.2,
        seed: 25,
      }),
    );

    // The lone tree from the photograph.
    const tree = makeLoneTree(1.6);
    tree.position.set(-13, 0.2, -28);
    this.addProp(tree);
    // Grounding shadow — vision QA: tree read as floating on the grass sea.
    const treeShadow = makeContactShadow(4.4, 4.4, 0.34);
    treeShadow.position.set(-13, 0, -28);
    this.addProp(treeShadow);

    // Far pine line closing the horizon. Vision QA flagged "repetitive" —
    // wider height spread + more trees breaks the rhythm.
    this.use(
      new PineInstances({
        count: 88,
        area: { minX: -120, maxX: 120, minZ: -110, maxZ: -75 },
        clearRadius: 0,
        heightMin: 4.5,
        heightMax: 15,
        color: '#101c16',
        sway: 0.08,
        seed: 26,
      }),
    );
    // Second, farther ridge line — v3 silhouette depth (charter §3).
    this.use(
      new PineInstances({
        count: 74,
        area: { minX: -140, maxX: 140, minZ: -150, maxZ: -118 },
        clearRadius: 0,
        heightMin: 6,
        heightMax: 18,
        color: '#0c1410',
        sway: 0.05,
        seed: 27,
      }),
    );

    // v3 polish — ambient life: honey-light shafts across the grass sea, low
    // golden mist, and swallows riding the dusk wind above the photo tree.
    const rays = this.use(
      new GodRays({
        count: 4,
        color: '#ffd9a0',
        intensity: 0.2,
        width: 2.8,
        height: 22,
        spreadX: 18,
        tiltDeg: -12,
        seed: 51,
      }),
    );
    rays.object.position.set(-6, 0.5, -24);
    const mist = this.use(
      new MistBank({
        count: 34,
        area: [80, 70],
        yRange: [0.25, 1.6],
        size: 13,
        drift: [0.42, 0.08],
        tint: '#d9b98a',
        opacity: 0.1,
        seed: 52,
      }),
    );
    mist.object.position.set(0, 0, -18);
    this.use(
      new BirdFlock({
        count: 6,
        center: [-6, 14, -30],
        radius: [20, 3.5, 14],
        speed: 0.38,
        wingHz: 3,
        tint: '#10131a',
        scale: 0.85,
        seed: 53,
      }),
    );

    // 〈夕凪、某、花惑い〉: a festival happening somewhere else — sparse
    // warm blooms far out past the pine line, above the honey horizon band.
    this.use(
      new FireworksBloom({
        position: [46, 0, -132],
        burstHeight: 30,
        colors: ['#ffd9a0', '#ffb28a', '#f6e6c2', '#ffc7a8'],
        cadenceSeconds: 9,
        size: 40,
        seed: 91,
      }),
    );
  }
}
