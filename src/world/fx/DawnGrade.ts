/**
 * src/world/fx/DawnGrade.ts — theme-agnostic dawn-transition helper.
 *
 * Generalizes SnowfieldDiorama.setDawnBlend (story.md §4 motif `dawn`) so
 * ANY diorama can blend its night palette toward a dawn palette with one
 * allocation-free apply(t) call:
 *  - snowfield keeps its soft pre-dawn rose (his finale, §9 "existing cues");
 *  - rainfield adopts the 夜紛い burning-horizon grade from
 *    ColorScript.getDawnPalette() (her platform-at-dawn finale, §9).
 *
 * Night-side values are snapshotted FROM THE LIVE UNIFORMS at construction,
 * so upstream palette regrades never require touching call sites.
 */

import * as THREE from 'three';
import type { SkyGradient } from './SkyGradient';
import type { Starfield } from './Starfield';
import type { WaterPlane } from './WaterPlane';

type Uniforms = { [name: string]: THREE.IUniform };

/** Which prims the dawn grade may drive; every target is optional. */
export interface DawnGradeTargets {
  /** Lerps uTop / uHorizon / uGlowColor / uStrength on the sky dome. */
  sky?: SkyGradient;
  /** Dims uBrightness toward `starFloor` as the sky brightens. */
  stars?: Starfield;
  /** Mirrors the blended ramp into uSkyTop / uSkyHorizon reflections. */
  water?: WaterPlane;
}

/** The dawn-side sky colors (THREE.ColorRepresentation accepted). */
export interface DawnGradeColors {
  top: THREE.ColorRepresentation;
  horizon: THREE.ColorRepresentation;
  glow: THREE.ColorRepresentation;
}

export interface DawnGradeParams {
  targets: DawnGradeTargets;
  dawn: DawnGradeColors;
  /** Extra glow strength added at t=1 (snowfield baseline: 0.2). */
  glowStrengthRise?: number;
  /**
   * ABSOLUTE star brightness at t=1 (snowfield baseline: 0.22). Formula is
   * base*(1-k)+starFloor*k, matching the original setDawnBlend exactly.
   */
  starFloor?: number;
}

export class DawnGrade {
  private readonly skyU: Uniforms | null;
  private readonly starU: Uniforms | null;
  private readonly waterU: Uniforms | null;

  // Night side (snapshotted at construction).
  private nightTop: THREE.Color;
  private nightHorizon: THREE.Color;
  private nightGlow: THREE.Color;
  private nightStrength: number;
  private starBase: number;

  // Dawn side.
  private readonly dawnTop: THREE.Color;
  private readonly dawnHorizon: THREE.Color;
  private readonly dawnGlow: THREE.Color;
  private readonly strengthRise: number;
  private readonly starFloor: number;

  constructor(params: DawnGradeParams) {
    const t = params.targets;
    this.dawnTop = new THREE.Color(params.dawn.top);
    this.dawnHorizon = new THREE.Color(params.dawn.horizon);
    this.dawnGlow = new THREE.Color(params.dawn.glow);
    this.strengthRise = params.glowStrengthRise ?? 0.2;
    this.starFloor = params.starFloor ?? 0.22;

    let nightTop = new THREE.Color(0, 0, 0);
    let nightHorizon = new THREE.Color(0, 0, 0);
    let nightGlow = new THREE.Color(0, 0, 0);
    let strength = 0;
    let starBase = 0;

    if (t.sky) {
      const su = t.sky.object.material.uniforms as Uniforms;
      this.skyU = su;
      nightTop = (su['uTop'].value as THREE.Color).clone();
      nightHorizon = (su['uHorizon'].value as THREE.Color).clone();
      nightGlow = (su['uGlowColor'].value as THREE.Color).clone();
      strength = su['uStrength'].value as number;
    } else {
      this.skyU = null;
    }

    if (t.water) {
      const wu = t.water.object.material.uniforms as Uniforms;
      this.waterU = wu;
      if (!t.sky) {
        // No sky dome to snapshot from — mirror colors ARE the night ramp.
        nightTop = (wu['uSkyTop'].value as THREE.Color).clone();
        nightHorizon = (wu['uSkyHorizon'].value as THREE.Color).clone();
      }
    } else {
      this.waterU = null;
    }

    if (t.stars) {
      const stU = t.stars.object.material.uniforms as Uniforms;
      this.starU = stU;
      starBase = stU['uBrightness'].value as number;
    } else {
      this.starU = null;
    }

    this.nightTop = nightTop;
    this.nightHorizon = nightHorizon;
    this.nightGlow = nightGlow;
    this.nightStrength = strength;
    this.starBase = starBase;
  }

  /**
   * Blend toward dawn. t: 0 = full night snapshot (default), 1 = full dawn.
   * Clamped and allocation-free — every write lands in a live uniform Color,
   * so this is safe to call every frame from a tween.
   */
  apply(t: number): void {
    const k = Math.min(1, Math.max(0, t));
    const su = this.skyU;
    if (su) {
      (su['uTop'].value as THREE.Color).lerpColors(this.nightTop, this.dawnTop, k);
      (su['uHorizon'].value as THREE.Color).lerpColors(
        this.nightHorizon,
        this.dawnHorizon,
        k,
      );
      (su['uGlowColor'].value as THREE.Color).lerpColors(this.nightGlow, this.dawnGlow, k);
      su['uStrength'].value = this.nightStrength + this.strengthRise * k;
    }
    const stU = this.starU;
    if (stU) {
      stU['uBrightness'].value = this.starBase * (1 - k) + this.starFloor * k;
    }
    const wu = this.waterU;
    if (wu) {
      (wu['uSkyTop'].value as THREE.Color).lerpColors(this.nightTop, this.dawnTop, k);
      (wu['uSkyHorizon'].value as THREE.Color).lerpColors(
        this.nightHorizon,
        this.dawnHorizon,
        k,
      );
    }
  }
}
