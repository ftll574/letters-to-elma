# t5 PREP — S17/S18 section draft + runbook (gatekeeper, PRE-UNLOCK)

STATUS: **DRAFT — held for captain unlock.** Nothing here is appended to `docs/qa-plan-v3.md` yet;
`tools/regress-plan.draft.json` is the staged twin of the future `tools/regress-plan.json`.
Baselines: `docs/qa-plan-v3.md` v3.33-FINAL · `tools/cdp-run.mjs` v3 · `docs/t8-lane-log.md` (CP-lane calibrations).

---

## 1. Proposed version-header line (paste into qa-plan-v3.md status header at unlock)

> (v3.34-FIXROUND 2026-08-24: S17/S18 regression rows added post hot-fix [CelShade.ts:253 +
> InkOutline.ts:143/145 frozen-array truncation]; both AUTO-RUNNABLE via
> `node tools/cdp-run.mjs <port> tools/regress-plan.json`; evidence `.art-shots/fixround/*`;
> results + verdicts live in `docs/fix-round-report.md`)

## 2. Table rows (append to §2 smoke table)

| # | Step | Expected (new/adapted only) |
|---|------|------------------------------|
| S17 | Transition-dispose regression (fix-round; regression target = captain hot-fix for the frozen-array truncation crash in `src/world/fx/CelShade.ts:253` + `src/world/fx/InkOutline.ts:143/145`) | Fresh boot (cleared storage) → reveal-card confirm → **within 6 s of confirm**: `__ELMA_DEBUG__.art.snapshot().triangles > 5000` (rAF×2 delayed read per CP-11(b) calibration; autoReset engine-managed ⇒ true whole-frame total), max computed opacity across `[class*=fade]|[class*=overlay]|[class*=veil]|[class*=transition]` elements < 0.1, and **zero** `Runtime.exceptionThrown` / `Runtime.promiseRejected` / `browser:error` events in the window. Executed **once per cast** (amy → first chapter rainfield; elma → first chapter snowfield), each on fresh localStorage. Any tri-collapse / stuck fade / exception = **FAIL (S1, crash-class)**. AUTO-RUNNABLE via `node tools/cdp-run.mjs <port> tools/regress-plan.json`. |
| S18 | Save round-trip regression (fix-round B2; pairs t3 ITEM A) | Confirmed boot → `KeyP` opens viewfinder → `Space` shutter (retry once via NATIVE trusted canvas-center click, driver v3.1, before FAIL; headless shutter previously silent per CP-6/F-3) → `localStorage['letters-to-elma/save/v2']` blob non-empty with parsed `photoThumbs.length ≥ 1` (+ `capturedTargets` enrichment when a target is in frame) → **page reload** → debug-flat restores same `cast` + `cursor` + photo count ≥ 1, **no reveal card / select screen re-shown**, census shows exactly one `letters-to-elma/save/v2` key. Persist-miss after successful shutter = **FAIL (S1, data loss)**; restore mismatch (wrong cast/cursor, re-shown reveal) = **FAIL (S2)**. AUTO-RUNNABLE same runner. |

## 3. Supporting prose (append after the table)

- Both rows inherit §0 conventions: production preview :4174 (captain-gated dist), honest
  BLOCKED rows with exact error text, evidence PNG + raw runner JSON under `.art-shots/fixround/`
  referenced verbatim in `docs/fix-round-report.md`.
- S17 execution window follows CP-lane calibration F-1: all post-confirm assertions; pre-confirm
  reads (cast=null, CHAPTERS.length=0) are window semantics, not defects.
- Cast targeting under random `pickCast` (GR-4 draw+confirm model): the plan runs 4 fresh
  draw-cycles per cast-pass; each cycle records post-confirm `d.cast` (ground truth — the
  in-card text peek is informational only). A cycle drawing the non-target cast still executes
  full S17 assertions and counts toward overall crash-regression coverage; per-cast verdicts cite
  only matching-cast cycles. If a cast never draws in its pass, the plan is re-run (storage is
  cleared at every cycle boundary, so re-runs are clean).
