# 《致艾爾瑪的信 Letters to Elma》 — Design Vision (v1)

Codename `elma-north` · Fan-made tribute · Non-commercial

## Pitch
A tranquil nocturnal WebGL journey. You are a small light — the messenger — traveling
through Swedish night landscapes to gather the memories Amy left behind:
photographs, poems, songs, letters — and carry them to the wooden chest meant for Elma.
Gameplay homage: messenger.abeto.co (Abeto) — "total tranquility with a subtle sense of oddness".
- Title-screen tagline (adopted for t9): 「把夜寫成一封信」 — story-weaver draft,
  captain-picked from 3 candidates; renders under the main title on the start
  overlay via UIController's zh-Hant strings module (not part of the frozen game-text scope).

## Source material (facts already confirmed)
- Yorushika 『エルマ』(Elma, Universal, 2019-08-28) — concept album, sequel to
  『だから僕は音楽を辞めた』(2019-04). Story by n-buna.
- Protagonist **Amy** travels Sweden (research verdict: no credible Denmark link; see
  Canon rulings §1 and docs/research-brief.md §3), records scenery (photos/poems/songs),
  writes letters to **Elma**; leaves a **wooden chest (木箱)** with photos, songs, letters
  from the last journey. Nordic pilgrimage sites exist for album artwork locations.
- ⚠ COPYRIGHT: NO lyric copying, NO real audio. All game text = original prose inspired by
  themes. Short JP title references OK. Disclaimer required in README + credits.

## Gameplay pillars
1. **Walk a path through night** — camera dollies along a spline; pointer adds parallax look;
   scroll/click advances; gentle auto-easing. No fail states, no timers.
2. **Discover glowing memory-lights** — approach → prompt appears → click/tap → letter card
   unfolds (paper-like overlay, serif type, slow fade). Each discovery lights a star in the HUD.
3. **Atmosphere over mechanics** — weather (rain→snow), aurora, fireflies, water reflections,
   generative ambient score that evolves per chapter.
4. **The chest finale** — last chapter: deliver gathered memories to the chest; constellation
   forms; closing letter. Credits + disclaimer.

## Chapters (draft — story-weaver refines after research)
| # | id | env | mood |
|---|----|-----|------|
| 0 | prologue | rainfield | rainy departure seen from a train window (車窓), grey-blue, quitting music |
| 1 | meadow | meadow | late-summer grass walk toward town (歩く), warm dusk edge |
| 2 | aurora | auroraforest | pine forest, green aurora ribbons, small forest-church silhouette at path's end (森の教会) |
| 3 | lake | lake | mirror lake town, stars doubled in water (湖の街) |
| 4 | harbor | harbor | Visby-inspired Baltic ring-wall port, colored facades, sea-gate tower, lighthouse |
| 5 | snowfield | snowfield | moonlit icy sea-shore, faint dawn, the wooden chest (海底、月明かり mood) |

## Canon rulings (captain, post-research v1)
1. Setting is SWEDEN-only (research-brief §3): Stockholm/Gamla Stan + Gotland (Visby, Snäckgärdsporten, Fårö coast). No credible Denmark link exists in any source — do not invent one silently. User will be told honestly in the final report.
2. Names 艾米(Amy)/艾爾瑪(Elma): permitted ONLY as letter signature/recipient (factual title references, like song titles) — never depicted as living characters in scenes. Credits reference albums factually.
3. Chapter subtitles may cite real song titles (e.g. 『雨晴るる』『ノーチラス』) — see research-brief §1 tracklist + §4 mood map for palettes.

## Tech stack (fixed)
Vite + TypeScript(strict) + three (npm). No physics/GSAP/binary assets — everything procedural.
Post: UnrealBloom + vignette + film grain via EffectComposer. Audio: WebAudio generative pads.
Save: localStorage. Mobile touch supported; reduced-motion fallback.

## Module ownership (do not edit others' files; coordinate via captain)
- core-engineer: src/core/**, src/main.ts wiring, index.html, package.json, vite/tsconfig,
  src/audio (or src/core/AudioEngine.ts), final integration.
- scene-artist: src/world/** (fx primitives + chapter dioramas), color/lighting.
- story-weaver: src/data/chapters.ts, docs/story.md, all displayed text.
- nordic-scholar: docs/research-brief.md.
- gatekeeper: docs/qa-plan.md, audits, release report. Captain: reviews, arbitration, final demo.

## Data contract — src/data/chapters.ts (story-weaver implements exactly this shape)
```ts
export interface MessagePointData {
  id: string;           // e.g. 'ch2-lantern-1'
  label: string;        // approach hint, zh-Hant, <=12 chars
  letterTitle: string;  // letter card heading
  letterBody: string[]; // 2–4 short paragraphs, original poetic prose, zh-Hant
  motif?: string;       // visual/audio cue key: 'rain'|'aurora'|'fireflies'|'sea'|'lake'|'snow'|'dawn'
}
export interface ChapterData {
  id: string; title: string; subtitle: string;   // subtitle may cite a JP song title
  envKey: 'rainfield'|'meadow'|'auroraforest'|'lake'|'harbor'|'snowfield';
  introLine: string;                              // fades in on chapter start
  points: MessagePointData[];                     // 3–5 per chapter
  outroText?: string;
}
export declare const CHAPTERS: ChapterData[];
export declare const FINALE_TEXT: string[];       // ending sequence lines
export declare const GAME_TITLE = '致艾爾瑪的信';
export declare const GAME_TITLE_EN = 'Letters to Elma';
```
Positions of message points inside each diorama are chosen at integration (core-engineer +
scene-artist); data file stays position-free.

## Definition of done
`npm run typecheck && npm run build` clean · all 6 chapters playable start→finale ·
60fps target on mid GPU (pixelRatio cap, instancing) · disclaimer visible · README accurate.
