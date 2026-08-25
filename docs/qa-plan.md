# QA Plan — 《致艾爾瑪的信 Letters to Elma》

Owner: gatekeeper · Scope: build verification, performance audit, content QA, UX/a11y checklist, release report
Status: v1.3 (final QA executes this document literally · v1.2 = sandbox-verified pwsh invocations + build baseline · v1.3 = env-confinement protocol + motif-union alignment with amended design-vision contract)
Reference: `docs/design-vision.md` (chapters table, data contract, Definition of Done), `package.json` scripts.

---

## 0. Conventions

- Every check ends in one of: **PASS / FAIL / BLOCKED** (blocked = prerequisite missing, e.g. feature not yet integrated).
- Issues are logged as `QA-###` with severity:
  - **S1 blocker** — crash, broken progression, legal/copyright problem → no-go until fixed.
  - **S2 major** — budget miss, visible glitch, persistence failure.
  - **S3 minor** — polish, contrast borderline, inconsistent wording.
  - **S4 nit** — cosmetic.
- Environment baseline: Node LTS ≥ 20, npm ≥ 10, Chrome latest (desktop), DevTools open with **Preserve log** enabled for every session.
- **pwsh invocation rules (captain + core-engineer verified):** bare `npm` resolves to `npm.ps1`, which execution policy blocks — always invoke **`npm.cmd`**. Default npm cache under `%LOCALAPPDATA%\npm-cache` is write-denied by file policy — append **`--cache .npm-cache`** (workspace-relative, already gitignored). Short toolchains run fine directly (`npm.cmd run typecheck`: tsc spawns no piped children). Tools that spawn piped children (esbuild IPC, vite resolver `exec("net use")`) die with EPERM under piped stdio — first try the Start-Process **file-redirection** recipe from README "Development notes" (README.md:27); if the session still denies it (foreground AND background jobs are equally confined), follow the environment-confinement protocol below.
- Test against the **production build** (`npm.cmd run build` via README recipe, then `npm.cmd run preview`, http://localhost:4173) unless a step says dev server.
- **Non-invasive policy (t10):** prefer checks needing zero code changes — DOM APIs (`canvas.width / canvas.clientWidth`), DevTools panels (Performance, Memory, Rendering emulation, Application → Local Storage), and code inspection. If the game exposes no debug hooks, do **not** request late instrumentation from engineers; execute the marked fallbacks (F1) and record APPROX results plus what a future build should expose.

### Pre-flight requests (file before final QA)
| # | Ask | From | Needed for |
|---|-----|------|-----------|
| P1 | **Optional only:** if the captain approves at t10, a temporary QA-branch-only debug hook (`window.__ELMA_DEBUG__ = { renderer, scene, composer, CHAPTERS }`) may upgrade F1 estimates to exact counts. Default = no late instrumentation; ship the report with fallback values. | captain (decides) · core-engineer (only if approved) | exact draw-call/triangle counts |
| P2 | Final list of song titles/sources cited by the game text + the research brief source list | nordic-scholar / story-weaver | §4 lyrics spot-check · **SATISFIED** — `docs/research-brief.md` §6 + Source index are the citation basis; frozen subtitles cite だから僕は音楽を辞めた / 夕凪、某、花惑い / 森の教会 / 湖の街 / 雨晴るる / エイミー (titles only, zero lyric reproduction per story-weaver); arc beats ①→⑥ + 「エイミー」 placement independently verified |
| P3 | Text freeze confirmation (no string edits after content QA starts) | story-weaver | §4 validity of proofing pass · **SATISFIED** — freeze declared at `docs/story.md` v0.4 / `src/data/chapters.ts`; post-QA changes need captain approval + author's pen. Scope: 6 titles + introLines + outroTexts (**6/6** — corrected from 5/6; chapters.ts:35/89/142/195/250/314, gate-verified), 25 letter cards (labels ≤12 chars, body 3–4 paras each), 6 subtitles, FINALE_TEXT = 13 lines (incl. credits/disclaimer), GAME_TITLE/GAME_TITLE_EN constants. Post-freeze type-only fix: chapters.ts:14 `motif?: string` restored to contract union (core-engineer catch during t9 planning; all **11** assigned values verified in-union by my re-grep, incl. 3× 'lake'; isolated strict tsc exit 0). Pre-verified by author: Sweden-only canon, 艾米/艾爾瑪 confined to letters/title, zh-Hant clean, motifs in enum. NOTE at freeze time: full-project typecheck fails ONLY in core-engineer WIP files (src/core/scenemanager.ts, ui.ts); src/data/chapters.ts compiles standalone clean — B2 gate runs post-t9 anyway |

---

## 1. Build gate

Run in order from repo root. Each command must exit code 0. Record exit code + notable output per command in the release report table.

| # | Command | Expected clean output |
|---|---------|----------------------|
| B1 | `npm.cmd install --cache .npm-cache` | No `npm ERR!` lines; lockfile consistent (`git diff package-lock.json` reviewed or acknowledged). Warnings about peer deps tolerated; deprecation audit summary recorded. |
| B2 | `npm.cmd run typecheck` (`tsc --noEmit`) | Runs directly under pwsh everywhere — no Start-Process needed (tsc spawns no piped children). **Zero output**, exit 0. Any error line = FAIL. TS strict must stay on — verify `tsconfig.json` still has `"strict": true`. Verified baseline: exit 0 ✓ under TS 5.9.3 strict (captain + core-engineer). |
| B3 | `npm.cmd run build` (`vite build` 7.3.6) | ⚠ Confinement-sensitive: plain piped invocation dies deterministically with `[commonjs--resolver] spawn EPERM` (optimizeSafeRealPathSync `exec("net use")`, vite config.js:2230) and esbuild IPC fails identically. Try the README "Development notes" Start-Process file-redirection recipe first; if the session still denies it → mark **BLOCKED(environment)** (protocol below), never an app failure. On success expect exit 0, `dist/` regenerated, transformed-module count + `✓ built in …`; record main chunk raw/gzip. Verified baseline: exit 0 ✓, **515.77 kB raw / 130.58 kB gzip**. |
| B4 | `npm.cmd run preview` | Server boots, `GET /` returns 200 at http://localhost:4173; page title = `致艾爾瑪的信 — Letters to Elma`. If preview hits the same piped-stdio EPERM as build, reuse the README Start-Process recipe; if still denied → **BLOCKED(environment)** per protocol below. Keep the server running for §2. |

Budget flags (recorded, not hard-fail unless noted):
- Main JS chunk gzip > **300 KB** → investigate (three.js is most of it; check nothing accidental got bundled). Verified baseline **130.58 kB gzip → PASS** with headroom.
- Main JS raw size: **record only** — minified three.js normally lands ~500–600 kB raw (verified baseline 515.77 kB is expected); raw size never trips the binary-asset rule below.
- Any **non-JS** asset (images/audio/fonts/wasm/binaries) > 500 KB raw in `dist/` → FAIL S2 (project is fully procedural — expect almost none).
- Build warnings from Vite/Rollup → record and classify.

Gate passes only when B1–B4 all PASS **and** design-vision DoD line holds: "`npm run typecheck && npm run build` clean".

**Environment-confinement protocol** (applies to B3/B4, §2, §3-runtime): DSH-confined sessions deny piped child processes; vite 7.3.6 hits this deterministically. Order of attack: (1) README recipe → if exit 0, proceed normally; (2) still denied → record the row as **BLOCKED(environment)** with reason `[commonjs--resolver] spawn EPERM` verbatim, request the captain run/verify that step in an approval-enabled/unrestricted session, and continue with everything else; a BLOCKED(environment) row is never an app defect and never blocks C1–C5 / A-checks that don't need the server.

## 2. Runtime smoke test

Setup: production build + preview (B4 running). Baseline window 1440×900. Keep console visible the whole session. If B4 is BLOCKED(environment), all S-steps are **BLOCKED(environment)** too — rerun the whole of §2/§3-runtime once the captain provides a session where preview runs.

| # | Step | Expected |
|---|------|----------|
| S0 | Open http://localhost:4173 | Loading overlay (`#loading`, hint 「正在點亮夜空……」) appears immediately, then disappears once first frame renders (≤ ~3 s on mid GPU). No blank-canvas flash between overlay removal and scene. |
| S1 | First interaction (click/press) | Audio starts **only after** this gesture; no unhandled promise rejection / AudioContext warning in console before it. |
| S2 | Prologue walk | Pointer moves add parallax look; scroll/click advances camera along spline with easing; no stuck segment; rain mood present. |
| S3 | Discover a memory-light | Approach → prompt label appears (zh-Hant) → click/tap → letter card unfolds (title + body paragraphs); close works; HUD star lights up. Repeat for **all** points in chapter; count matches chapter data (3–5). |
| S4 | Chapter completion ×6 | prologue → meadow → aurora → lake → harbor → snowfield each transition cleanly; each env loads with zero console errors; introLine fades in per chapter; **outroText of the finished chapter displays across the transition fade (all 6 chapters have one — chapters.ts:35/89/142/195/250/314)**. |
| S5 | Finale | Chest delivery plays; constellation forms; `FINALE_TEXT` lines shown; credits screen reachable and contains disclaimer (see C2). After credits, game offers restart/new journey without reload errors. |
| S6 | Persistence — mid-game save | Note current chapter + discovered points, close tab, reopen URL. Progress restored exactly (chapter position, stars/discovered ids, mute state). Record actual localStorage key names (DevTools → Application → Local Storage). |
| S7 | Persistence — corrupted save | In DevTools set the save value to `{invalid json`. Reload. Game must fall back to fresh start — no crash, console may warn but not throw uncaught. |
| S8 | Mute toggle | Toggle mutes all audio (tab sound indicator goes silent); preference survives reload; toggling back restores audio. |
| S9 | Resize | Drag 1440×900 → ~800×600 → maximize. Canvas resizes without stretching; HUD reflows; aspect handling sane; zero errors. |
| S10 | Mobile emulation | Device toolbar: iPhone SE 375×667 and iPad 768×1024. Touch tap advances + discovers; letter card readable within viewport; no horizontal scroll; `viewport-fit=cover` respected (safe areas). |
| S11 | Full click-path, clean run | One complete pass prologue→finale on desktop with console open: **zero uncaught errors**; list any warnings verbatim in report. |

Result grid: S0–S11 × PASS/FAIL/BLOCKED + notes.

## 3. Performance budgets

Hook-free by default (fallback **F1** below; optional hook P1 only if the captain approves). Measure per scene **after transition settles** (not during load spike). Heaviest scenes expected: auroraforest (aurora ribbons + fireflies) and snowfield (particles + bloom).

| Metric | Budget | How measured | Pass rule |
|--------|--------|--------------|-----------|
| Draw calls | < **150** per scene | With optional hook (P1): `renderer.info.render.calls` after settling each scene; sample 3× take max. No hook → fallback **F1** | All 6 scenes < 150; F1 result recorded as APPROX |
| Triangles | ≤ **500 K** per scene (guidance) | Same route as draw calls (hook or **F1**); instanced geometry counts once per draw call as rendered | Record; FAIL at > 800 K |
| pixelRatio cap | ≤ **2** | Code check: renderer created with `Math.min(window.devicePixelRatio, 2)`-style cap; runtime: compare `canvas.width / canvas.clientWidth` ≈ min(dPR,2) on HiDPI emulation | Both hold |
| Per-frame allocations | **Zero steady-state** | (a) Code audit: grep update/animate/render handlers under `src/core/**`, `src/world/**` for `new `, array/object literals, `.map(`, spread in per-frame paths; (b) Runtime: DevTools → Memory → Allocation instrumentation on timeline, 10 s in heaviest scene — no repeated allocation tuples attributable to frame loop | No growing allocation sites |
| Bloom resolution | **Half** drawing buffer | Code check: UnrealBloomPass resolution arg = half of render size (e.g. `new THREE.Vector2(w/2, h/2)`); visually unchanged quality | Holds |
| FPS | ≥ **55 sustained** in heaviest scene @1440×900 | DevTools → Performance panel, 10 s recording, read FPS track; or stats overlay if provided | p95 frame time < 18 ms |
| Long tasks | None steady-state (>50 ms) | Same Performance recording, Tasks lane | Zero after load |
| Memory soak | Stable over 5 min | Idle 5 min in aurora scene; heap snapshot t=0 vs t=5 min; growth < 15%; GC frequency sanity (< ~1 minor GC/s) | Plateau, no sawtooth climb |

**Fallback F1 (no debug hook):** every metric above except draw calls/triangles is already hook-free (Performance/Memory panels, DOM ratio check, code inspection of the bloom pass size). For those two, produce a static per-scene estimate during the code audit of `src/world/**`: count meshes, instanced batches, and post-process passes each diorama adds; record as APPROX. Frame-time (≥55 fps) and memory-soak budgets then carry the pass/fail weight. If P1 is approved mid-QA, re-run and upgrade to MEASURED.

Recording procedure (repeatable): settle scene 5 s → Performance record 10 s → note fps avg/min, long tasks → record per-scene metric readings (hook counts or F1 estimates) into the report table (metric × 6 chapters).

## 4. Content QA

Prereq: text freeze (P3) — **SATISFIED**, baseline = `docs/story.md` v0.4 / `src/data/chapters.ts`; research brief (P2) — **SATISFIED**, source list = `docs/research-brief.md` §6 Copyright Guardrails + Source index; arc ch0→ch5 independently verified against §2 beats ①→⑥, ch5 「エイミー」 placement canon-correct (nordic-scholar sign-off). Tone guide + data-contract checklist live in docs/story.md §1/§6.

- **C1 zh-Hant proofreading pass.** Extract every displayed string: `CHAPTERS` (id/title/subtitle/introLine/labels/letterTitle/letterBody/outroText), `FINALE_TEXT`, plus UI strings (loading hint, HUD prompts, mute label, credits). Criteria, all must hold:
  - Traditional Chinese throughout — no simplified variants mixed in;
  - punctuation style consistent (「」 quotes etc.) across data + UI;
  - terminology consistent: 艾爾瑪 / Elma, 木箱 (chest), 送信人 messenger naming matches design-vision;
  - labels ≤ 12 chars; letterBody paragraphs read as original poetic prose; no typos, no duplicated particles, no stray placeholder text (lorem/todo/TODO);
  - tone register consistent with design vision ("tranquil nocturnal"), per docs/story.md v0.4 §1 tone guide;
  - canon rulings to re-confirm: Sweden-only setting (no Denmark references anywhere); 艾米/艾爾瑪 appear only inside written letters/titles — never as scene characters.
- **C2 Disclaimer presence.** Required in BOTH: `README.md` and the credits/final screen. Must state: fan-made (同人) tribute, non-commercial, not affiliated with Yorushika / n-buna / Universal, all displayed text original, album 『エルマ』 referenced nominatively. Short JP title references allowed; anything beyond that flagged.
- **C3 No copied lyrics.** Cross-check game text against `docs/research-brief.md` §6 Copyright Guardrails (rules 1–7) + Source index — cite rule numbers directly in findings instead of restating criteria: no verbatim or near-verbatim lyric lines (Japanese or translated) anywhere in UI/data. Spot-check ≥ 10 distinctive lines/phrases against the cited songs (web search when unsure). ANY match = S1 FAIL → escalate to captain immediately.
- **C3b Ending-scene explicitness guardrail** (per nordic-scholar): research-brief §2 ⚠ marks the drowning-suicide reading of the source as UNCONFIRMED fan interpretation — ending/chest-scene review must not treat it as established canon; frozen text stays metaphorical (story-weaver), but any drift toward explicit depiction in text/UI = QA issue (S3+, captain's call).
- **C4 CHAPTERS data vs interface contract** (`docs/design-vision.md:53-73`):
  - Exactly 6 chapters, ordered ids: `prologue, meadow, aurora, lake, harbor, snowfield`;
  - `envKey` ∈ {rainfield, meadow, auroraforest, lake, harbor, snowfield} and matches the chapter mapping above;
  - every chapter has 3–5 `points`; point ids globally unique (pattern `chN-…`);
  - every point: non-empty `letterTitle`, `letterBody` 2–4 entries, `label` ≤ 12 chars, `motif` ∈ {rain, aurora, fireflies, sea, lake, snow, dawn} or undefined;
  - typecheck (B2) already proves the TypeScript shape — this check covers the *constraints* typecheck can't express;
  - `FINALE_TEXT` non-empty array; `GAME_TITLE === '致艾爾瑪的信'`, `GAME_TITLE_EN === 'Letters to Elma'`.
  - Method (hook-free default): read `src/data/chapters.ts` source directly against this list — typecheck proves the shape, this review proves the constraints; cross-check totals live during smoke test S3/S4 (HUD star counts). If optional hook P1 exists, paste the validator below instead.
- **C5 No stray hardcoded strings.** Grep CJK characters outside `src/data/**` and designated UI module — hits need justification or move to data layer.

Console validator (paste; adjust path to hook):

```js
(() => {
  const CH = window.__ELMA_DEBUG__?.CHAPTERS;
  const envs = ['rainfield','meadow','auroraforest','lake','harbor','snowfield'];
  const motifs = ['rain','aurora','fireflies','sea','lake','snow','dawn'];
  const errs = [];
  const ids = new Set();
  if (!CH || CH.length !== 6) errs.push('chapter count != 6');
  ['prologue','meadow','aurora','lake','harbor','snowfield'].forEach((id, i) => {
    const c = CH?.[i];
    if (!c || c.id !== id) return errs.push(`order: want ${id} @${i}`);
    if (!envs.includes(c.envKey)) errs.push(`${id}: bad envKey ${c.envKey}`);
    if (!(c.points.length >= 3 && c.points.length <= 5)) errs.push(`${id}: ${c.points.length} points`);
    c.points.forEach(p => {
      if (ids.has(p.id)) errs.push(`dup id ${p.id}`); ids.add(p.id);
      if ([...p.label].length > 12) errs.push(`${p.id}: label >12 chars`);
      if (p.letterBody.length < 2 || p.letterBody.length > 4) errs.push(`${p.id}: body ${p.letterBody.length} paras`);
      if (p.motif !== undefined && !motifs.includes(p.motif)) errs.push(`${p.id}: motif ${p.motif}`);
    });
  });
  console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'PASS');
})();
```

## 5. UX & accessibility checklist

| # | Check | Method | Pass criteria |
|---|-------|--------|---------------|
| A1 | Reduced-motion fallback | DevTools → Rendering → Emulate CSS media `prefers-reduced-motion: reduce` (and OS-level setting if handy); replay S2–S4 | Parallax/sway damped or off, decorative loops reduced per design, transitions shortened; full path still completable; nothing communicated by animation alone |
| A2 | Text contrast over bright scenes | Screenshot worst cases: aurora ribbons behind HUD/introLine, lake star-doubling, dawn snowfield finale; measure ratio (contrast checker on sampled pixels) | ≥ 4.5:1 normal text, ≥ 3:1 large text (WCAG AA). Fix via text shadow/scrim — never by dimming the whole scene |
| A3 | Pointer + touch parity | Mouse hover prompt AND touch tap both discover; no hover-only gating; touch target ≥ ~44 px equivalent | Both input modes complete S3 |
| A4 | Loading gate | Throttle CPU 6× (Performance panel) + reload; watch `#loading` handoff | Overlay stays until first real frame; no white flash; if WebGL unavailable → graceful message, no stack trace |
| A5 | Scroll/focus hygiene | Wheel during play, Esc/Tab inside letter card | Body doesn't scroll during wheel-advance; card closable via its affordances; no keyboard trap |
| A6 | Photosensitivity sanity | Watch transitions, constellation formation, aurora flicker | No flashing > 3 Hz |
| A7 | Motion comfort (subjective but recorded) | 10 min continuous play | No jarring camera snaps; easing continuous; note anything nauseating as S3+ |

## 6. Release report template

Fill every section in final QA task; deliver as `docs/release-report.md`.

```markdown
# Release Report — Letters to Elma vX.Y.Z (date)

## 1. Verdict
SHIP / SHIP-WITH-NOTES / NO-GO — one-paragraph justification.

## 2. Build gate (§1)
| Cmd | Exit | Notes |
B1..B4 rows · bundle sizes: main __ KB raw / __ KB gzip · largest asset __

## 3. Smoke test matrix (§2)
S0–S11 grid: result + note per step. localStorage keys observed: __

## 4. Performance (§3)
Metric table: budget vs measured, per scene. Soak results. Worst scene: __

## 5. Content QA (§4)
C1 findings (__ strings reviewed, issues QA-…) · C2 disclaimer: README ✓/✗ credits ✓/✗ ·
C3 lyrics spot-check evidence (__ lines checked, method) · C4 validator output (PASS/FAIL list) · C5 stray-string scan result

## 6. Accessibility (§5)
A1–A7 results.

## 7. Issue log
| ID | Sev | Location (file:line / step) | Description | Suggested owner |
(core-engineer / scene-artist / story-weaver / captain)

## 8. Residual risks & recommendations

## 9. Sign-off vs Definition of Done
`npm run typecheck && npm run build` clean ☐ · all 6 chapters playable start→finale ☐ · 60 fps target on mid GPU (pixelRatio cap, instancing) ☐ · disclaimer visible ☐ · README accurate ☐
```

---

*End of plan. This document is executed top-to-bottom in the final QA task; deviations get logged in the report.*
