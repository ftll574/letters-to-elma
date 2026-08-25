/**
 * PineInstances.ts — instanced silhouette pines (cone-stack), one draw call.
 *
 * A unit pine (trunk + 3 cones) is merged once and drawn via InstancedMesh.
 * Per-instance: position (seeded scatter with a clearing around the path
 * origin), height/width scale, Y rotation, slight tilt, brightness variance,
 * wind-sway phase. Sway is injected into MeshBasicMaterial's vertex stage
 * (bend ∝ localY²) so it costs nothing on the CPU.
 *
 * Contract:
 *  - update(dt): advances the sway clock. Allocation-free.
 *  - Silhouette-dark unlit material; fog applies automatically, so distant
 *    rows melt into the chapter palette.
 *  - frustumCulled false (instances span the whole area).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FXPrimitive } from './shared';
import { mulberry32, range } from './shared';

export interface PineInstancesParams {
  /** Tree count. Default 520. */
  count?: number;
  /** Scatter rectangle (absolute world coords). Defaults -70..70 on both axes. */
  area?: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Keep this radius around the origin free (walk path). Default 12. */
  clearRadius?: number;
  /** Height range before per-tree variance. Defaults 6 / 13. */
  heightMin?: number;
  heightMax?: number;
  /** Silhouette colour. Default '#0a1420'. */
  color?: THREE.ColorRepresentation;
  /** Per-instance brightness variance range (multiplier). Defaults 0.8 / 1.15. */
  shadeMin?: number;
  shadeMax?: number;
  /** Wind sway strength (top displacement in units). Default 0.12. */
  sway?: number;
  seed?: number;
}

const SWAY_VERT_HEAD = /* glsl */ `
attribute float aPhase;
uniform float uTime;
uniform float uSway;
`;

// Injected after <begin_vertex>: transformed is local-space pre-instancing,
// localY runs ~0..1.15 on the unit pine, so y² weights the tip hardest.
const SWAY_VERT_BODY = /* glsl */ `
float fxW = transformed.y * transformed.y * uSway;
transformed.x += sin(uTime * 0.9 + aPhase) * fxW;
transformed.z += cos(uTime * 0.7 + aPhase * 1.3) * fxW;
`;

function buildUnitPine(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.045, 0.062, 0.22, 5);
  trunk.translate(0, 0.11, 0);
  const tiers: Array<[number, number, number]> = [
    // [radius, height, baseY]
    [0.42, 0.5, 0.18],
    [0.32, 0.48, 0.45],
    [0.2, 0.42, 0.72],
  ];
  const pieces: THREE.BufferGeometry[] = [trunk];
  for (const [r, h, baseY] of tiers) {
    const cone = new THREE.ConeGeometry(r, h, 7);
    cone.translate(0, baseY + h / 2, 0);
    pieces.push(cone);
  }
  const merged = mergeGeometries(pieces, false);
  for (const p of pieces) p.dispose();
  return merged;
}

export class PineInstances implements FXPrimitive {
  readonly object: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  private timeUniform: THREE.IUniform;

  constructor(params: PineInstancesParams = {}) {
    const count = params.count ?? 520;
    const area = params.area ?? { minX: -70, maxX: 70, minZ: -70, maxZ: 70 };
    const clearRadius = params.clearRadius ?? 12;
    const rng = mulberry32(params.seed ?? 7);

    const geometry = buildUnitPine();

    // Per-instance wind phase.
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) phases[i] = rng() * Math.PI * 2;
    geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

    this.timeUniform = { value: 0 };
    const material = new THREE.MeshBasicMaterial({ color: params.color ?? '#0a1420' });
    const sway = params.sway ?? 0.12;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.timeUniform;
      shader.uniforms.uSway = { value: sway };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${SWAY_VERT_HEAD}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY_VERT_BODY}`);
    };
    material.customProgramCacheKey = () => 'fx-pine-sway-v1';

    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;

    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const shade = new THREE.Color();

    const shadeMin = params.shadeMin ?? 0.8;
    const shadeMax = params.shadeMax ?? 1.15;
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 30) {
      guard++;
      const x = range(rng, area.minX, area.maxX);
      const z = range(rng, area.minZ, area.maxZ);
      if (x * x + z * z < clearRadius * clearRadius) continue;

      const h = range(rng, params.heightMin ?? 6, params.heightMax ?? 13);
      const w = Math.pow(h / (params.heightMax ?? 13), 0.35) * range(rng, 0.85, 1.1);

      pos.set(x, 0, z);
      euler.set(range(rng, -0.05, 0.05), rng() * Math.PI * 2, range(rng, -0.05, 0.05));
      quat.setFromEuler(euler);
      scl.set(w, h, w);
      matrix.compose(pos, quat, scl);
      mesh.setMatrixAt(placed, matrix);

      const s = range(rng, shadeMin, shadeMax);
      shade.setRGB(s, s, s);
      mesh.setColorAt(placed, shade);
      placed++;
    }
    // If the clearing rejected too many spots, shrink remaining instances to
    // zero so unused slots never render.
    matrix.makeScale(0, 0, 0);
    while (placed < count) {
      mesh.setMatrixAt(placed, matrix);
      mesh.setColorAt(placed, shade.setRGB(0, 0, 0));
      placed++;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;

    this.object = mesh;
  }

  update(dt: number): void {
    this.timeUniform.value += dt;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.dispose();
  }
}
