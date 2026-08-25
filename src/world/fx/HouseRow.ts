/**
 * HouseRow.ts — procedural low-poly gabled house row (Danish-harbour style).
 *
 * ONE unit-house geometry is built procedurally (body box + prism roof +
 * chimney + emissive window/door quads, all vertex-coloured by role) and
 * drawn with a single InstancedMesh. Instance colour = wall palette; window
 * vertices carry HDR values (>1) so UnrealBloom makes them glow while walls
 * stay below threshold.
 *
 * Vertex-colour roles inside the merged geometry:
 *   walls  (1,1,1)        -> multiplied by the per-instance palette colour
 *   roof   (0.42,0.44,0.52) -> dark slate regardless of palette
 *   door   (dark brown)
 *   windows (windowTint x 2.2 -> HDR)
 *
 * Contract:
 *  - update(dt): no-op (static set dressing). Kept for interface symmetry.
 *  - Unlit MeshBasicMaterial; scene fog applies automatically.
 *  - Houses face local +Z; placement auto-orients fronts toward the origin
 *    side of the row (the walk path).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FXPrimitive } from './shared';
import { mulberry32, range } from './shared';

export interface HouseRowParams {
  /** House count along the row. Default 9. */
  count?: number;
  /** Row start / end [x, z]. Defaults [-16, 10] -> [16, 10]. */
  start?: [number, number];
  end?: [number, number];
  /** Lateral bow: perpendicular offset = curve * sin(pi*t). Default 2.5. */
  curve?: number;
  /** Wall palette (hex/css), cycled with jitter. Must be non-empty. */
  palette?: THREE.ColorRepresentation[];
  /** Window glow tint (multiplied up to HDR internally). Default '#ffd9a0'. */
  windowTint?: THREE.ColorRepresentation;
  /** Uniform scale range per house. Defaults 0.85 / 1.25. */
  scaleMin?: number;
  scaleMax?: number;
  /** Position jitter (units). Default 0.6. */
  jitter?: number;
  /** Yaw jitter toward the path (radians). Default 0.09. */
  yawJitter?: number;
  seed?: number;
}

const WALL = [1, 1, 1] as const;
const ROOF = [0.42, 0.44, 0.52] as const;
const DOOR = [0.16, 0.11, 0.08] as const;

function fillConstantColor(geo: THREE.BufferGeometry, rgb: readonly number[]): void {
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = rgb[0];
    arr[i * 3 + 1] = rgb[1];
    arr[i * 3 + 2] = rgb[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

function coloredBox(w: number, h: number, d: number, rgb: readonly number[]): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  fillConstantColor(g, rgb);
  return g;
}

/** Axis-aligned quad on a wall face, positioned in world-of-unit-house space. */
function coloredQuad(
  w: number,
  h: number,
  rgb: readonly number[],
  pos: [number, number, number],
  rotY: number,
): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  fillConstantColor(g, rgb);
  g.rotateY(rotY);
  g.translate(pos[0], pos[1], pos[2]);
  return g;
}

/** Gabled roof shell: two slope quads + two gable triangles (+ chimney). */
function buildRoofParts(): THREE.BufferGeometry[] {
  const ey = 0.56; // eave height
  const ex = 0.57; // eave half-width
  const ry = 0.95; // ridge height
  const zA = -0.45;
  const zB = 0.45;
  const gz = 0.42; // gable plane
  const gx = 0.54; // gable base half-width

  const positions: number[] = [];
  const push = (x: number, y: number, z: number): void => {
    positions.push(x, y, z);
  };
  // West slope quad (two tris): eave line x=-ex to ridge x=0.
  push(-ex, ey, zA); push(-ex, ey, zB); push(0, ry, zB);
  push(-ex, ey, zA); push(0, ry, zB); push(0, ry, zA);
  // East slope quad.
  push(ex, ey, zB); push(ex, ey, zA); push(0, ry, zA);
  push(ex, ey, zB); push(0, ry, zA); push(0, ry, zB);
  // Gable triangles (front z=+gz, back z=-gz).
  push(-gx, 0.6, gz); push(gx, 0.6, gz); push(0, ry, gz);
  push(gx, 0.6, -gz); push(-gx, 0.6, -gz); push(0, ry, -gz);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  // B3: mergeGeometries() requires uniformly-indexed inputs. The box/quad
  // parts are indexed BoxGeometry/PlaneGeometry while this raw shell had no
  // index — the mismatch made mergeGeometries return null and the downstream
  // consumer throw `Cannot read properties of null (reading 'id')`, breaking
  // every route at the harbour chapter. Identity index = all inputs indexed,
  // no extra verts (vs toNonIndexed on every box). Build-time only.
  geo.setIndex(Array.from({ length: positions.length / 3 }, (_, i) => i));
  geo.computeVertexNormals();
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3 * 2), 2));
  fillConstantColor(geo, ROOF);
  return [geo];
}

