/**
 * LanternPoint.ts — the interactive memory-light.
 *
 * Layered billboard sprites (wide halo / mid glow / HDR hot core) with a
 * gentle pulse, plus a handful of tiny orbiting motes (CPU-updated Points,
 * N <= 8). A transparent-free invisible sphere acts purely as a generous
 * raycast proxy.
 *
 * Interaction contract (used by the integration interaction system):
 *   - lantern.anchor.userData.interactId === params.id (also on every child
 *     lookup path: raycast(anchor, true), then climb parents until an object
 *     with userData.interactId appears).
 *   - setHover(true/false) swells/brightens the glow.
 *   - markCollected() dims the lantern to an ember (call once on pickup).
 *
 * Contract:
 *  - update(dt): advances pulse/orbit clocks; damp toward hover/collected
 *    targets; rewrites the tiny mote buffer in place. Allocation-free.
 *  - Call setPixelRatio(renderer.getPixelRatio()) on resize (mote sizing).
 */
import * as THREE from 'three';
import { getRadialGlowTexture, mulberry32 } from './shared';

export interface LanternPointParams {
  /** Raycast identifier; also used as default userData key value. */
  id?: string;
  /** Glow colour. Default '#ffe9b0'. */
  color?: THREE.ColorRepresentation;
  /** Hot-core sprite size (world units). Default 0.16. */
  coreScale?: number;
  /** Wide-halo sprite size. Default 1.5. */
  haloScale?: number;
  /** Halo opacity. Default 0.38. */
  haloOpacity?: number;
  /** Pulse frequency (Hz). Default 0.45. */
  pulseSpeed?: number;
  /** Orbiting mote count (<= 8). Default 5. */
  moteCount?: number;
  /** Mote orbit radius. Default 0.55. */
  moteRadius?: number;
  /** Raycast proxy radius. Default 0.95. */
  hitRadius?: number;
  /** Colour brightness multiplier (HDR headroom). Default 1. */
  brightness?: number;
}

const TAU = Math.PI * 2;

export class LanternPoint {
  readonly object: THREE.Group;

  /**
   * Raycast anchor — the group itself. IntegrationSystem should
   * raycast(anchor, true) and resolve userData.interactId up the parent chain.
   */
  get anchor(): THREE.Object3D {
    return this.object;
  }

  private hovered = false;
  private collected = false;
  private boostCurrent = 1;
  private fadeCurrent = 1;
  private elapsed = 0;

  private readonly haloMat: THREE.SpriteMaterial;
  private readonly midMat: THREE.SpriteMaterial;
  private readonly coreMat: THREE.SpriteMaterial;
  private readonly moteMat: THREE.PointsMaterial;
  private readonly moteGeo: THREE.BufferGeometry;
  private readonly moteAttr: THREE.BufferAttribute;
  private readonly hitGeo: THREE.SphereGeometry;
  private readonly hitMat: THREE.MeshBasicMaterial;
  private readonly motePhases: number[] = [];

  private readonly haloSprite: THREE.Sprite;
  private readonly midSprite: THREE.Sprite;
  private readonly coreSprite: THREE.Sprite;

  private readonly haloBase: number;
  private readonly midBase: number;
  private readonly coreBase: number;
  private readonly haloOpacityBase: number;
  private readonly pulseSpeed: number;
  private readonly moteRadius: number;
  private readonly moteSpeed = 0.9;
  private readonly moteCount: number;

