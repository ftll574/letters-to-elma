import * as THREE from 'three';
import type { ChapterEnv, EnvFrameContext } from './types';

/**
 * Registry + lifecycle for chapter environments (implemented by scene-artist
 * under src/world/**). Transitions are orchestrated by main.ts:
 * fade out → switchTo() → rig.setPath(env.cameraPath) → fade in.
 */
export class SceneManager {
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private registry = new Map<string, ChapterEnv>();
  private activeEnv: ChapterEnv | null = null;
  private activeGroup: THREE.Group | null = null;
  /** Reused every frame — keeps steady-state allocation at zero. */
  private readonly frameCtx: EnvFrameContext;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.camera = camera;
    this.frameCtx = {
      group: new THREE.Group(),
      scene,
      camera,
      dt: 0,
      elapsed: 0,
    };
  }

  registerEnv(env: ChapterEnv): void {
    this.registry.set(env.key, env);
  }

  has(key: string): boolean {
    return this.registry.has(key);
  }

  get active(): ChapterEnv | null {
    return this.activeEnv;
  }

  get activeKey(): string | null {
    return this.activeEnv !== null ? this.activeEnv.key : null;
  }

  /** Tear down the previous env and build `key`. Returns false if unknown. */
  switchTo(key: string): boolean {
    const next = this.registry.get(key);
    if (!next) return false;
    this.teardown();
    const group = new THREE.Group();
    next.build({ group, scene: this.scene, camera: this.camera });
    this.scene.add(group);
    this.activeEnv = next;
    this.activeGroup = group;
    return true;
  }

  /** Route per-frame dt to the active env's optional update (zero-alloc). */
  update(dt: number, elapsed: number): void {
    const env = this.activeEnv;
    const group = this.activeGroup;
    if (!env || !group || !env.update) return;
    this.frameCtx.group = group;
    this.frameCtx.dt = dt;
    this.frameCtx.elapsed = elapsed;
    env.update(this.frameCtx);
  }

  private teardown(): void {
    const env = this.activeEnv;
    const group = this.activeGroup;
    if (!env || !group) return;
    env.destroy({ group, scene: this.scene, camera: this.camera });
    this.scene.remove(group);
    this.activeEnv = null;
    this.activeGroup = null;
  }
}
