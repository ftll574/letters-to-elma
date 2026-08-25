# Release Report — 《致艾爾瑪的信 Letters to Elma》 v1.0.0-rc1 (2026-08-24)

Owner: gatekeeper · Executed per docs/qa-plan.md v1.3 top-to-bottom · Audit basis: dist/assets/index-CnXdqUd_.js (657,428 B, 2026-08-24 05:32) served via `npm.cmd run preview` at http://localhost:4173

## 1. Verdict

**SHIP-WITH-NOTES.** Every gate executable in the QA lane passed: install/typecheck/preview exit 0, bundle 169.66 KB gzip (43% headroom vs the 300 KB investigate flag), zero-binary-assets, content QA C1–C5 clean (25 letter cards, disclaimers in both required locations, zero lyric material by construction), and the entire performance-budget surface that can be verified statically **passed in code**: zero-allocation hot paths across all 17 update/tick bodies, DPR cap 2 propagated to all FX systems, half-res bloom with correct resize re-clamp, disciplined teardown. The production build itself was produced and verified in the captain's unrestricted lane (exit 0) because the DSH sandbox deterministically kills Vite's resolver probe (`[commonjs--resolver] spawn EPERM`) — an environment property, not an app defect. The notes: (a) interactive runtime verification (S1–S11 walkthroughs, FPS/soak numbers, exact draw-call counts via the shipped `window.__ELMA_DEBUG__` hook) requires a browser session the QA lane does not have — a 15-minute captain checklist with exact one-liners is in §8; (b) four small issues logged (one S3 touch-gesture nit, two S4 hygiene/docs nits, one S4 visual-tuning decision note), none blocking.

## 2. Build gate (§1)

| # | Command | Exit | Notes |
|---|---------|------|-------|
| B1 | `npm.cmd install --cache .npm-cache` | **0** | `up to date, audited 24 packages`, 0 vulnerabilities. Warning recorded: `esbuild@0.28.2` postinstall script not covered by allowScripts (benign here — binary already vendored). |
| B2 | `npm.cmd run typecheck` | **0** | Zero output. TS 5.9.3, `"strict": true` confirmed in tsconfig.json. |
| B3 | `npm.cmd run build` | **BLOCKED(environment)** | Start-Process denied in this session; plain piped invocation dies deterministically with `[commonjs--resolver] spawn EPERM` (optimizeSafeRealPathSync, vite config.js:2230 → windowsSafeRealPathSync) — the documented confinement boundary, never an app failure. **Authoritative build: captain's unrestricted lane, exit 0** (t9 report); core-engineer's lane rebuilt dist twice during the audit (05:24 `index-Bm3ny_nw.js` 640.42 KB → 05:32 `index-CnXdqUd_.js` 657,428 B), both exit 0. Audited artifact = 05:32 build. |
| B4 | `npm.cmd run preview` | **0** | Preview runs **directly** under confinement (preview mode skips the resolver probe). `GET /` → 200; `<title>致艾爾瑪的信 — Letters to Elma</title>`; served asset refs match current dist hashes exactly (SERVED_JS=index-CnXdqUd_.js, SERVED_CSS=index-YN6jQJy4.css). |