  constructor(params: LanternPointParams = {}) {
    const rng = mulberry32(101);
    const tex = getRadialGlowTexture();
    const bright = params.brightness ?? 1;
    const baseColor = new THREE.Color(params.color ?? '#ffe9b0');

    const mkSpriteMat = (scale: number): THREE.SpriteMaterial => {
      const m = new THREE.SpriteMaterial({
        map: tex,
        color: baseColor.clone().multiplyScalar(scale),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      return m;
    };

    this.haloBase = params.haloScale ?? 1.5;
    this.midBase = this.haloBase * 0.45;
    this.coreBase = params.coreScale ?? 0.16;
    this.haloOpacityBase = params.haloOpacity ?? 0.38;
    this.pulseSpeed = params.pulseSpeed ?? 0.45;
    this.moteRadius = params.moteRadius ?? 0.55;
    this.moteCount = Math.min(8, Math.max(0, params.moteCount ?? 5));

    this.haloMat = mkSpriteMat(bright);
    this.midMat = mkSpriteMat(bright * 1.35);
    this.coreMat = mkSpriteMat(bright * 2.6); // HDR core -> bloom

    this.haloSprite = new THREE.Sprite(this.haloMat);
    this.midSprite = new THREE.Sprite(this.midMat);
    this.coreSprite = new THREE.Sprite(this.coreMat);

    const group = new THREE.Group();
    group.add(this.haloSprite, this.midSprite, this.coreSprite);

    // Orbiting motes.
    const motePositions = new Float32Array(Math.max(1, this.moteCount) * 3);
    for (let i = 0; i < this.moteCount; i++) {
      this.motePhases.push(rng() * TAU);
      motePositions[i * 3] = Math.cos(this.motePhases[i]) * this.moteRadius;
      motePositions[i * 3 + 1] = Math.sin(this.motePhases[i] * 2.3) * 0.16;
      motePositions[i * 3 + 2] = Math.sin(this.motePhases[i]) * this.moteRadius;
    }
    const moteGeo = new THREE.BufferGeometry();
    this.moteAttr = new THREE.BufferAttribute(motePositions, 3);
    moteGeo.setAttribute('position', this.moteAttr);
    this.moteGeo = moteGeo;
    this.moteMat = new THREE.PointsMaterial({
      map: tex,
      color: baseColor.clone().multiplyScalar(1.6),
      size: 0.07,
      sizeAttenuation: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const motes = new THREE.Points(moteGeo, this.moteMat);
    motes.frustumCulled = false;
    group.add(motes);

    // Invisible-but-raycastable proxy (renderer skips material.visible=false,
    // while Mesh.raycast ignores material visibility).
    this.hitGeo = new THREE.SphereGeometry(params.hitRadius ?? 0.95, 8, 6);
    this.hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitProxy = new THREE.Mesh(this.hitGeo, this.hitMat);
    group.add(hitProxy);

    if (params.id !== undefined) group.userData.interactId = params.id;

    this.object = group;
  }

  setHover(hovered: boolean): void {
    this.hovered = hovered;
  }

  /** One-way state change: dim to a warm ember after pickup. */
  markCollected(): void {
    this.collected = true;
  }

  setPixelRatio(ratio: number): void {
    // PointsMaterial sizes do not auto-scale with device pixel ratio.
    this.moteMat.size = 0.07 * Math.max(ratio, 1e-3);
  }

  update(dt: number): void {
    this.elapsed += dt;
    const hoverTarget = this.hovered ? 1.3 : 1;
    const fadeTarget = this.collected ? 0.22 : 1;
    this.boostCurrent = THREE.MathUtils.damp(this.boostCurrent, hoverTarget, 6, dt);
    this.fadeCurrent = THREE.MathUtils.damp(this.fadeCurrent, fadeTarget, 3, dt);

    const pulse = 1 + 0.07 * Math.sin(this.elapsed * this.pulseSpeed * TAU);
    const k = pulse * this.boostCurrent;
    this.haloSprite.scale.setScalar(this.haloBase * k);
    this.midSprite.scale.setScalar(this.midBase * k);
    this.coreSprite.scale.setScalar(this.coreBase * (2 - pulse) * this.boostCurrent);

    this.haloMat.opacity = this.haloOpacityBase * this.fadeCurrent;
    this.midMat.opacity = 0.55 * this.fadeCurrent;
    this.coreMat.opacity = this.collected ? 0.5 : 1;
    this.moteMat.opacity = 0.85 * this.fadeCurrent;

    // Motes slow down and tighten as they fade.
    const arr = this.moteAttr.array as Float32Array;
    for (let i = 0; i < this.moteCount; i++) {
      const ph = this.motePhases[i];
      const ang = this.elapsed * this.moteSpeed * (0.7 + i * 0.11) * this.fadeCurrent + ph;
      const r = this.moteRadius * (0.75 + 0.25 * this.fadeCurrent) *
        (0.85 + 0.15 * Math.sin(this.elapsed * 0.9 + ph * 1.7));
      arr[i * 3] = Math.cos(ang) * r;
      arr[i * 3 + 1] = Math.sin(this.elapsed * 1.3 + ph * 2.1) * 0.16;
      arr[i * 3 + 2] = Math.sin(ang) * r;
    }
    if (this.moteCount > 0) this.moteAttr.needsUpdate = true;
  }

  dispose(): void {
    this.haloMat.dispose();
    this.midMat.dispose();
    this.coreMat.dispose();
    this.moteMat.dispose();
    this.moteGeo.dispose();
    this.hitGeo.dispose();
    this.hitMat.dispose();
    // Sprites are NOT disposed of via geometry: three shares one internal
    // sprite geometry globally. The shared radial glow texture is
    // library-owned and intentionally kept alive.
  }
}