function buildUnitHouse(windowRGB: readonly number[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  parts.push(coloredBox(1, 0.6, 0.84, WALL)); // body, base at y=0
  parts.push(...buildRoofParts());

  const chimney = coloredBox(0.09, 0.26, 0.09, ROOF);
  chimney.translate(0.26, 0.98, 0.1);
  parts.push(chimney);

  const door = coloredQuad(0.16, 0.3, DOOR, [-0.22, 0.15, 0.4205], 0);
  parts.push(door);

  // Front wall windows (face +Z).
  parts.push(coloredQuad(0.11, 0.13, windowRGB, [0.1, 0.36, 0.4205], 0));
  parts.push(coloredQuad(0.11, 0.13, windowRGB, [0.34, 0.36, 0.4205], 0));
  parts.push(coloredQuad(0.09, 0.09, windowRGB, [0, 0.76, 0.4205], 0)); // gable window
  // Back wall (face -Z).
  parts.push(coloredQuad(0.11, 0.13, windowRGB, [-0.22, 0.36, -0.4205], Math.PI));
  parts.push(coloredQuad(0.11, 0.13, windowRGB, [0.22, 0.36, -0.4205], Math.PI));
  // Side walls (face ±X).
  parts.push(coloredQuad(0.11, 0.13, windowRGB, [0.5005, 0.36, 0.12], Math.PI / 2));
  parts.push(coloredQuad(0.11, 0.13, windowRGB, [-0.5005, 0.36, -0.12], -Math.PI / 2));

  // Site-attributed guard (B3): a null here means a new part broke the
  // uniform-attributes contract — fail loudly at the merge site instead of
  // a cryptic downstream `.id` deref during scene build.
  const merged = mergeGeometries(parts, false);
  if (merged === null) {
    throw new Error(
      'HouseRow.buildUnitHouse: mergeGeometries returned null — incompatible attributes/index across parts',
    );
  }
  return merged;
}

export class HouseRow implements FXPrimitive {
  readonly object: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(params: HouseRowParams = {}) {
    if (!params.palette || params.palette.length === 0) {
      throw new Error('HouseRow requires a non-empty palette');
    }
    const count = params.count ?? 9;
    const rng = mulberry32(params.seed ?? 29);

    const windowColor = new THREE.Color(params.windowTint ?? '#ffd9a0').multiplyScalar(2.2);
    const geometry = buildUnitHouse([windowColor.r, windowColor.g, windowColor.b]);

    const material = new THREE.MeshBasicMaterial({ vertexColors: true });
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;

    const [sx, sz] = params.start ?? [-16, 10];
    const [ex2, ez2] = params.end ?? [16, 10];
    const curve = params.curve ?? 2.5;

    // Row direction and its perpendicular (used for bowing + facing).
    const dirX = ex2 - sx;
    const dirZ = ez2 - sz;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = -dirZ / len;
    const nz = dirX / len;

    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const col = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const bow = Math.sin(Math.PI * t) * curve;
      const px = sx + dirX * t + nx * bow + range(rng, -1, 1) * (params.jitter ?? 0.6);
      const pz = sz + dirZ * t + nz * bow + range(rng, -1, 1) * (params.jitter ?? 0.6);
      pos.set(px, 0, pz);

      // Face the origin side of the row (where the walk path lives).
      const sideSign = (px * nz - pz * nx) >= 0 ? -1 : 1;
      const fx = nx * sideSign;
      const fz = nz * sideSign;
      euler.set(0, Math.atan2(fx, fz) + range(rng, -1, 1) * (params.yawJitter ?? 0.09), 0);
      quat.setFromEuler(euler);

      const s = range(rng, params.scaleMin ?? 0.85, params.scaleMax ?? 1.25);
      scl.set(s, s, s);
      matrix.compose(pos, quat, scl);
      mesh.setMatrixAt(i, matrix);

      col.set(params.palette![i % params.palette!.length]);
      const v = range(rng, 0.92, 1.08);
      col.multiplyScalar(v);
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;

    this.object = mesh;
  }

  update(_dt: number): void {
    // Static set dressing — intentionally stateless.
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.dispose();
  }
}
