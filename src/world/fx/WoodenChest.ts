/**
 * WoodenChest.ts — the finale memory chest, fully procedural (boxes only).
 *
 * Hinged lid animates around a pivot group placed on the back-top edge; a
 * warm PointLight inside ramps up with the opening angle and "breathes"
 * subtly once open. Interior carries an emissive floor plane plus a few
 * stacked paper bundles (the letters).
 *
 * Interaction contract:
 *   - If params.interactId is set, chest.object.userData.interactId === it
 *     (raycast the group recursively and climb parents, same as LanternPoint).
 *
 * Contract:
 *  - update(dt): damps lid angle toward target, drives interior light.
 *    Allocation-free.
 *  - Materials are MeshStandardMaterial (respond to scene lights) with a
 *    low emissive self-fill so the chest never goes pitch black.
 */
import * as THREE from 'three';
import { mulberry32 } from './shared';

export interface WoodenChestParams {
  /** Main wood colour. Default '#6b4a2f'. */
  woodColor?: THREE.ColorRepresentation;
  /** Corner-post / trim wood colour. Default '#4a3018'. */
  trimColor?: THREE.ColorRepresentation;
  /** Iron band colour. Default '#2b2f36'. */
  bandColor?: THREE.ColorRepresentation;
  /** Interior glow colour. Default '#ffcf8a'. */
  interiorGlow?: THREE.ColorRepresentation;
  /** Letter-paper colour. Default '#e8dcc0'. */
  paperColor?: THREE.ColorRepresentation;
  /** Interior light peak intensity. Default 2.4. */
  lightIntensity?: number;
  /** Interior light range. Default 7. */
  lightDistance?: number;
  /** Fully-open lid angle in degrees. Default 105. */
  lidMaxAngleDeg?: number;
  /** Lid smoothing speed. Default 3.2. */
  openSpeed?: number;
  /** Raycast identifier written to object.userData.interactId. */
  interactId?: string;
  /** Uniform scale. Default 1. */
  scale?: number;
}

export class WoodenChest {
  readonly object: THREE.Group;

  private readonly lidPivot: THREE.Group;
  private readonly light: THREE.PointLight;
  private readonly maxAngle: number;
  private readonly openSpeed: number;
  private readonly lightIntensity: number;

  private openedTarget = 0;
  private openedRatio = 0;
  private elapsed = 0;

  private readonly disposables: Array<THREE.BufferGeometry | THREE.Material> = [];

  constructor(params: WoodenChestParams = {}) {
    const rng = mulberry32(57);
    const track = <T extends THREE.BufferGeometry | THREE.Material>(x: T): T => {
      this.disposables.push(x);
      return x;
    };

    const woodMat = track(new THREE.MeshStandardMaterial({
      color: params.woodColor ?? '#6b4a2f',
      roughness: 0.82,
      metalness: 0.05,
      emissive: new THREE.Color(params.woodColor ?? '#6b4a2f').multiplyScalar(0.18),
    }));
    const trimMat = track(new THREE.MeshStandardMaterial({
      color: params.trimColor ?? '#4a3018',
      roughness: 0.85,
      metalness: 0.04,
    }));
    const bandMat = track(new THREE.MeshStandardMaterial({
      color: params.bandColor ?? '#2b2f36',
      roughness: 0.45,
      metalness: 0.65,
    }));
    const glowMat = track(new THREE.MeshBasicMaterial({
      color: new THREE.Color(params.interiorGlow ?? '#ffcf8a').multiplyScalar(1.5),
    }));
    const paperMat = track(new THREE.MeshBasicMaterial({
      color: new THREE.Color(params.paperColor ?? '#e8dcc0').multiplyScalar(0.95),
    }));

    const box = (w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh => {
      const geo = track(new THREE.BoxGeometry(w, h, d));
      return new THREE.Mesh(geo, mat);
    };

    this.maxAngle = THREE.MathUtils.degToRad(params.lidMaxAngleDeg ?? 105);
    this.openSpeed = params.openSpeed ?? 3.2;
    this.lightIntensity = params.lightIntensity ?? 2.4;

    const root = new THREE.Group();

    // Chest base.
    const body = box(1, 0.5, 0.62, woodMat);
    body.position.y = 0.25;
    root.add(body);

    // Corner posts.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = box(0.07, 0.54, 0.07, trimMat);
        post.position.set(sx * 0.465, 0.27, sz * 0.28);
        root.add(post);
      }
    }

