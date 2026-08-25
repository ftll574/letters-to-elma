/**
 * SkyWhale.ts — the 〈ノーチラス〉 signature: a whale-sized silhouette
 * swimming through the sky as if it were sea.
 *
 * One merged silhouette mesh (body + tail flukes + pectoral fins) drifting a
 * wide elliptical circuit high above the chapter, with a gentle breathing bob
 * and a slow tail sweep. Reads as "creature in the sky-sea", never as a
 * monster — silhouette-first, fog melts it into the horizon like the MV's
 * full-CG dusk shots.
 *
 * Contract:
 *  - 1 draw call; update() allocation-free; internal clock only.
 *  - setReducedMotion(true) freezes drift/bob/tail (static glider pose).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FXPrimitive } from './shared';

export interface SkyWhaleParams {
  /** Body silhouette colour (slightly lighter than the sky behind it). */
  color?: THREE.ColorRepresentation;
  /** Elliptic flight radius around the diorama centre. Default 150. */
  pathRadiusX?: number;
  pathRadiusZ?: number;
  /** Circuit centre height. Default 62. */
  altitude?: number;
  /** Overall scale multiplier on the ~18-unit body. Default 1. */
  scale?: number;
  /** Full-circuit seconds. Default 210 — barely moving, MV-slow. */
  periodSeconds?: number;
  /** Starting angle around the circuit. Default 0. */
  phase?: number;
  seed?: number;
}

export class SkyWhale implements FXPrimitive {
  readonly object: THREE.Group;
  private readonly body: THREE.Mesh;
  private readonly mat: THREE.MeshBasicMaterial;

  private t = 0;
  private reduced = false;
  private readonly rx: number;
  private readonly rz: number;
  private readonly alt: number;
  private readonly period: number;
  private readonly phase: number;
  private readonly baseScale: number;

  constructor(params: SkyWhaleParams = {}) {
    this.rx = params.pathRadiusX ?? 150;
    this.rz = params.pathRadiusZ ?? 110;
    this.alt = params.altitude ?? 62;
    this.period = params.periodSeconds ?? 210;
    this.phase = params.phase ?? 0;
    this.baseScale = params.scale ?? 1;

    // Body: LATHED whale profile — blunt rostrum, full chest, long slimming
    // peduncle. Two vision QA rounds called the scaled-sphere body a UFO then
    // a tadpole; a real profile curve finally reads "whale" at any angle.
    const profile: Array<[number, number]> = [
      [12.0, 0.0], [11.2, 1.5], [9.6, 2.9], [7.4, 3.8], [4.8, 4.15],
      [2.0, 3.95], [-1.2, 3.45], [-4.0, 2.7], [-6.4, 1.85], [-8.4, 1.05],
      [-10.2, 0.42], [-11.2, 0.12],
    ];
    const bodyGeo = new THREE.LatheGeometry(
      profile.map(([axial, r]) => new THREE.Vector2(Math.max(r, 0.001), axial)),
      22,
    );
    bodyGeo.rotateZ(-Math.PI / 2); // lathe axis Y → X, rostrum now +X
    bodyGeo.scale(1.0, 0.75, 0.55);
    // Flukes: wide swept wings overlapping at the root — one fused V-tail,
    // clearly past the peduncle so the fork reads at distance.
    const flukeL = new THREE.SphereGeometry(4.8, 14, 8);
    flukeL.scale(0.9, 0.09, 0.62);
    flukeL.rotateY(0.40);
    flukeL.translate(-16.5, 0, 1.2);
    const flukeR = new THREE.SphereGeometry(4.8, 14, 8);
    flukeR.scale(0.9, 0.09, 0.62);
    flukeR.rotateY(-0.40);
    flukeR.translate(-16.5, 0, -1.2);
    // Pectoral fin: one small downward wing near mid-body.
    const finL = new THREE.SphereGeometry(2.1, 10, 8);
    finL.scale(0.85, 0.5, 0.14);
    finL.rotateX(0.5);
    finL.translate(3.6, -1.6, 2.3);
    // Dorsal fin: low swept crest on the spine behind mid-body.
    const dorsal = new THREE.SphereGeometry(1.9, 10, 8);
    dorsal.scale(0.45, 0.66, 0.08);
    dorsal.rotateZ(-0.35);
    dorsal.translate(-2.6, 3.1, 0);

    const geo = mergeGeometries([bodyGeo, flukeL, flukeR, finL, dorsal]);
    if (geo === null) throw new Error('SkyWhale: merge failed');

    this.mat = new THREE.MeshBasicMaterial({
      color: params.color ?? '#101c30',
      fog: true, // horizon haze swallows it, exactly like the MV dusk shots
    });
    this.body = new THREE.Mesh(geo, this.mat);

    this.object = new THREE.Group();
    this.object.add(this.body);
    this.object.scale.setScalar(this.baseScale);
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
  }

  update(dt: number): void {
    if (!this.reduced) this.t += dt;
    const w = (Math.PI * 2) / this.period;
    const a = this.phase + this.t * w;
    // Elliptic circuit with a slight vertical porpoising.
    const bob = Math.sin(this.t * 0.21) * 2.6 + Math.sin(this.t * 0.47) * 0.9;
    this.object.position.set(
      Math.cos(a) * this.rx,
      this.alt + bob,
      Math.sin(a) * this.rz,
    );
    // Nose leads the travel direction; banking leans into the turn.
    const heading = a + Math.PI / 2;
    this.object.rotation.y = -heading;
    this.object.rotation.z = Math.sin(a * 2.0) * 0.05;
    this.object.rotation.x = Math.sin(this.t * 0.13) * 0.04;
    // Tail-sweep illusion: tiny roll oscillation layered on the bank.
    this.object.rotateY(Math.sin(this.t * 0.6) * 0.02);
  }

  dispose(): void {
    this.body.geometry.dispose();
    this.mat.dispose();
  }
}
