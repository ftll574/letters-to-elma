/**
 * PaintedClouds.ts — hand-painted-feel cloud cards drifting on a dome ring.
 *
 * A ring of camera-facing cloud "cards" (planes with a canvas-generated
 * posterized puff texture) placed at high elevation around the viewer,
 * plus optional stretched bands hugging the horizon. The whole group
 * slowly rotates for drift; the group follows the camera on XZ using the
 * same `followTarget` duck-typed convention as Rainfall/Snowfall, so it
 * can live inside a diorama and stay centred on the walk.
 *
 * Look notes (Yorushika MV signature):
 *  - Clouds are WHITE in the texture; the material colour does the tinting
 *    (dusk gold rim / indigo belly are one color choice away).
 *  - The alpha channel is quantized into 3 hard steps → flat gouache-paint
 *    edges instead of photoreal soft puffs.
 *  - A baked top-light gradient gives each card a subtle two-tone body;
 *    keep material colours mid-bright so the shading survives.
 *
 * Contract:
 *  - update(dt): rotates the drift group; refreshes XZ from followTarget.
 *    Allocation-free (one module-scope scratch vector).
 *  - frustumCulled false on cards (they sit wide on the ring).
 *  - fog disabled: clouds belong to the sky, not the scene depth.
 *  - dispose(): releases texture, geometry, every card material.
 *  - setEnabled(false) hides the layer at runtime (quality flips).
 */
import * as THREE from 'three';
import type { FXPrimitive } from './shared';
import { mulberry32 } from './shared';