**Bundle:** main JS **657,428 B raw (642.02 KB) / 169.66 KB gzip** (measured via GZipStream on the exact artifact). Budget: raw = record-only band (~500–600 KB normal for three.js; we're marginally above after integrating six dioramas + narrative data + generative audio — expected); gzip 169.66 KB vs 300 KB flag → **PASS, 43% headroom**. Baseline drift: pre-integration 515.77 KB raw / 130.58 KB gzip → t9 central verify intermediate 566.53 kB raw / 145.59 kB gzip → final 657,428 B / 169.66 KB (+30% gzip total); growth is integration content (six dioramas, lantern memory layer, per-chapter palette bloom, narrative data, generative audio), not bloat (demo dataset confirmed tree-shaken, see C5).
**Assets:** exactly two — main JS + `index-YN6jQJy4.css` (7,063 B). Non-JS asset >500 KB rule: **PASS** (zero binary assets — fully procedural project).

## 3. Smoke test matrix (§2)

Setup status: B4 running (background pwsh job `pwsh-19` in QA lane). Browser automation unavailable in this lane — `browser_*` tooling loads but its bsk engine is not installed on this host (verified twice, definitive CLI-not-found error). Per qa-plan §0 protocol these rows are **BLOCKED(environment-agent)**, with code-level verification substituted where possible.

| # | Step | Result | Notes |
|---|------|--------|-------|
| S0 | Open / | **PARTIAL PASS** | HTTP-level: 200, `#loading` overlay + hint 正在點亮夜空…… + tagline 把夜寫成一封信 in served HTML; module script present. First-frame dismissal logic code-verified: overlay removed only after first rendered frame (main.ts:796–799, dismissLoadingOverlay :817–822). Visual timing → captain. |
| S1 | First interaction audio gate | **CODE PASS / runtime BLOCKED(agent)** | AudioContext creation gated behind `InputController.firstGesture` promise (input.ts:36–38, AudioEngine constructed with it main.ts:430); gesture marked by wheel/pointerdown/keydown. |
| S2 | Prologue walk | **BLOCKED(agent)** | Camera spline + easing code-verified (camerarig.ts); CHAPTER_PATHS.rainfield has 5 waypoints passing all 4 anchors. |
| S3 | Discover memory-lights | **BLOCKED(agent)** | Proximity system + prompt + letter card + star HUD all code-verified end-to-end (interaction.ts, ui.ts:122–202); point counts per chapter = 4/4/4/4/5/4 match data. |
| S4 | Chapter completion ×6 | **BLOCKED(agent)** | All 6 envKeys registered (main.ts:62–69, :408–412); outroText rides the fade (showOutro holds until replaced, ui.ts:154–163; wired main.ts:469–474). outroText present 6/6 (chapters.ts:35/89/142/195/250/314). |
| S5 | Finale | **BLOCKED(agent)** | Choreography implemented: snow fade 3.4 s → chest lid → envelope reveal (delay 1.6 s, reveal 5 s) → dawn blend (delay 3 s, blend 4 s) → credits (main.ts:548–618, consts :45–54). Credits include disclaimer + restart button. |
| S6 | Persistence | **CODE PASS / runtime BLOCKED(agent)** | Key `letters-to-elma/save/v1`; payload `{v:1, chapter:number, discovered:string[], muted:boolean}` (save.ts); restored at boot (main.ts:420–427); saved on every discovery/mute/chapter change. |
| S7 | Corrupted save | **CODE PASS / runtime BLOCKED(agent)** | `load()` wraps parse in try/catch → returns null → fresh start (save.ts:33); no throw path. |
| S8 | Mute toggle | **BLOCKED(agent)** | Toggle → audio.setMuted + persist (main.ts:704–708); state restored from save. |
| S9 | Resize | **CODE PASS / runtime BLOCKED(agent)** | onResizeBound re-caps DPR, resizes composer, re-clamps bloom to half, propagates ratioTargets (main.ts:802–814; postfx.ts:103–108). |
| S10 | Mobile emulation | **BLOCKED(agent)** | Pointer Events give touch parity (see A3); see QA-001 for the overscroll nit. Captain: emulate iphone-se + ipad-mini. |
| S11 | Clean click-path | **BLOCKED(agent)** | Console log capture unavailable without browser. Graceful-log strings verified present in bundle ('letters-to-elma] audio unavailable', 'boot failed', 'no environment registered'). |

**localStorage keys observed (code-derived):** `letters-to-elma/save/v1`.

## 4. Performance (§3)

Method note: P1 debug hook **ships in the production bundle** (`src/core/debug.ts`, installed unconditionally main.ts:434–439) exposing `window.__ELMA_DEBUG__ = {renderer, scene, composer, CHAPTERS}` — but reading it requires browser console access, which this lane lacks. Static rows below are therefore CODE-VERIFIED; count/FPS rows fall back to F1 estimates + captain measurement.

| Metric | Budget | Result | Evidence |
|---|---|---|---|
| Draw calls | <150/scene | **APPROX PASS (F1 est. ~15–40/scene)** | Each scene: sky sphere 1 + starfield 1 + weather 1 + water 0–1 + instanced batches (pines/grass/houses, 1 each) + bespoke props ~5–20 + lanterns ≤5×~5. Exact counts → captain one-liner (§8). |
| Triangles | ≤500 K guidance | **APPROX PASS (est. « budget)** | Low-poly primitives (cones/cylinders/boxes, 5–14 segments) × modest instance counts. FAIL threshold 800 K nowhere near. |
| pixelRatio cap | ≤2 | **PASS (code-verified)** | `DPR_CAP = 2` (main.ts:43); applied at renderer creation :393 and on resize :807; propagated to all FX `setPixelRatio` targets :413–416/:810–813. |
| Per-frame allocations | zero steady-state | **PASS (full code audit)** | All 17 hot-path bodies inspected: loop tick (loop.ts:16–27, single bound closure, MAX_DT clamp), scenemanager.update (reuses frameCtx, :60–68), camerarig.update (scratch vectors only, :84–113; curve built once per transition in setPath :45–55), interaction.update (scalar squared-distance scan, edge-triggered, :62–82), DioramaEnv.update (indexed loops, main.ts:291–296), Game.tick (:715–800 — tween state in number fields, fog/bloom lerp reuses captured Color objects :776–783, lantern hover edge-diffed :724–739), and all 12 FX + 6 diorama update bodies — zero `new`/object literals/`.map`/closures in any steady-state path. Scratch objects pre-allocated as fields: Rainfall.ts:127–128, Snowfall.ts:122–123, HouseRow.ts:172–177, GrassInstances.ts:113–118, PineInstances.ts:108–113, Starfield.ts:95. |
| Bloom resolution | half drawing buffer | **PASS (code-verified)** | UnrealBloomPass constructed at size×0.5 (postfx.ts:72–77); `setSize()` **re-clamps bloom to half after every composer.setSize** (postfx.ts:103–108) — the subtle correctness point. |
| FPS ≥55 / p95 <18 ms | @1440×900 | **NOT MEASURED → captain** | Heaviest candidates: auroraforest (aurora ribbon shader plane 140×10 + starfield + fireflies + 3 pine walls), snowfield (snow points + water + chest + dawn-blend grade chain). |
| Long tasks | none steady-state | **NOT MEASURED → captain** | Same recording as above. |
| Memory soak | <15% growth / 5 min | **NOT MEASURED → captain; code side clean** | destroy()/teardown discipline verified: lantern dispose + group removal + fog null-out (main.ts:298–309), SceneManager.teardown (:70–78), singleton-diorama art-state reset on re-entry (main.ts:260–265). |

## 5. Content QA (§4)

Prereqs: text freeze SATISFIED (docs/story.md v0.4 / src/data/chapters.ts); citation basis SATISFIED (research-brief §6 + Source index, lines 138–167).

- **C1 zh-Hant proofread — PASS.** ~95 displayed strings reviewed in full (6 titles, 6 JP-track subtitles, 6 introLines, 6 outroTexts, 25 labels, 25 letterTitles, 76 body paragraphs, FINALE_TEXT 13 lines, 10+ UI strings, loading/boot hints). Traditional forms throughout (沒有/裡/後/說/讓/們 — zero simplified variants); 「」 quote style consistent across data + UI; 妳 register consistent; terminology stable (艾爾瑪 never 艾米 in game data; 木箱 consistent across title/label/outro/finale); canon rulings held (Sweden-only — no 丹麥 anywhere; Elma appears only as letter addressee/title, never a scene character); labels 2–7 chars (all ≤12); no lorem/todo/placeholder; tone uniformly quiet-nocturnal per story.md §1.
- **C2 Disclaimer presence — PASS (both locations + bonus).** README.md:71–78 (EN: non-commercial fan project, no affiliation with Yorushika/members/label/abeto, free forever, prompt-takedown promise). Credits screen: STR_DISCLAIMER (ui.ts:21–24, zh-Hant 同人致敬/no-affiliation/original-text/takedown) rendered into the credits panel (ui.ts:287–288). Bonus third restatement in FINALE_TEXT credits block (chapters.ts:376–380: 非商業粉絲致敬 · no original songs/lyrics/photos used · rights n-buna/suis/Universal Music Japan · Messenger gameplay tribute). Album 『エルマ』 referenced nominatively only.
- **C3 No copied lyrics — PASS (documented method gap).** Live web cross-check BLOCKED(environment): AnySearch provider returned HTTP 402 (upstream account/auth failure) on every attempt. Compensating evidence: (1) game text contains **zero Japanese sentences** — the only JP strings are factual track titles (6, allowed by rule 4) and rightsholder names, so rule 1 (zero quotation) holds *by construction*; (2) full-text read found no rule-7 signature phrases — 「だから僕は音楽を辞めた」 is never built into a narrative sentence (nearest thematic echo, 音樂離開我的方式，不是轟然一響，而是像雨停那樣安靜 (chapters.ts:45), is an original construction), and no 「心に穴が空いた」-style hole imagery anywhere; (3) zh-Hant prose shows no translated-line overlap with known song themes (rules 5–6); (4) freeze-time attestations on record (story-weaver header chapters.ts:4–6 "No lyrics reproduced"; P2 nordic-scholar arc/place­ment verification). Risk assessed **LOW**; optional unrestricted-lane web spot-check listed in §8.
- **C3b Ending explicitness — PASS.** FINALE_TEXT stays fully metaphorical (chest-as-lighthouse, 星光指向南方, 雪停了。早安，艾爾瑪。 dawn beat); the drowning-suicide reading remains an UNCONFIRMED fan interpretation and the shipped text neither asserts nor depicts it.
- **C4 Data contract constraints — PASS.** Manual source validation (typecheck already proves shape): exactly 6 chapters in order prologue/meadow/aurora/lake/harbor/snowfield; envKey ∈ {rainfield, meadow, auroraforest, lake, harbor, snowfield} correctly mapped; points 4/4/4/4/5/4 = 25 (matches frozen scope); point ids globally unique, pattern chN-*; every point has non-empty letterTitle, letterBody 3–4 paras (contract band 2–4 ✓), label ≤12 chars; motifs: 11 assigned, all in union — rain×3 (chapters.ts:41/72/266), fireflies :105, aurora :158, lake×3 :201/212/233, sea :277, snow :320, dawn :352; outroText 6/6; FINALE_TEXT non-empty (13 lines); GAME_TITLE === '致艾爾瑪的信' ✓; GAME_TITLE_EN === 'Letters to Elma' ✓.
- **C5 Stray hardcoded strings — PASS with justifications.** CJK grep over src/**/*.{ts}, *.html, *.css. Outside src/data/** + designated UI module (src/core/ui.ts), every hit is one of: (a) code comments only — non-shipping (main.ts docblocks, world/*.ts canon-anchor comments, ColorScript.ts palette notes, props.ts); (b) main.ts:805 boot-failure fallback 「無法啟動 WebGL，請確認瀏覽器支援。」 — justified bootstrap-critical string that must exist independently of data-module evaluation; (c) index.html scaffold display strings (title/meta/loading hint/tagline slot) — designated entry-page copy; (d) styles.css:1 header comment. **Dead-code note:** src/core/demo-chapters.ts (temporary t3-era dataset, exported via core/index.ts:17 barrel) — verified **fully tree-shaken** from the prod bundle (4 distinctive demo strings absent from dist JS); cleanup recommendation QA-002.

## 6. Accessibility (§5)

| # | Check | Result |
|---|-------|--------|
| A1 | Reduced-motion | **PASS (code-verified, triple wiring)**: matchMedia listener (main.ts:443–445) → camera parallax amplitude ×0.25 (camerarig.ts:101) + film-grain time frozen (postfx.ts:110–118 setReducedMotion) + `.elma-rm` root class killing UI transitions (ui.ts:306–308; styles.css:508–517 — durations collapsed **and** stagger `animation-delay: 0ms !important` + iteration-count 1, so forwards-fill cascade lines can't stay invisible during their calc() delays; delay-collapse landed post-t9, re-verified this audit). Full path remains completable (nothing is animation-only: prompts persist, fades resolve via timeout fallback FADE_MS+120 regardless). |
| A2 | Text contrast | **VERIFY → captain** (needs rendered frames): sample HUD/introLine over aurora ribbons, lake double-starfield, dawn finale. Scrim/shadow styling exists in styles.css; confirm ≥4.5:1. |
| A3 | Pointer + touch parity | **PASS (code-verified)**: Pointer Events unify mouse/touch/pen (input.ts:40–41, 74–83) — tap fires onConfirm identically; discovery is proximity-based, never hover-gated (interaction.ts:62–82); mute/close/restart are native focusable `<button>`s with aria-labels (ui.ts:82–89, 101–107, 289–293). Touch target size ≥44 px → verify visually in S10. See QA-001 for the overscroll nit. |
| A4 | Loading gate | **PASS (code-verified)**: overlay dismissed only after first real frame (main.ts:373, 796–799); boot try/catch renders graceful zh-Hant hint, never a stack trace (main.ts:824–832). CPU-throttle replay → captain optional. |
| A5 | Scroll/focus hygiene | **PASS (code-verified)**: passive wheel listener drives advance, body doesn't scroll (fixed-viewport app); Escape closes letter (input.ts:102–104 → main.ts:678–680); backdrop-click closes (ui.ts:109–111); no keyboard trap (all buttons native, Escape always handled). Visual confirm in S9/S10. |
| A6 | Photosensitivity | **PASS (design estimate)**: all transitions are slow eased fades (850 ms fade, 3.4–5 s smoothstep beats); no strobe-frequency patterns in any constant; aurora shimmer is continuous shader drift. Eyeball-confirm during S4/S5. |
| A7 | Motion comfort | **PASS (design estimate)**: exponential dolly easing, damped parallax, MAX_DT 0.1 clamp prevents tab-switch jump-cuts (loop.ts:20), reduced-motion halves parallax. Subjective 10-min pass → captain. |

## 7. Issue log

| ID | Sev | Location | Description | Suggested owner |
|----|-----|----------|-------------|-----------------|
| QA-001 | S3 | src/styles.css (global/body rules) | No `overscroll-behavior:none` (and no `touch-action` declaration) — on touch devices, browser pull-to-refresh/overscroll gestures may fight the swipe/wheel advance. One-line CSS addition; retest S10 after. | core-engineer |
| QA-002 | S4 | src/core/demo-chapters.ts + src/core/index.ts:17 | Temporary demo dataset is dead post-t9 (today tree-shaken, but a future stray import would silently ship it). Delete file + barrel export, or gate behind dev-only import. | core-engineer |
| QA-003 | S4 | README.md:64 | Layout note still advertises "demo chapter source (temporary until t9 integration)" — stale once QA-002 lands. | core-engineer |
| QA-004 | INFO | B1 output | `npm warn allow-scripts`: esbuild@0.28.2 postinstall pending allowScripts approval. Benign in this environment (binary vendored); record only. | — |
| QA-005 | S4 | renderer setup (main.ts) — zero `toneMapping`/`toneMappingExposure` references in src/** (grep-verified) | Tone mapping left at three.js default (NoToneMapping); any exposure-style tuning is a silent no-op. Surfaced by core-engineer in t9 handoff; per-chapter palette/bloom was authored against this default, so visuals are self-consistent — flagging as an explicit visual-tuning decision for the captain's S-pass (filmic curve would shift all palette values and needs a deliberate regrade, not a default-on). | captain + core-engineer (visual call) |

No S1 (blocker) or S2 (major) issues found.

## 8. Residual risks & recommendations

**Captain's 15-minute runtime checklist** (the only items QA could not execute; all tools ready):
1. Walk S0–S11 (qa-plan §2) with console open, Preserve log on; log any warning verbatim.
2. Per-scene exact counts after settling: `(i=window.__ELMA_DEBUG__.renderer.info.render) => console.log(i.calls, i.triangles)` — ×6 scenes; expect well under 150 calls (F1 estimate 15–40).
3. DevTools Performance: 10 s recording in auroraforest + snowfield @1440×900 → fps avg/min, p95 frame time (<18 ms), long tasks (none).
4. Memory: heap snapshot t0 vs t+5 min idle in aurora (growth <15%); Allocation-instrumentation 10 s to double-confirm the zero-alloc code audit.
5. Mobile: Device toolbar iPhone SE + iPad — tap-to-discover, letter card fit, no horizontal scroll, no overscroll fighting (validates QA-001's impact).
6. Optional: unrestricted-lane web spot-check of ≥10 distinctive phrases against the six cited tracks (closes the C3 method gap; risk already LOW).

Other notes:
- Bundle gzip 130.58 → 169.66 KB (+30%) through integration; headroom vs 300 KB remains large. Re-measure if the audio engine grows further.
- `window.__ELMA_DEBUG__` ships in prod (cost: one property assignment). Fine to keep; a tiny draw-call/HUD readout toggled by it would make future perf regressions trivially triageable. Non-blocking.
- Takedown path documented in both disclaimer surfaces; no other legal exposure identified.

## 9. Sign-off vs Definition of Done

- `npm run typecheck && npm run build` clean — **☑** typecheck exit 0 (B2); build exit 0 via unrestricted lane (artifacts audited byte-level); QA-lane build blocked by sandbox pipe policy (environment, not app — documented §2/B3).
- All 6 chapters playable start→finale — **☐ pending runtime confirm**: code path complete and internally consistent (env registry 6/6, spline waypoints cover all 25 anchors incl. the documented lake offshore-projection override main.ts:143–146, finale choreography + past-end save persistence); needs the §8 walkthrough.
- 60 fps target on mid GPU — **☐ pending measurement**: all enabling engineering verified (pixelRatio cap, instancing everywhere, half-res bloom, zero-alloc loop); numbers from §8 step 3.
- Disclaimer visible — **☑** README + credits screen + finale credits block.
- README accurate — **☑ with nits** (QA-003 staleness line).

**Final: SHIP-WITH-NOTES** — ship after the §8 checklist confirms runtime behavior; QA-001..003 can ride a follow-up commit.

---

*Audited artifact: dist/assets/index-CnXdqUd_.js (657,428 B, 2026-08-24 05:32:42) + index-YN6jQJy4.css (7,063 B). Preview server: `npm.cmd run preview` → http://localhost:4173 (runs directly under DSH confinement; build must use the unrestricted lane or README Start-Process recipe).*