- Issue IDs for this round are logged as `QA-FR-##` in `docs/fix-round-report.md` (keeps the
  QA-V2-### ledger of the sealed v2 audit untouched).

## 4. Extra probes riding the same plan (free regression value)

1. **Movement probe (F1+F2 acceptance, amy ch0 bench approach)** — post-confirm amy boot:
   (a) 4 s idle with zero keys → camera position must advance (auto-walk default ON, F2);
   (b) three `KeyW+4000` steering holds → `.elma-prompt` becomes visible within 12 s cumulative
   (horizontal-radius fix, F1); camera positions recorded at each checkpoint;
   screenshots `mv-0..3` hashed pre/post (files must differ). Prompt never visible in 12 s =
   FAIL with evidence, per t5 description.
2. **Photo-guard probe (F4)** — with letter card open: `KeyP` must NOT open the viewfinder
   (DOM probe: no visible `[class*=viewfind|[class*=photo]` UI, letter still open);
   then `Escape` closes letter; then `KeyP` positive control MUST open the viewfinder
   (proves the guard blocks state-gated opens, not the P pathway itself).
3. **Pointer-scope probe (F3)** — RULING B applied: two native-click stages in the plan —
   `ptr-far-primary` at spawn BEFORE approach (gate: no visible prompt) → letter MUST NOT open
   = primary PASS assertion; `ptr-far-info` post guard-close near bench → verdict-neutral
   informational row (prompt likely visible ⇒ letter opening EXPECTED, Enter-equivalent).
4. **Onboarding integration probes (t4)** — controls legend present during play; one-time
   onboarding card after first confirm; prompt string reads `按 Enter 展信` (t2 PROMPT_TWEAK);
   favicon link present, zero `browser:404` in consoleFull (N1).
5. **Save schema census (GS-1 spot)** — parsed blob field dump per S18 stage (length-capped,
   never dumps base64 thumbs).

## 5. Open questions for captain — ALL RESOLVED by rulings a/b/c (this session)

1. **F3 gate semantics → RULING B**: shipped contract is VISIBILITY-GATED confirm; pointerdown
   confirms ONLY when an interact point is in range (prompt active-visible); click POSITION
   carries no target meaning (no 3D raycast targeting; consistent with Enter semantics).
   Adjudication: far-click with NO prompt visible → MUST NOT open letter (primary);
   far-click WHILE prompt visible → EXPECTED behavior, informational row, never FAIL.
   Plan restructured accordingly (ptr-far-primary pre-approach + ptr-far-info post-close).
2. **cdp-run click gap → RULING A: APPROVED & SHIPPED** — driver v3.1 now implements
   stage-level `click:{x,y}` via Input.dispatchMouseEvent (mousePressed→mouseReleased,
   button:left, clickCount:1), trusted events beat synthetic dispatch; backward-compatible;
   header updated to match reality; stage order keys→click→pre→exprs→shot; plan converted to
   native clicks (synthetic PointerEvent dispatch removed).
3. **Shutter in headless → RULING C: fallback-only** — counter-precedent cited: bughunt run-1
   on SAME rig DID store photoThumbs=1 via Space (.art-shots/bughunt/08-after-shutter.png +
   driver JSON); current silence attributed to loop-death downstream of harbor crash (B3), not
   photo pipeline. S18 BLOCKED(environment) honest-deferred ONLY if BOTH Space and native click
   store nothing with zero warns AFTER B3 fix.

### 5b. Calibration results (captain's field-name check)

Verified against src/core/debug.ts + src/main.ts:660-714 ground truth:
- Flat field IS `photoThumbs` (number|null) — my probes were already correct; captain's
  undefined `photoCount` probe explained (no such field).
- `art.snapshot` getter ALIVE on HEAD: main.ts:674-675 `get snapshot() { return game.artSnap; }`,
  refreshed each tick main.ts:1336-1339 — despite `DebugArtHandle` interface in debug.ts:62-77
  OMITTING it (interface doc gap noted; QA never edits src/**).
- NEW surfaces landed with t1: `walk.autoWalk` live getter (main.ts:681-685 → walk.isAutoWalk())
  and direct `d.camera` handle (main.ts:690) — plan upgraded: mv-idle asserts
  `d.walk.autoWalk===true` directly (F2 acceptance evidence beyond behavioral drift), camera
  exprs read `d.camera.position` first with scene-traverse fallback.

### 5c. Artifact provenance & hold ledger (captain, post-rulings)

- **HOLD FIRM** — deciding fact: dist asset `index-Ffm1zWWC.js` PREDATES the B3 fix
  (`src/world/fx/HouseRow.ts` identity-index + null-merge guard landed after that build).
  An interim QA pass on the stale artifact would false-red every harbor-entry row exactly
  like the current known defect. Single clean lane on the POST-t4 gated artifact stands;
  the rerun-until-both-casts protocol absorbs pickCast variance at unlock time.
- **B3 CLOSED on disk**: `buildRoofParts` identity `setIndex` +
  `'HouseRow.buildUnitHouse: mergeGeometries returned null'` throw-guard; the other four
  merge sites audited safe, untouched. **t3 file list now = save2.ts + photo.ts + HouseRow.ts.**
- Captain central gate RERUNNING now; expect a NEW asset hash at unlock, delivered explicitly.
  Unlock conditions unchanged: t4 closed + gate green + fresh-profile chrome :9810.
- Ruling-C consequence: with B3 closed, the post-unlock artifact SHOULD show the Space-shutter
  positive control passing; S18 BLOCKED(environment) applies only if BOTH paths are silent on
  THAT gated artifact.
- **Unlock package (captain, confirmed)**: arrives as ONE delivery — t5 reassigned back with a
  FRESH attempt id + explicit unlock message + served dist asset hash (+ any late captain-lane
  evidence to fold into raw.json references). Scheduler auto-claim disabled meanwhile: t5 held
  in captain pool after attempt-4 churn; task state mirrors the hold.

## 6. Execution runbook (at unlock)

```powershell
# 1. own browser lane (port 9810; 9800 = captain's; outside Hyper-V excluded 9081-9180/9223-9722)
Start-Process 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe' -ArgumentList '--headless=new','--remote-debugging-port=9810','--window-size=1280,760','-user-data-dir',"$env:TEMP\elma-gk",'about:blank'
# 2. verify preview server live (captain-gated dist @ :4174)
(Invoke-WebRequest -UseBasicParsing http://localhost:4174/).StatusCode
# 3. run the pack (promote draft -> tools/regress-plan.json first)
node tools/cdp-run.mjs 9810 tools/regress-plan.json > .art-shots/fixround/raw.json
# 4. screenshot hashes for the movement probe
Get-FileHash .art-shots/fixround/mv-*.png -Algorithm SHA256
```

Rerun-until-both-casts protocol per §3 above; aggregate per-cast verdicts from raw.json
(`stages[].name` prefix → cycle map; `consoleSinceStageStart` → S17 exception window;
`results[]` → assertion values). Report: `docs/fix-round-report.md` PASS/FAIL grid +
QA-FR-## log + evidence paths. Defects found → message captain, NEVER touch src/**.