export interface PaintedCloudLayerParams {
  /** Puffy high-cloud card count. Default 10. */
  count?: number;
  /** Long horizon-band count. Default 2 (0 disables). */
  bandCount?: number;
  /** Ring distance from the follower. Default 300 (keep < sky radius). */
  radius?: number;
  /** Card height range above the follower plane. Default [90, 170]. */
  heightMin?: number;
  heightMax?: number;
  /** Band height range. Default [26, 48]. */
  bandHeightMin?: number;
  bandHeightMax?: number;
  /** Card scale range (world units). Default [46, 96]. */
  scaleMin?: number;
  scaleMax?: number;
  /** Band aspect multiplier (width = scale * bandStretch). Default 4.5. */
  bandStretch?: number;
  /** Tint applied to every card. Default '#e8e4f2'. */
  color?: THREE.ColorRepresentation;
  /** Opacity tiers sampled per card. Default [0.82, 0.6]. */
  opacity?: [number, number] | number;
  /** Drift speed rad/s around the follower. Default 0.006. */
  driftSpeed?: number;
  /** Texture resolution per card. Default 256. */
  textureSize?: number;
  /** Puffs composited per texture. Default 7. */
  puffs?: number;
  /** Alpha posterization steps (>= 2). Default 3. */
  alphaSteps?: number;
  /** Deterministic layout seed. Default 7. */
  seed?: number;
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main(){
  vec4 tex = texture2D(uMap, vUv);
  float a = tex.a * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor * tex.rgb, a);
}
`;

/**
 * Generate the shared cloud-card texture: overlapping radial-gradient
 * puffs, a baked vertical top-light gradient, then alpha posterization
 * for the flat painted edge. White RGB — tint via material uniform.
 */
function makeCloudTexture(
  size: number,
  puffs: number,
  steps: number,
  rng: () => number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < puffs; i++) {
    const cx = size * (0.16 + 0.68 * rng());
    const cy = size * (0.42 + 0.22 * (rng() - 0.5));
    const r = size * (0.09 + 0.13 * rng());
    const grad = ctx.createRadialGradient(cx, cy - r * 0.15, r * 0.1, cx, cy, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.55, 'rgba(252,251,248,0.5)');
    grad.addColorStop(1, 'rgba(250,250,252,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // Baked two-tone: slightly cool underside via source-atop gradient so
  // material tinting still dominates but cards read as lit from above.
  ctx.globalCompositeOperation = 'source-atop';
  const shade = ctx.createLinearGradient(0, 0, 0, size);
  shade.addColorStop(0, 'rgba(255,255,255,0.12)');
  shade.addColorStop(0.62, 'rgba(214,218,232,0.18)');
  shade.addColorStop(1, 'rgba(186,192,214,0.34)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  // Alpha posterization: hard gouache steps.
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const levels = Math.max(2, steps);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const q = Math.round((data[i + 3] / 255) * levels) * Math.floor(255 / levels);
    data[i + 3] = q > 255 ? 255 : q;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PaintedCloudLayer implements FXPrimitive {
  readonly object: THREE.Group;

  /**
   * Object whose world XZ position the ring follows (typically the
   * camera). Null until integration assigns it (duck-typed convention).
   */
  followTarget: THREE.Object3D | null = null;

  private readonly texture: THREE.CanvasTexture;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly driftGroup: THREE.Group;
  private readonly scratch = new THREE.Vector3();
  private driftSpeed: number;
  private enabled = true;

  constructor(params: PaintedCloudLayerParams = {}) {
    this.object = new THREE.Group();
    this.object.name = 'paintedClouds';

    const size = params.textureSize ?? 256;
    this.texture = makeCloudTexture(
      size,
      params.puffs ?? 7,
      params.alphaSteps ?? 3,
      mulberry32(params.seed ?? 7),
    );
    this.geometry = new THREE.PlaneGeometry(1, 1);
    this.driftSpeed = params.driftSpeed ?? 0.006;
    this.driftGroup = new THREE.Group();
    this.object.add(this.driftGroup);

    const radius = params.radius ?? 300;
    const hMin = params.heightMin ?? 90;
    const hMax = params.heightMax ?? 170;
    const sMin = params.scaleMin ?? 46;
    const sMax = params.scaleMax ?? 96;
    const bhMin = params.bandHeightMin ?? 26;
    const bhMax = params.bandHeightMax ?? 48;
    const stretch = params.bandStretch ?? 4.5;
    const opacity =
      typeof params.opacity === 'number'
        ? [params.opacity]
        : (params.opacity ?? [0.82, 0.6]);
    const rng = mulberry32((params.seed ?? 7) ^ 0x9e3779b9);

    // One material per opacity tier — cards share by tier index.
    const tierMats: Record<string, THREE.ShaderMaterial> = {};
    const tierOf = (o: number): THREE.ShaderMaterial => {
      const key = String(o);
      let m = tierMats[key];
      if (m === undefined) {
        m = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: this.texture },
            uColor: { value: new THREE.Color(params.color ?? '#e8e4f2') },
            uOpacity: { value: o },
          },
          vertexShader: VERT,
          fragmentShader: FRAG,
          transparent: true,
          depthWrite: false,
          fog: false,
        });
        tierMats[key] = m;
      }
      return m;
    };

    const aimAt = new THREE.Vector3();

    const placeCard = (
      azimuth: number,
      height: number,
      cardScale: number,
      mat: THREE.ShaderMaterial,
    ): void => {
      const mesh = new THREE.Mesh(this.geometry, mat);
      mesh.position.set(Math.sin(azimuth) * radius, height, Math.cos(azimuth) * radius);
      // Face the centre, tilted slightly down toward the walker below.
      aimAt.set(mesh.position.x * 0.12, height * 0.22, mesh.position.z * 0.12);
      mesh.lookAt(aimAt);
      mesh.scale.set(cardScale, cardScale, 1);
      mesh.frustumCulled = false;
      mesh.renderOrder = -80;
      this.driftGroup.add(mesh);
    };

    const count = params.count ?? 10;
    for (let i = 0; i < count; i++) {
      const az = rng() * Math.PI * 2;
      const h = hMin + rng() * (hMax - hMin);
      const s = sMin + rng() * (sMax - sMin);
      placeCard(az, h, s, tierOf(opacity[i % opacity.length]));
    }

    const bands = params.bandCount ?? 2;
    for (let i = 0; i < bands; i++) {
      const az = rng() * Math.PI * 2;
      const h = bhMin + rng() * (bhMax - bhMin);
      const s = (sMin + rng() * (sMax - sMin)) * stretch;
      placeCard(az, h, s, tierOf(Math.min(...opacity)));
    }
  }

  /** Runtime toggle complementing artQuality.paintedSky build gating. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.object.visible = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  update(dt: number): void {
    if (!this.enabled) return;
    this.driftGroup.rotation.y += dt * this.driftSpeed;
    if (this.followTarget !== null) {
      this.followTarget.getWorldPosition(this.scratch);
      this.object.position.x = this.scratch.x;
      this.object.position.z = this.scratch.z;
    }
  }

  dispose(): void {
    this.texture.dispose();
    this.geometry.dispose();
    this.object.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const m = o.material;
        if (!Array.isArray(m)) m.dispose();
      }
    });
    this.driftGroup.clear();
    this.object.clear();
  }
}
