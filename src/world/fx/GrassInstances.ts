/**
 * GrassInstances.ts — instanced crossed-blade grass tufts, one draw call.
 *
 * Each blade is two crossed triangles with a baked base→tip colour gradient
 * (vertex colours); wind bend is injected into MeshBasicMaterial's vertex
 * stage (weight ∝ localY^1.5, phase per instance) so CPU cost per frame is a
 * single uniform update.
 *
 * Contract:
 *  - update(dt): advances the sway clock. Allocation-free.
 *  - Unlit silhouette-friendly colours; fog applies automatically.
 *  - frustumCulled false (instances span the whole area).
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';
import { mulberry32, range } from './shared';

export interface GrassInstancesParams {
  /** Blade count. Default 2600. */
  count?: number;
  /** Scatter rectangle. Defaults -30..30 on both axes. */
  area?: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Keep this radius around the origin free (walk path). Default 3.5. */
  clearRadius?: number;
  /** Height range. Defaults 0.35 / 0.85. */
  heightMin?: number;
  heightMax?: number;
  /** Gradient bottom colour. Default '#0c1f14'. */
  colorBase?: THREE.ColorRepresentation;
  /** Gradient tip colour. Default '#2e5a33'. */
  colorTip?: THREE.ColorRepresentation;
  /** Per-instance tint variance range. Defaults 0.82 / 1.18. */
  shadeMin?: number;
  shadeMax?: number;
  /** Sway strength (tip displacement). Default 0.18. */
  sway?: number;
  seed?: number;
}

const SWAY_VERT_HEAD = /* glsl */ `
attribute float aPhase;
uniform float uTime;
uniform float uSway;
`;

const SWAY_VERT_BODY = /* glsl */ `
float fxW = pow(max(transformed.y, 0.0), 1.5) * uSway;
transformed.x += sin(uTime * 1.3 + aPhase) * fxW;
transformed.z += cos(uTime * 1.02 + aPhase * 1.7) * fxW;
`;

function buildBladeGeometry(base: THREE.Color, tip: THREE.Color): THREE.BufferGeometry {
  // Two crossed triangles; unit height so instance scaleY sets blade height.
  const w = 0.05;
  const lean = 0.06;
  const positions = new Float32Array([
    // Triangle A (XY plane)
    -w, 0, 0, w, 0, 0, lean, 1, 0,
    // Triangle B (ZY plane)
    0, 0, -w, 0, 0, w, lean, 1, 0,
  ]);
  const colors = new Float32Array([
    base.r, base.g, base.b,
    base.r, base.g, base.b,
    tip.r, tip.g, tip.b,
    base.r, base.g, base.b,
    base.r, base.g, base.b,
    tip.r, tip.g, tip.b,
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export class GrassInstances implements FXPrimitive {
  readonly object: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  private timeUniform: THREE.IUniform;

  constructor(params: GrassInstancesParams = {}) {
    const count = params.count ?? 2600;
    const area = params.area ?? { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };
    const clearRadius = params.clearRadius ?? 3.5;
    const rng = mulberry32(params.seed ?? 19);

    const base = new THREE.Color(params.colorBase ?? '#0c1f14');
    const tip = new THREE.Color(params.colorTip ?? '#2e5a33');
    const geometry = buildBladeGeometry(base, tip);

    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) phases[i] = rng() * Math.PI * 2;
    geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

    this.timeUniform = { value: 0 };
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    const sway = params.sway ?? 0.18;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.timeUniform;
      shader.uniforms.uSway = { value: sway };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${SWAY_VERT_HEAD}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY_VERT_BODY}`);
    };
    material.customProgramCacheKey = () => 'fx-grass-bend-v1';

    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;

    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const tint = new THREE.Color();

    const shadeMin = params.shadeMin ?? 0.82;
    const shadeMax = params.shadeMax ?? 1.18;
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 30) {
      guard++;
      const x = range(rng, area.minX, area.maxX);
      const z = range(rng, area.minZ, area.maxZ);
      if (x * x + z * z < clearRadius * clearRadius) continue;
      pos.set(x, 0, z);
      euler.set(0, rng() * Math.PI * 2, range(rng, -0.12, 0.12));
      quat.setFromEuler(euler);
      scl.set(range(rng, 0.8, 1.3), range(rng, params.heightMin ?? 0.35, params.heightMax ?? 0.85), 1);
      matrix.compose(pos, quat, scl);
      mesh.setMatrixAt(placed, matrix);

      const s = range(rng, shadeMin, shadeMax);
      mesh.setColorAt(placed, tint.setRGB(s, s, s));
      placed++;
    }
    matrix.makeScale(0, 0, 0);
    while (placed < count) {
      mesh.setMatrixAt(placed, matrix);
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
