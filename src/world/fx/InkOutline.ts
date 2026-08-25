/**
 * InkOutline.ts — MV-style ink outlines via the inverted-hull technique.
 *
 * Each eligible mesh gets ONE extra shell mesh that shares its geometry
 * (zero geometry copies), renders only its BACK faces (side: BackSide) and
 * pushes vertices outward along their normals in the vertex shader. The
 * back faces of the shell peek out around the source silhouette = a clean
 * hand-inked outline.
 *
 * WHY INVERTED HULL OVER A POST-PROCESS OUTLINE PASS:
 *  - Post passes need a depth/normal prepass + fullscreen edge detect
 *    (~2 extra render targets + 1–2 fullscreen fragment passes).
 *  - Inverted hull costs only extra draw calls on OPTED-IN subtrees, each
 *    of which early-z-rejects everything except a few-pixel silhouette
 *    ring. On these low-poly dioramas that is strictly cheaper, and it
 *    gives per-diorama art control (harbor gets ink, sky never does).
 *
 * Contract notes:
 *  - Gated by artQuality.outlines: when off, addInkOutline returns an
 *    empty no-op handle.
 *  - Skips: non-meshes, existing shells, materials that are neither
 *    MeshBasicMaterial nor cel-shaded (sky/water/fx ShaderMaterials opt
 *    out), emissive-like/additive/transparent materials (isEmissiveLike),
 *    and geometries without normals. Cel-shaded props ARE inked — that is
 *    the intended combo.
 *  - Shells are children of their source mesh → they inherit transforms;
 *    outline thickness therefore scales proportionally with prop scale
 *    (usually desirable; pass per-call `thickness` to tune).
 *  - Fog-aware: distant outlines dissolve into scene fog like everything
 *    else (keeps skyline silhouettes soft).
 *  - Hard-edged primitives (boxes): normal push opens sub-pixel corner
 *    gaps at extreme thickness — keep thickness <= ~0.06 world units.
 */
import * as THREE from 'three';
import { artQuality } from './QualityFlags';
import { isEmissiveLike } from './CelShade';

export interface InkOutlineParams {
  /** Outline width in object-space units pushed along normals. Default 0.035. */
  thickness?: number;
  /** Ink colour. Default deep indigo-black '#14101f' (never pure black). */
  color?: THREE.ColorRepresentation;
}

export interface InkOutlineHandle {
  /** One shell per outlined source mesh. */
  readonly shells: readonly THREE.Mesh[];
  /** Remove shells from their parents and dispose shell materials.
   *  Shared geometries are NOT disposed (owned by the source meshes). */
  dispose(): void;
}

const VERT = /* glsl */ `
uniform float uThickness;
#include <fog_pars_vertex>
void main(){
  vec3 p = position + normal * uThickness;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
#include <fog_pars_fragment>
void main(){
  gl_FragColor = vec4(uColor, 1.0);
  #include <fog_fragment>
}
`;

const EMPTY_HANDLE: InkOutlineHandle = Object.freeze({
  shells: Object.freeze([]),
  dispose(): void {
    /* quality gate off — nothing was created */
  },
});

/**
 * Add inverted-hull outline shells to every eligible mesh under `root`.
 * Idempotent per subtree generation: meshes tagged with
 * userData.isInkShell (previous shells) are skipped, so calling twice on
 * the same root does not double-outline.
 */
export function addInkOutline(
  root: THREE.Object3D,
  params: InkOutlineParams = {},
): InkOutlineHandle {
  if (!artQuality.outlines) return EMPTY_HANDLE;

  const thickness = params.thickness ?? 0.035;
  const shells: THREE.Mesh[] = [];
  const mats: THREE.ShaderMaterial[] = [];

  // One shared material per addInkOutline call: identical look, minimal
  // program switches. Per-mesh variation is unnecessary by design.
  const sharedUniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uThickness: { value: thickness }, uColor: { value: new THREE.Color(params.color ?? '#14101f') } },
  ]) as Record<string, THREE.IUniform>;
  const sharedMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.BackSide,
    fog: true,
  });

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    // InstancedMesh sources are skipped: a plain shell mesh ignores
    // instanceMatrix, so it would render one misplaced copy at the origin
    // instead of one outline per instance.
    if (o instanceof THREE.InstancedMesh) return;
    if (o.userData['isInkShell'] === true) return;
    const srcMat = o.material;
    if (Array.isArray(srcMat)) return;
    // Outline plain basic-material props AND cel-shaded ones (tagged by
    // applyCelShade); every other ShaderMaterial (sky, water, fx volumes)
    // opts out.
    const isCelShaded = o.userData['isCelShaded'] === true;
    if (!isCelShaded && !(srcMat instanceof THREE.MeshBasicMaterial)) return;
    if (isEmissiveLike(srcMat)) return;
    if (o.geometry.attributes['normal'] === undefined) return;

    const shell = new THREE.Mesh(o.geometry, sharedMat);
    shell.userData['isInkShell'] = true;
    shell.frustumCulled = false; // displaced verts exceed source bounds
    shell.renderOrder = o.renderOrder; // same queue slot as its source
    o.add(shell);
    shells.push(shell);
  });

  mats.push(sharedMat);

  return Object.freeze({
    shells: Object.freeze(shells),
    dispose(): void {
      for (let i = 0; i < shells.length; i++) {
        shells[i].removeFromParent();
      }
      // shells/mats are sealed by Object.freeze above — removeFromParent +
      // material.dispose only. Truncation (`length = 0`) throws TypeError on
      // frozen arrays and used to abort the whole chapter transition
      // (bug-hunt 2026-02).
      for (let i = 0; i < mats.length; i++) mats[i].dispose();
    },
  });
}