    // Front iron straps + lock plate.
    for (const sx of [-1, 1]) {
      const strap = box(0.09, 0.5, 0.025, bandMat);
      strap.position.set(sx * 0.3, 0.25, 0.315);
      root.add(strap);
    }
    const lockPlate = box(0.12, 0.16, 0.03, bandMat);
    lockPlate.position.set(0, 0.4, 0.322);
    root.add(lockPlate);

    // Interior glow floor + letter papers.
    const glowGeo = track(new THREE.PlaneGeometry(0.9, 0.5));
    const glowFloor = new THREE.Mesh(glowGeo, glowMat);
    glowFloor.rotation.x = -Math.PI / 2;
    glowFloor.position.y = 0.302;
    root.add(glowFloor);

    const paperGeo = track(new THREE.BoxGeometry(0.5, 0.014, 0.34));
    for (let i = 0; i < 3; i++) {
      const paper = new THREE.Mesh(paperGeo, paperMat);
      paper.position.y = 0.308 + i * 0.016;
      paper.rotation.y = (rng() - 0.5) * 0.5;
      root.add(paper);
    }

    // Lid assembly pivoting on the back-top edge.
    this.lidPivot = new THREE.Group();
    this.lidPivot.position.set(0, 0.52, -0.31);

    const lid = box(1.04, 0.1, 0.66, woodMat);
    lid.position.set(0, 0.05, 0.33);
    this.lidPivot.add(lid);

    for (const sx of [-1, 1]) {
      const lidStrap = box(0.09, 0.022, 0.66, bandMat);
      lidStrap.position.set(sx * 0.3, 0.106, 0.33);
      this.lidPivot.add(lidStrap);
    }
    const hasp = box(0.1, 0.06, 0.03, bandMat);
    hasp.position.set(0, 0.02, 0.672);
    this.lidPivot.add(hasp);

    root.add(this.lidPivot);

    // Warm interior light (breathes while open).
    this.light = new THREE.PointLight(
      new THREE.Color(params.interiorGlow ?? '#ffcf8a'),
      0,
      params.lightDistance ?? 7,
      2,
    );
    this.light.position.set(0, 0.62, 0.05);
    root.add(this.light);

    if (params.interactId !== undefined) root.userData.interactId = params.interactId;
    root.scale.setScalar(params.scale ?? 1);

    this.object = root;
  }

  /** Raycast anchor convenience accessor. */
  get anchor(): THREE.Object3D {
    return this.object;
  }

  get isOpened(): boolean {
    return this.openedTarget > 0.5;
  }

  get openedAmount(): number {
    return this.openedRatio;
  }

  setOpened(open: boolean): void {
    this.openedTarget = open ? 1 : 0;
  }

  toggle(): void {
    this.openedTarget = this.openedTarget > 0.5 ? 0 : 1;
  }

  update(dt: number): void {
    this.elapsed += dt;
    this.openedRatio = THREE.MathUtils.damp(
      this.openedRatio,
      this.openedTarget,
      this.openSpeed,
      dt,
    );
    this.lidPivot.rotation.x = -this.openedRatio * this.maxAngle;
    const breathe = 0.88 + 0.12 * Math.sin(this.elapsed * 2.1);
    this.light.intensity =
      this.lightIntensity * Math.pow(this.openedRatio, 1.4) * breathe;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
