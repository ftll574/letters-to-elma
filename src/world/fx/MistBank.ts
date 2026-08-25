/**
 * MistBank.ts — slow-drifting ground mist built from a single THREE.Points
 * cloud of soft radial sprites. Points are inherently screen-facing, so no
 * billboarding math is needed; the position attribute is mutated in place
 * (zero steady-state allocation) and each puff wraps around the volume box.
 *
 * Contract: FXPrimitive{object,update(dt),dispose()}.
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';
import { getRadialGlowTexture, mulberry32, range, type Rng } from './shared';

export interface MistBankParams {
  /** Puff count. Default 48. */
  count?: number;
  /** Volume size along X/Z. Default [90, 90]. */
  area?: readonly [number, number];
  /** Puff centre height range. Default [0.4, 2.6]. */
  yRange?: readonly [number, number];
  /** Sprite world size (sizeAttenuation on). Default 16. */
  size?: number;
  /** Drift velocity [vx, vz] units/s. Default [0.35, 0.12]. */
  drift?: readonly [number, number];
  /** Mist tint (fog blends it further). Default '#c9d4e6'. */
  tint?: string;
  /** Peak sprite opacity. Default 0.14. */
  opacity?: number;
  /** Deterministic layout seed. Default 7. */
  seed?: number;
}

export class MistBank implements FXPrimitive {
  readonly object: THREE.Points;

  private positions: Float32Array;
  private halfX: number;
  private halfZ: number;
  private vx: number;
  private vz: number;

  private geom: THREE.BufferGeometry;
  private mat: THREE.PointsMaterial;

  constructor(params: MistBankParams = {}) {
    const count = Math.max(1, params.count ?? 48);
    const area = params.area ?? [90, 90];
    this.halfX = area[0] / 2;
    this.halfZ = area[1] / 2;
    const yR = params.yRange ?? [0.4, 2.6];
    const drift = params.drift ?? [0.35, 0.12];
    this.vx = drift[0];
    this.vz = drift[1];

    const rng: Rng = mulberry32(params.seed ?? 7);
    this.positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.positions[i * 3] = range(rng, -this.halfX, this.halfX);
      this.positions[i * 3 + 1] = range(rng, yR[0], yR[1]);
      this.positions[i * 3 + 2] = range(rng, -this.halfZ, this.halfZ);
    }

    this.geom = new THREE.BufferGeometry();
    this.geom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.mat = new THREE.PointsMaterial({
      map: getRadialGlowTexture(),
      color: new THREE.Color(params.tint ?? '#c9d4e6'),
      size: params.size ?? 16,
      sizeAttenuation: true,
      transparent: true,
      opacity: params.opacity ?? 0.14,
      depthWrite: false,
      fog: true,
    });

    this.object = new THREE.Points(this.geom, this.mat);
    this.object.frustumCulled = false;
    this.object.renderOrder = 5;
  }

  update(dt: number): void {
    for (let j = 0; j < this.positions.length; j += 3) {
      let x = this.positions[j] + this.vx * dt;
      if (x > this.halfX) x -= this.halfX * 2;
      else if (x < -this.halfX) x += this.halfX * 2;
      let z = this.positions[j + 2] + this.vz * dt;
      if (z > this.halfZ) z -= this.halfZ * 2;
      else if (z < -this.halfZ) z += this.halfZ * 2;
      this.positions[j] = x;
      this.positions[j + 2] = z;
    }
    (this.geom.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geom.dispose();
    this.mat.dispose();
  }
}
