# Art Pipeline v2 — MV-style rendering upgrade

Theme-agnostic, parameterized rendering overhaul for the Yorushika-MV look: cel/toon ramp shading,
ink outlines, painted sky/cloud layers, and a stronger film grade. Built under `src/world/fx/`,
fully toggleable via quality flags, and compatible with the existing constraints:

- **Unlit chapters**: props use `MeshBasicMaterial` with no lights in the scene. Cel shading is a
  **custom unlit ramp ShaderMaterial** (see [Rationale](#rationale-custom-ramp-vs-meshtoonmaterial)).
- **FXPrimitive contract** (`src/world/fx/shared.ts`): `readonly object`, `update(dt)` allocation-free
  with `dt <= 0.1`, `dispose()`.
- **DPR ≤ 2 budget**: nothing here raises the pixel ratio; the whole chain fits one 60 Hz frame with
  large margin (measured, below).
- **Camera-follow convention**: `PaintedCloudLayer.followTarget: THREE.Object3D | null = null` —
  `main.ts` DioramaEnv auto-wires any null `followTarget` to the camera, like `Rainfall`.

## Module map

| File | Exports |
| --- | --- |
| `src/world/fx/QualityFlags.ts` | `ArtQualityFlags`, `ArtQualityPreset`, `QUALITY_PRESETS`, `artQuality`, `setArtQuality()` |
| `src/world/fx/CelShade.ts` | `applyCelShade()`, `createCelMaterial()`, `isEmissiveLike()`, `CelRampParams`, `CelShadeOptions`, `CelShadeHandle` |
| `src/world/fx/InkOutline.ts` | `addInkOutline()`, `InkOutlineParams`, `InkOutlineHandle` |
| `src/world/fx/PaintedClouds.ts` | `PaintedCloudLayer`, `PaintedCloudLayerParams` |
| `src/world/fx/FilmGrade.ts` | `FILM_GRADE_SHADER`, `resolveFilmGradeParams()`, `FilmGradeParams` |
| `src/world/fx/DawnGrade.ts` | `DawnGrade`, `DawnGradeParams`, `DawnGradeTargets`, `DawnGradeColors` |
| `src/core/postfx.ts` | upgraded `PostFX` (grade pass v2 + quality wiring) |

All re-exported from the `src/world/fx/index.ts` barrel.

## Quality flags & presets (`QualityFlags.ts`)

```ts
interface ArtQualityFlags {
  celShading: boolean;   // applyCelShade() converts props/terrain
  outlines: boolean;     // addInkOutline() adds inverted-hull shells
  paintedSky: boolean;   // PaintedCloudLayer renders its cards
  filmGrain: boolean;    // grade-pass grain overlay
  vignette: boolean;     // grade-pass vignette
  chromaBleed: boolean;  // grade-pass radial chromatic fringe
}
type ArtQualityPreset = 'high' | 'medium' | 'low';
```

Presets (frozen):

| Preset | celShading | outlines | paintedSky | filmGrain | vignette | chromaBleed |
| --- | --- | --- | --- | --- | --- | --- |
| `high` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `medium` | ✓ | ✗ | ✓ | ✓ | ✓ | ✗ |
| `low` | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |

`artQuality` is the mutable global flag board (all `true` by default; never freeze — tests flip it).
`setArtQuality(preset, overrides?)` overwrites the board with a preset, applies partial overrides,
and returns the same object reference.

**Gating model**: `celShading` / `outlines` / `paintedSky` are consulted at **build time** (flipping
them takes effect on the next diorama rebuild — chapters rebuild every switch, so this is
effectively instant and avoids caching original materials). The grade components are
**runtime-toggleable** via `PostFX.applyQuality()` with zero shader recompiles.
`PaintedCloudLayer` additionally has a runtime `setEnabled(bool)`.

## Cel shading (`CelShade.ts`)

### `createCelMaterial(params?: CelRampParams): THREE.ShaderMaterial`

| Param | Default | Meaning |
| --- | --- | --- |
| `baseColor` | — (required) | Albedo; shadows are derived, not painted |
| `shadowTint` | `'#454168'` | Cool plum-navy the light color mixes toward in shadow bands |
| `lightDirection` | `[0.35, 0.55, -0.35]` | World-space key-light direction (normalized in shader) |
| `bands` | `3` (min 2) | Number of posterized light steps |
| `bandSoftness` | `0.06` | Smoothstep width at each band edge |
| `ambientFloor` | `0.32` | Minimum shadow brightness |
| `rimStrength` | `0` | View-space fresnel rim amount (0 = off) |
| `rimColor` | `'#ffe9c4'` | Rim tint (warm gold) |
| `rimSharp` | `2.6` | Rim falloff exponent |

Material is fog-aware (`UniformsLib.fog` merged, `fog: true`). Ramp math (fragment):
half-Lambert `nl`, posterize with `x = nl * (bands - 1)`,
`stepped = floor(x) + smoothstep(0.5 - uSoft, 0.5 + uSoft, fract(x))`, then
`col = mix(base * shadowTint, base, mix(ambientFloor, 1, q))`. The rim is dimmed inside shadow
(`0.35 + 0.65 * t`) so rims only read on lit silhouettes. Vertex shader defines `vNormalW`
(world) and `vNormalV` (view); keep the `mvPosition` variable name — `#include <fog_vertex>`
requires it.

### `applyCelShade(root: THREE.Object3D, opts?: CelShadeOptions): CelShadeHandle`

Converts **only opaque, non-HDR `MeshBasicMaterial` meshes** (the chapter-prop convention):
multi-material arrays are skipped, ink shells skipped, sources deduplicated by a `Map` so shared
materials convert once. Replaced originals are disposed immediately; converted meshes get
`userData.isCelShaded = true` (the outline pass reads this tag). Handle exposes
`materials`, `meshCount`, `dispose()`. Returns an `EMPTY_HANDLE` when `artQuality.celShading`
is off — call sites don't need their own branch.

**`InstancedMesh` is skipped by design**: the ramp vertex shader transforms raw `position` by
`modelMatrix` only (no `instanceMatrix`), so converting instances would collapse them onto one
mesh at the origin. Instanced foliage (`GrassInstances`, `PineInstances`) keeps its authored
base→tip painted gradient — which is the intended look anyway; cel bands read best on props and
architecture.

`CelShadeOptions` additionally accepts `rimColor?: THREE.ColorRepresentation` (default warm
paper-white `'#ffe9c4'`). Theme param for moonlit scenes: lake passes `'#cfe4ff'` and snowfield
`'#dff4ff'` so rims stay silver-blue ("moonlight is never warm"); dusk-gold chapters keep the
default or pass `'#ffd9a0'` / `'#ffdfae'`.

## Ink outlines (`InkOutline.ts`)

### `addInkOutline(root: THREE.Object3D, params?: InkOutlineParams): InkOutlineHandle`

Inverted-hull outlines: one **shared** `BackSide` `ShaderMaterial` per call (`fog: true`),
vertex pushes `position + normal * uThickness`. Defaults: `thickness 0.035`, `color '#14101f'`.

- Shells **share the source geometry** (no copies) and are children of the source mesh, so outline
  weight scales with prop scale automatically.
- `frustumCulled = false`; `userData.isInkShell = true`; source `renderOrder` copied.
- Skips non-meshes, existing shells, multi-material meshes, geometries without normals, and
  emissive-like materials (`isEmissiveLike`: HDR color, non-normal blending, transparent, or
  `opacity < 1` — glow sprites/water stay untouched).
- Skips `InstancedMesh` sources: a plain hull child ignores `instanceMatrix` and would render
  one misplaced copy at the origin instead of one outline per instance.
- Outlines both plain `MeshBasicMaterial` meshes and meshes tagged `isCelShaded` (other
  ShaderMaterials opt out — sky, water).

## Painted clouds (`PaintedClouds.ts`)

### `class PaintedCloudLayer implements FXPrimitive`

Canvas-texture cloud cards on a ring around the diorama — flat, posterized, Yorushika-MV style.

Key `PaintedCloudLayerParams` defaults: `count 10`, `bandCount 2`, `radius 300`,
`heightMin 90 / heightMax 170`, `bandHeightMin 26 / Max 48`, `scaleMin 46 / scaleMax 96`,
`bandStretch 4.5`, `color '#e8e4f2'`, `opacity [0.82, 0.6]` (per tier), `driftSpeed 0.006`,
`textureSize 256`, `puffs 7`, `alphaSteps 3`, `seed 7`.

- Texture: radial-gradient puffs on a 256² canvas + `'source-atop'` top-light gradient +
  **alpha posterization** (`round(a / 255 * levels) * floor(255 / levels)`) → hard stepped cloud
  edges. One-time build cost ≈ **152 ms** (measured) — construct during loading, not mid-chapter.
- Cards: shared `PlaneGeometry(1,1)`, per-tier materials (`transparent`, `depthWrite: false`,
  `fog: false`, `renderOrder -80` — after the sky dome's `-100`), oriented toward a center-ish
  point so they read as distant banks.
- Motion: `driftGroup.rotation.y += dt * driftSpeed` (allocation-free).
- Follow: `followTarget` XZ copy through a scratch vector; leave `null` and let DioramaEnv wire it.
- Runtime `setEnabled(false)` hides cards without disposal; `dispose()` walks the tree.

## Film grade (`FilmGrade.ts` + `PostFX`)

`FILM_GRADE_SHADER` upgrades the old vignette+grain pass:

- **Chromatic bleed**: radial R/B fringe, `off = centered * r2 * uChroma * 2.0`; default
  `uChroma 0.006` ≈ 2–3 px at 1080p corners. 3 texture taps (was 1), ~25 ALU ops.
- **Dusk shadow lift** (Yorushika signature): darkest tail of the histogram lifts toward
  blue-violet `uLiftColor '#1b2140' * uLiftAmt 0.055` — blacks read as "night air".
  Weight: `(1 - smoothstep(0.0, 0.55, luminance))`. Always-on micro-cost; `shadowLift: 0` disables.
- Vignette curve unchanged from v1 (`smoothstep(0.35, 0.85)`, default `0.42`); grain hash unchanged
  (`hash(vUv + fract(uTime) * 0.37)`, default amplitude `0.05`), still frozen by reduced-motion.

```ts
interface FilmGradeParams {
  vignette?: number;        // default 0.42
  grain?: number;           // default 0.05
  chroma?: number;          // default 0.006
  shadowLiftColor?: THREE.ColorRepresentation; // default '#1b2140'
  shadowLift?: number;      // default 0.055 (0 disables)
}
resolveFilmGradeParams(partial?) -> { vignette, grain, chroma, liftColor: THREE.Color, liftAmt }
```

### `PostFX` changes (`src/core/postfx.ts`)

- Constructor gains an optional 4th arg: `new PostFX(renderer, scene, camera, grade?: Partial<FilmGradeParams>)`.
- Chain: RenderPass → UnrealBloom (half res, 0.55/0.45/0.72) → **FilmGrade v2** → OutputPass
  (`three/examples/jsm/postprocessing/OutputPass.js`). Bloom setters, `setScene`, `setSize`,
  reduced-motion time-freeze, `render(dt)` preserved exactly.
- `setGrade(partial: Partial<FilmGradeParams>)`: rewrite the grade base at runtime.
- `applyQuality(flags: Partial<ArtQualityFlags>)`: merge into the current flags and rewrite the
  grade uniforms — disabled components collapse to **zeroed uniforms**, no shader recompiles
  (`filmGrain:false → uGrain 0`, `chromaBleed:false → uChroma 0`, etc.). Call once after
  construction and again whenever flags change.

## Integration recipe

Order matters: cel first, then outlines (outline reads the `isCelShaded` tag), both after the
subtree is assembled and before it enters the scene graph.

```ts
import {
  applyCelShade, addInkOutline, PaintedCloudLayer, artQuality,
} from './world/fx';

// 1. Build the diorama subtree as today (MeshBasicMaterial props).
// 2. Retrofit MV style while it is still detached:
const cel = applyCelShade(subtree, { lightDirection: [0.4, 0.55, -0.2], shadowTint: '#454a68' });
const ink = addInkOutline(subtree, { thickness: 0.04 });
scene.add(subtree);

// 3. Clouds (construct only when artQuality.paintedSky; ~150 ms one-time texture build):
const clouds = new PaintedCloudLayer({ radius: 300 });
clouds.followTarget = null;            // DioramaEnv auto-wires ctx.camera
scene.add(clouds.object);
// per frame: clouds.update(dt); on teardown: clouds.dispose();

// 4. Grade + quality wiring:
const postfx = new PostFX(renderer, scene, camera);
postfx.applyQuality({ ...artQuality }); // re-call when flags change

// Teardown: cel.dispose(); ink.dispose();
```

## Chapter wiring (shipped)

The six story chapters get all of this **automatically**: `createDiorama()` in
`src/world/chapters/index.ts` runs `withArtV2(diorama, envKey)` on every freshly built diorama —
cel → outlines → clouds, in that order, while the subtree is still detached. Per-chapter tuning
lives in one place, the frozen `ART_V2` table (same file), keyed by palette family:

| envKey | shadow tint | rim | clouds |
| --- | --- | --- | --- |
| rainfield | `#3a4a68` cold indigo | 0.22 warm gold (the promise) | — (Rainfall owns the sky) |
| meadow | `#454168` plum-navy | 0.35 gold | `{radius 340, count 10, seed 7}` |
| auroraforest | `#16283c` blue-green | 0.18 aurora-tint `#a8ffd8` | — (canopy) |
| lake | `#26204e` deep violet | 0.30 silver-blue `#cfe4ff` | null (mirror calm) |
| harbor | `#39456a` indigo | 0.42 lantern gold | `{radius 360, count 12, color #f2ead8}` |
| snowfield | `#33436a` navy-indigo | 0.32 moon silver `#dff4ff` | null (Starfield owns the sky) |

Light directions mirror each palette's `sky.glowDirection`. Handles/primitives are tracked via
`DioramaBase.trackHandle()` / `.adopt()` (public external-composition delegators added for the
factory). New chapters: just add a case + an `ART_V2` entry; no fx code changes.

Graveyard vocabulary (bible §9 R-E1): `makeBouquet(scale?)` + `makeCandles(count?)`
(`props.ts`) sit beside the chapel door in auroraforest for her 7/22 widow-grave beat —
Gotland rose reds + immaculate white blossoms over a kraft cone, votive candles on a dark
tray with HDR warm flames (×2.6, matching the chapel lamp; `isEmissiveLike` skips HDR mats,
so the flames stay luminous through cel conversion). Opaque mats convert through ART_V2
automatically. No dedicated anchor slots — confirmed by story-weaver: all canon beats ride
the frozen 25 v1 point ids, and the graveyard beat reads through existing ch2 points.
Amy's route reuses the scene for the eave rain-shelter memory without naming the church;
geography is unchanged.

## Finale dawn hook (`DawnGrade.ts`)

`getDawnPalette()` / `DAWN_PALETTE` (`ColorScript.ts`, exported through the fx barrel) hold the
夜紛い finale grade — violet-indigo bleeding into ember-gold with no clean horizon, snowfield
water/sparkle cues ported (story-bible-v2 §4.3/§9 FINALE STAGING). Deliberately **not** an
`EnvKey`: t7's credits choreography blends it via `applyEnvironment(scene, getDawnPalette())`
plus `postfx.setBloom(...)` from its bloom fields, without touching SceneManager registration.

The blend itself is generalized into `src/world/fx/DawnGrade.ts` (mechanism extracted from
`SnowfieldDiorama.setDawnBlend`, one shared code path):

- `new DawnGrade({ targets: { sky?, stars?, water? }, dawn: { top, horizon, glow },
  glowStrengthRise? = 0.2, starFloor? = 0.22 })` — snapshots the night ramp **from the live
  uniforms** at construction, so upstream palette regrades never require call-site changes.
  Every target is optional; a water-only adoption snapshots its own mirror colors as night.
- `apply(t)` — clamped and allocation-free: lerps sky `uTop / uHorizon / uGlowColor`,
  adds `glowStrengthRise * k` to `uStrength`, dims star `uBrightness` as
  `base*(1-k) + starFloor*k` (starFloor is an ABSOLUTE brightness), and mirrors the blended
  colors into water `uSkyTop / uSkyHorizon`. Safe to tween every frame.

Adoptions:

| diorama | dawn side | notes |
| --- | --- | --- |
| `SnowfieldDiorama` | original soft pre-dawn rose `{top #3a4a6e, horizon #e8b8a0, glow #ffd9b0}`, rise 0.2, floor 0.22 | his finale keeps its shipped cues (§9); `setDawnBlend(t)` delegates to DawnGrade — behavior identical |
| `RainfieldDiorama` | `getDawnPalette().sky` → `{top #181430, horizon #c96a4a, glow #ffb27a}`, rise 0.25, floor 0.1 | her platform-at-dawn abstraction wears 夜紛い (§9); main.ts duck-types `setDawnBlend`, so the existing build-reset + finale tween wire it up with zero integration changes |

Scene fog/bloom stay external in both cases: ease fog toward `'#a99ba8'` (snowfield) or
`'#6f6386'` (= `DAWN_PALETTE.fog.color`, rainfield) alongside t.

### Finale cue handlers (`finaleCues`)

Both finale stages expose their cue surfaces as a wiring-time table shaped for
`FinaleDirector.register(id, apply)` (`src/gameplay/finale.ts` — source of truth for ids;
mirrored as `FinaleCueKey` / `FinaleCueTable` in `src/world/chapters/types.ts`):

```ts
// right after the chapter env builds:
for (const [id, apply] of Object.entries(env.finaleCues)) {
  if (apply) director.register(id as FinaleCueId, apply);
}
```

| diorama | cues exposed | notes |
| --- | --- | --- |
| `SnowfieldDiorama` | all four | `'snowfall-fade'` handler INVERTS k — full snow at cue start, stopped at k=1 — matching v1 `SNOW_FADE` semantics |
| `RainfieldDiorama` | `envelope-reveal`, `envelope-lines`, `dawn-blend` | her own envelope constellation over the south sky `(0, 78, -268)` scale 56, starts HIDDEN; `dawn-blend` drives the DawnGrade 夜紛い grade |

Handlers are closures over THAT build's live primitives (envelope setters, `DawnGrade`),
so register per-build right after construction — a rebuilt env must re-register, and
re-registration simply replaces the previous closure. `FINALE_CUE_SCRIPTS.elma` lists
exactly the three rainfield cues; anything unregistered is skipped with a `[finale]` warn.

## Measured cost

Throwaway esbuild harness (mini diorama: displaced ground + 90 unique-material props + merged
40-box strip + SkyGradient + real PostFX, no lights, orbiting camera; 30 warmup + 150 measured
frames; `renderer.info.autoReset=false` with manual reset so **all** composer passes are counted).
RTX 3090, headless Chrome ANGLE D3D11, 1280×800 CSS. Harness deleted after measuring;
screenshots kept in `.art-shots/`.

At `dprMul 2` (2528×1410 backbuffer):

| Mode | Flags on | CPU ms/frame | Draw calls | Triangles | Programs | Build (one-time) |
| --- | --- | --- | --- | --- | --- | --- |
| base | none | 1.03 | 93 | 7 789 | 12 | — |
| cel | cel | 0.91 | 93 (+0) | 7 789 | 12 | cel 2.4 ms |
| outline | outlines | ~1.0 | 184 (+91) | 14 611 | 12 | outline 1.6 ms |
| celoutline | cel+outlines | 1.47 | — | — | — | — |
| clouds | paintedSky | — | 105 (+12) | — | — | clouds 152.4 ms |
| grade | grain+vig+chroma | ≈ base | — | — | — | — |
| **full** | all (`high`) | **1.73** | **197** | **14 661** | 14 | 213.8 ms total |
| medium | cel+vignette+grain | 1.15 | — | — | — | — |

- `wallMs` was pinned at **17.71–17.77 ms in every run** — the vsync floor (~60 Hz headless rAF),
  including stress runs at dpr ×5 (6320×3525) and clamped ×6 (7584×4230 ≈ 32 MP). GPU cost could
  not be separated below the vsync cap: the whole pipeline fits one 60 Hz frame with huge margin at
  any tested resolution. The honest comparison is structural: **+104 draw calls and +0.7 ms
  CPU/frame for the complete look**, dominated by outline shells (+91 calls, ~1:1 with meshes).
- `cel` shows 92 materials for 92 meshes here only because the harness built a unique material per
  mesh; real chapters share materials, so conversion counts are far lower.
- `shaderErrors: []` in every run — all custom GLSL compiles clean.

## Rationale: custom ramp vs MeshToonMaterial

Chapters are **fully unlit** — no Ambient/Hemisphere lights, props are MeshBasicMaterial.
`MeshToonMaterial` renders black without scene lights, so adopting it would have forced adding
lights everywhere (perf + regression risk across six chapters) and its gradient-map ramp cannot
produce **tinted** shadows (shadow = darker albedo, never shifted toward plum-navy). The custom
unlit ramp needs no light uniforms (cheaper), keys off a parameterized direction instead of scene
state, and mixes toward `shadowTint` per band — the exact Yorushika dusk-shadow signature.

## Caveats

- Inverted-hull outlines show **corner gaps on hard-edge prisms** at large thickness; keep
  `thickness ≈ 0.03–0.05` world units.
- Outline weight scales with parent scale (shells are children) — intentional, but mind giant props.
- Cloud texture build is a one-time ~152 ms; gate construction on `artQuality.paintedSky` and do it
  during loading. Cards are `depthWrite:false` billboards — keep them above terrain band heights.
- `shadowLift` is part of the always-on grade (not a separate flag); disable via
  `postfx.setGrade({ shadowLift: 0 })`.
- Cel/outlines/paintedSky are build-time gated: flip `artQuality` before constructing a diorama.
- Emissive-like materials (HDR colors, transparency, additive blending) are intentionally untouched
  by cel and outline passes so glows, water, and FX layers keep their exact current look.
- Instanced foliage is intentionally untouched by both passes (see Cel/Outline sections): the
  vertex shaders have no `instanceMatrix` support and instanced blades already carry authored
  gradients. If a future scene needs cel-shaded instances, add instance-aware shaders as a NEW
  pass — do not remove these guards.
