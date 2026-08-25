/**
 * BirdFlock.ts — a small flock of distant bird silhouettes wheeling around a
 * loose Lissajous path. One InstancedMesh (merged chevron geometry) = ONE
 * draw call; per-instance matrices are recomposed each tick from precomputed
 * orbital phases via a shared scratch Object3D — zero steady-state
 * allocation. Wing-beat is faked with a per-instance Y scale oscillation,
 * which reads correctly at silhouette distance.
 *
 * Contract: FXPrimitive{object,update(dt),dispose()}.
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';
import { mulberry32, range, type Rng } from './shared';

export interface BirdFlockParams {
  /** Bird count. Default 8. */
  count?: number;
  /** Orbit centre (world space). Default origin. */
  center?: readonly [number, number, number];
  /** Orbit radii [rx, ry, rz]. Default [30, 6, 22]. */
  radius?: readonly [number, number, number];
  /** Angular speed multiplier (rad/s baseline). Default 0.45. */
  speed?: number;
  /** Flap cycles per second. Default 3.2. */
  wingHz?: number;
  /** Silhouette colour. Default '#0e1420'. */
  tint?: string;
  /** Bird scale (wingspan ≈ 2.4 × scale units). Default 0.9. */
  scale?: number;
  /** Deterministic phase seed. Default 11. */
  seed?: number;
}

/** Two swept-wing triangles sharing a spine — a chevron bird at unit span. */
function makeChevronGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([
    // left wing (spine at +x edge)
    -1.2, 0.0, 0.0, -0.15, 0.0, -0.28, -0.15, 0.0, 0.22,
    // right wing
    1.2, 0.0, 0.0, 0.15, 0.0, 0.22, 0.15, 0.0, -0.28,
    // tiny body wedge
    -0.28, 0.0, -0.1, 0.34, 0.0, 0.0, -0.28, 0.0, 0.12,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

export class BirdFlock implements FXPrimitive {
  readonly object: THREE.InstancedMesh;

  private count: number;
  private cx: number;
  private cy: number;
  private cz: number;
  private rx: number;
  private ry: number;
  private rz: number;
  private speed: number;
  private wingHz: number;
  private baseScale: number;
  /** Per-bird phase offsets [angle, radialJitter, speedJitter, flapPhase]. */
  private phases: Float32Array;
  private clock = 0;
  private dummy: THREE.Object3D;
  private geom: THREE.BufferGeometry;
  private mat: THREE.MeshBasicMaterial;

  constructor(params: BirdFlockParams = {}) {
    this.count = Math.max(1, params.count ?? 8);
    const c = params.center ?? [0, 0, 0];
    this.cx = c[0];
    this.cy = c[1];
    this.cz = c[2];
    const r = params.radius ?? [30, 6, 22];
    this.rx = r[0];
    this.ry = r[1];
    this.rz = r[2];
    this.speed = params.speed ?? 0.45;
    this.wingHz = params.wingHz ?? 3.2;
    this.baseScale = params.scale ?? 0.9;

    const rng: Rng = mulberry32(params.seed ?? 11);
    this.phases = new Float32Array(this.count * 4);
    for (let i = 0; i < this.count; i++) {
      this.phases[i * 4] = range(rng, 0, Math.PI * 2);
      this.phases[i * 4 + 1] = range(rng, 0.82, 1.18);
      this.phases[i * 4 + 2] = range(rng, 0.85, 1.15);
      this.phases[i * 4 + 3] = range(rng, 0, Math.PI * 2);
    }

    // Merge a couple of chevrons? No — one chevron per instance keeps the
    // flap-scale coherent. Instance count = bird count, still one draw call.
    this.geom = makeChevronGeometry();
    this.mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(params.tint ?? '#0e1420'),
      side: THREE.DoubleSide,
      fog: true,
    });
    this.object = new THREE.InstancedMesh(this.geom, this.mat, this.count);
    this.object.frustumCulled = false;
    this.dummy = new THREE.Object3D();
  }

  update(dt: number): void {
    this.clock += dt;
    for (let i = 0; i < this.count; i++) {
      const ang = this.phases[i * 4] + this.clock * this.speed * this.phases[i * 4 + 2];
      const jr = this.phases[i * 4 + 1];
      const wob = Math.sin(this.clock * 0.7 + this.phases[i * 4]) * 0.35;
      this.dummy.position.set(
        this.cx + Math.cos(ang) * this.rx * jr,
        this.cy + Math.sin(ang * 1.7 + wob) * this.ry,
        this.cz + Math.sin(ang) * this.rz * jr,
      );
      // Face along the direction of travel (tangent of the circle).
      this.dummy.rotation.set(0, -ang + Math.PI / 2, 0);
      const flap = 0.55 + 0.45 * Math.abs(Math.sin(this.clock * this.wingHz * Math.PI * 2 + this.phases[i * 4 + 3]));
      this.dummy.scale.set(this.baseScale, this.baseScale * flap, this.baseScale);
      this.dummy.updateMatrix();
      this.object.setMatrixAt(i, this.dummy.matrix);
    }
    this.object.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.geom.dispose();
    this.mat.dispose();
    this.object.dispose();
  }
}
