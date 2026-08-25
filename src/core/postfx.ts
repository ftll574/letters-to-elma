import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  FILM_GRADE_SHADER,
  resolveFilmGradeParams,
  type FilmGradeParams,
} from '../world/fx/FilmGrade';
import type { ArtQualityFlags } from '../world/fx/QualityFlags';

/**
 * Post chain: RenderPass → UnrealBloom (HALF drawing-buffer resolution,
 * qa-plan §3) → MV film grade (vignette + grain + chromatic bleed + dusk
 * shadow lift, art-pipeline-v2) → OutputPass (sRGB / tone mapping).
 *
 * Grade uniforms are driven from a mutable base-params record:
 *  - setGrade() rewrites the base (per-chapter art direction hooks).
 *  - applyQuality(artQuality) multiplies the base by the feature toggles
 *    (off ⇒ zeroed uniform, no shader recompiles).
 */
export class PostFX {
  readonly composer: EffectComposer;

  private renderPass: RenderPass;
  private bloomPass: UnrealBloomPass;
  private gradePass: ShaderPass;
  private gradeBase: ReturnType<typeof resolveFilmGradeParams>;
  private gradeTime = 0;
  private grainFrozen = false;
  private flags: Partial<ArtQualityFlags> = {};

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    grade?: Partial<FilmGradeParams>,
  ) {
    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    const size = renderer.getSize(new THREE.Vector2());
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.x * 0.5), Math.max(1, size.y * 0.5)),
      0.55, // strength
      0.45, // radius
      0.72, // threshold
    );
    this.composer.addPass(this.bloomPass);

    this.gradeBase = resolveFilmGradeParams(grade);
    this.gradePass = new ShaderPass(FILM_GRADE_SHADER);
    this.writeGradeUniforms();
    this.composer.addPass(this.gradePass);
    this.composer.addPass(new OutputPass());

    this.setSize(size.x, size.y);
  }

  /** Point the render pass at the current scene (constant across chapters). */
  setScene(scene: THREE.Scene): void {
    this.renderPass.scene = scene;
  }

  /** Per-chapter art direction from the ColorScript palette table. */
  setBloom(strength: number, radius: number, threshold: number): void {
    this.bloomPass.strength = strength;
    this.bloomPass.radius = radius;
    this.bloomPass.threshold = threshold;
  }

  /** Rewrite the film-grade base params (art direction / live tuning). */
  setGrade(params: Partial<FilmGradeParams>): void {
    if (params.vignette !== undefined) this.gradeBase.vignette = params.vignette;
    if (params.grain !== undefined) this.gradeBase.grain = params.grain;
    if (params.chroma !== undefined) this.gradeBase.chroma = params.chroma;
    if (params.shadowLiftColor !== undefined) {
      this.gradeBase.liftColor.set(params.shadowLiftColor);
    }
    if (params.shadowLift !== undefined) this.gradeBase.liftAmt = params.shadowLift;
    this.writeGradeUniforms();
  }

  /**
   * Gate grade components by feature flags (artQuality). Off components
   * collapse to zeroed uniforms — no recompiles; on components restore
   * their current base values.
   */
  applyQuality(flags: Partial<ArtQualityFlags>): void {
    this.flags = { ...this.flags, ...flags };
    this.writeGradeUniforms();
  }

  private writeGradeUniforms(): void {
    const u = this.gradePass.uniforms as Record<string, THREE.IUniform>;
    const f = this.flags;
    u['uVignette'].value = (f.vignette ?? true) ? this.gradeBase.vignette : 0;
    u['uGrain'].value = (f.filmGrain ?? true) ? this.gradeBase.grain : 0;
    u['uChroma'].value = (f.chromaBleed ?? true) ? this.gradeBase.chroma : 0;
    (u['uLiftColor'].value as THREE.Color).copy(this.gradeBase.liftColor);
    u['uLiftAmt'].value = this.gradeBase.liftAmt;
  }

  /**
   * Resize the whole chain, then re-clamp bloom to half resolution —
   * composer.setSize() resets passes to full size, so bloom is re-set last.
   */
  setSize(width: number, height: number): void {
    this.composer.setSize(width, height);
    const bw = Math.max(1, Math.floor(width * 0.5));
    const bh = Math.max(1, Math.floor(height * 0.5));
    this.bloomPass.setSize(bw, bh);
  }

  setReducedMotion(reduced: boolean): void {
    this.grainFrozen = reduced;
  }

  render(dt: number): void {
    if (!this.grainFrozen) this.gradeTime += dt;
    this.gradePass.uniforms['uTime'].value = this.gradeTime;
    this.composer.render();
  }
}
