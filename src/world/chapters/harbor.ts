/**
 * src/world/chapters/harbor.ts — ch4: Visby-inspired ring-wall port (海門港町,
 * 雨晴るる).
 *
 * Coloured gable facades (ochre-red / pale-yellow / dark-green / mustard) bow
 * along the quay; behind them a crenellated ring-wall arc closes the horizon
 * with the sea-gate tower framing the path's end. A striped lighthouse turns
 * its beam on a rock spit to starboard. Sea plane under everything; the town
 * disc's rim is the shoreline.
 */
import * as THREE from 'three';
import { DioramaBase, type PointAnchor } from './types';
import { makeGround, makeRingWallArc, makeGateTower, makeLighthouse, makeLampPost, makeRowboat, makeContactShadow } from './props';
import { SkyGradient, Starfield, WaterPlane, HouseRow, BirdFlock, MistBank, SkyWhale, getPalette, skyParams, waterParams } from '../fx';

export const HARBOR_POINT_ANCHORS: readonly PointAnchor[] = [
  { id: 'ch4-houses-1', pos: [-7, 1.0, -7.5] },
  { id: 'ch4-alley-1', pos: [2.6, 1.3, -4] },
  { id: 'ch4-harbor-1', pos: [9, 0.9, -16] },
  { id: 'ch4-lighthouse-1', pos: [14.5, 1.3, -24] },
  { id: 'ch4-post-1', pos: [-2.2, 1.0, -19] },
];

const FACADES = ['#b5483c', '#e3c377', '#3f6b5b', '#d9a441'] as const;

export class HarborDiorama extends DioramaBase {
  constructor() {
    super('harbor');
    const pal = getPalette('harbor');
    const wp = waterParams(pal);
    if (!wp) throw new Error('harbor palette must define water');

    // Sky radius must stay < camera.far (integration: far >= 500).
    this.use(new SkyGradient({ ...skyParams(pal), radius: 420 }));
    this.use(
      new Starfield({
        count: 350,
        radius: 400,
        brightness: 0.5,
        twinkleAmount: 0.35,
        seed: 52,
      }),
    );

    const water = this.use(
      new WaterPlane({
        ...wp,
        size: 500,
        segments: 64,
        moonStrength: 0.9,
        rippleScale: 0.3,
        flowSpeed: 0.8,
        bump: 0.3,
        waveHeight: 0.07,
      }),
    );
    water.object.position.y = -0.06;

    // Flat town disc; its rim is the shoreline against the sea plane.
    const ground = makeGround(46, '#10161f', { amp: 0, segments: 32 });
    this.addProp(ground);

    // Quay-side facades bowing toward the walk path (auto-face path side).
    const houses = this.use(
      new HouseRow({
        count: 9,
        start: [-14, -9],
        end: [14, -9],
        curve: 2.2,
        palette: [...FACADES],
        windowTint: '#ffd9a0',
        scaleMin: 0.9,
        scaleMax: 1.25,
        jitter: 0.5,
        seed: 51,
      }),
    );
    houses.object.position.y = 0;

    // Medieval ring wall closing the seaward horizon + gate tower on axis.
    const wall = makeRingWallArc(34, -1.15, 1.15, 10, 2.4, '#1c2733');
    this.addProp(wall);
    const gate = makeGateTower();
    gate.position.set(0, 0, -34.5);
    this.addProp(gate);
    const gateShadow = makeContactShadow(5.4, 4.2, 0.32);
    gateShadow.position.set(0, 0, -34);
    this.addProp(gateShadow);

    // Lighthouse on a rock spit, beam slowly turning.
    const rock = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.4, 0.8, 8),
      new THREE.MeshBasicMaterial({ color: '#1a222c' }),
    );
    rock.position.set(17.5, -0.2, -27);
    this.addProp(rock);
    const rockShadow = makeContactShadow(4.2, 3.6, 0.3);
    rockShadow.position.set(17.5, 0.01, -27);
    this.addProp(rockShadow);
    const { group: lightHouse, beamPivot } = makeLighthouse();
    lightHouse.position.set(17.5, 0.2, -27);
    this.addProp(lightHouse);
    this.onUpdate((dt) => {
      beamPivot.rotation.y += dt * 0.5;
    });

    // Copper-green street lamps along the lane.
    for (const [x, z] of [
      [2.6, -4],
      [-2.8, -15],
    ] as const) {
      const lamp = makeLampPost('#ffd9a0');
      lamp.position.set(x, 0, z);
      this.addProp(lamp);
    }

    // v3 polish — harbour life (charter §3): a moored dinghy riding the swell
    // just off the quay (heave + double-axis rock), gulls wheeling over the
    // rock spit, and thin sea haze drifting across the water plane.
    const dinghy = makeRowboat('#4a3a30');
    dinghy.position.set(11.2, -0.02, -13.6);
    dinghy.rotation.y = 0.5;
    this.addProp(dinghy);
    let bobClock = 0;
    this.onUpdate((dt) => {
      bobClock += dt;
      dinghy.position.y = -0.02 + Math.sin(bobClock * 1.05) * 0.045;
      dinghy.rotation.z = Math.sin(bobClock * 0.85) * 0.05;
      dinghy.rotation.x = Math.sin(bobClock * 0.62 + 1.1) * 0.04;
    });
    this.use(
      new BirdFlock({
        count: 7,
        center: [14, 12, -24],
        radius: [16, 3, 12],
        speed: 0.5,
        wingHz: 3.4,
        tint: '#0c1016',
        scale: 0.8,
        seed: 71,
      }),
    );
    const haze = this.use(
      new MistBank({
        count: 40,
        area: [150, 90],
        yRange: [0.1, 1.1],
        size: 22,
        drift: [-0.26, -0.06],
        tint: '#7f93a8',
        opacity: 0.09,
        seed: 72,
      }),
    );
    haze.object.position.set(0, 0, -34);

    // 〈ノーチラス〉: the sky-whale passes over the port too — higher and
    // farther than the lake pass so it reads as the same traveller on the
    // same journey Elma is on.
    this.use(
      new SkyWhale({
        color: '#16263c',
        pathRadiusX: 210,
        pathRadiusZ: 150,
        altitude: 78,
        scale: 2.2,
        periodSeconds: 280,
        phase: 3.6,
      }),
    );
  }
}
