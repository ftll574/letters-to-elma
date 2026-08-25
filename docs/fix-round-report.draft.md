# Fix-Round Report — 《致艾爾瑪的信 Letters to Elma》 v2.x fix round (gatekeeper, t5/g4)

> **STATUS: DRAFT SKELETON — numbers/verdicts filled at execution after captain unlock + central build gate.**
> Companion drafts: `docs/t5-prep-s17s18.md` (S17/S18 section text) · `tools/regress-plan.draft.json`
> (45-stage CDP pack → promoted to `tools/regress-plan.json` at execution).
> Runner: `node tools/cdp-run.mjs 9810 tools/regress-plan.json > .art-shots/fixround/raw.json`

## 0. Lane identity

| Field | Value |
|---|---|
| Build under test | **TODO: dist/assets/<ARTIFACT>.js** (captain-gated; must post-date t1/t3/t4 closes) |
| Preview | http://localhost:4174 (captain pwsh job serving dist) |
| Browser lane | gatekeeper-owned headless Chrome, port **9810**, profile `$env:TEMP\elma-gk`, window 1280×760 |
| Driver | tools/cdp-run.mjs v3 — captures Runtime.consoleAPICalled / exceptionThrown / promiseRejected + Log.entryAdded across whole run |
| Evidence dir | `.art-shots/fixround/*.png` + raw runner JSON (path recorded below at execution) |
| Baseline refs | docs/qa-plan-v3.md (v3.33-FINAL + this round's S17/S18 rows) · docs/t8-lane-log.md CP-lane calibrations |

## 1. Verdict (fill last)

**[ SHIP / SHIP-WITH-NOTES / NO-GO ]** — TODO one-line justification vs triad 還原度·美術·遊戲性.

Decision rules (from task order): any EXCEPTION event during player flow = automatic FAIL row ·
single-route PASS on dual-cast checks = PARTIAL · favicon 404 presence = nit note, not fail ·
honest BLOCKED rows carry exact error text + who reruns.

## 2. Results grid

Legend: PASS / FAIL / PARTIAL / BLOCKED(reason). Cycle ids refer to stages in regress-plan.json.

### S17 transition-dispose regression (crash hot-fix guard; ×2 casts required)

| Check | amy cycles (a1–a4 draws matching cast) | elma cycles (e1–e4 draws matching cast) | Verdict |
|---|---|---|---|
| triangles > 5000 @6s post-confirm (rAF×2 delayed read) | TODO min/max per cycle | TODO | TODO |
| max fade-overlay opacity < 0.1 | TODO | TODO | TODO |
| zero EXCEPTION / UNHANDLED-REJECTION / browser:error in window | TODO counts | TODO counts | TODO |
| Cast coverage (both drawn? else PARTIAL + rerun protocol) | TODO draws | TODO draws | TODO |

Evidence: TODO .art-shots/fixround/a1-boot.png, a1-assert.png, e1-boot.png + raw.json stage slices.

### Movement probe (F1 horizontal-radius + F2 auto-walk default; amy ch0 bench approach)

| Check | Expected | Observed | Verdict |
|---|---|---|---|
| F2 auto-walk: 4s zero-key idle drift | camera position advances with no input | TODO mv-idle pos | TODO |
| F1 prompt reachability: `.elma-prompt` visible within 12s cumulative KeyW holds | visible ≤3rd checkpoint | TODO which checkpoint | TODO |
| Screenshot delta | SHA256(mv-0) ≠ SHA256(mv-1..3) | TODO hashes | TODO |
| Camera height sanity (no double-count regression) | path-y treated as camera height (~1.5–1.8u), bob only | TODO y values | TODO |

Evidence: TODO mv-*.png + hash list.

### Photo-guard probe (F4)

| Step | Expected | Observed | Verdict |
|---|---|---|---|
| Letter open via Enter (prompt active) | letter card visible | TODO | TODO |
| KeyP during open letter | viewfinder must NOT open; letter stays open | TODO | TODO |
| Escape closes | letter closed | TODO | TODO |
| KeyP positive control after close | viewfinder OPENS (P pathway alive) | TODO | TODO |

Evidence: TODO guard-letter-open.png, guard-p-during-letter.png.

| Step | Expected | Observed | Verdict |
|---|---|---|---|
| ptr-far-primary: native click (1120,660) at spawn, NO prompt visible (gate keyed on mv-idle prompt-scan + post-click rescan) | **MUST NOT open any letter** (primary F3 assertion) | TODO | TODO |
| ptr-far-info: native click (1120,660) post guard-close near bench | INFORMATIONAL — if prompt visible, letter opening EXPECTED (visibility-gated confirm = Enter-equivalent); only prompt-absent+letter-open would be a real F3 violation → QA-FR | TODO | TODO |

⚠ Adjudication per RULING B (captain): shipped contract is a VISIBILITY-GATED confirm —
pointerdown confirms ONLY when an interact point is in range (prompt active-visible); click
POSITION carries no target meaning (no 3D raycast targeting; Enter-equivalent). Evidence:
TODO ptr-far-primary.png, ptr-far.png.

### S18 save round-trip (B2; t3 FIX 1 emitPersist verification)

| Step | Expected | Observed | Verdict |
|---|---|---|---|
| P opens viewfinder (positive control shared w/ photo-guard) | viewfinder UI present | TODO | TODO |
| Space shutter (+ NATIVE trusted click retry if silent — driver v3.1) | thumbs ≥1 in d.photoThumbs AND blob photoThumbs.length ≥1 | TODO | TODO |
| capturedTargets enrichment | ⊆ visited point ids of run | TODO | TODO |
| Reload restore | same cast + cursor + photo count ≥1 | TODO | TODO |
| No reveal/select re-shown on resume | cardOpen=false | TODO | TODO |
| Storage census | exactly one letters-to-elma/save/v2 key | TODO | TODO |

Evidence: TODO s18-viewfinder.png, s18-after-space.png, s18-after-click.png, s18-reload.png.
Headless-shutter contingency (RULING C, fallback-only): counter-precedent bughunt run-1 on the
SAME rig (Chrome headless=new :9800) DID store photoThumbs=1 via Space — evidence
.art-shots/bughunt/08-after-shutter.png + driver JSON. Current shutter silence attributed to
loop-death downstream of the harbor crash (B3), not the photo pipeline. BLOCKED(environment)
honest-deferred ONLY if BOTH Space and native click store nothing with zero warns AFTER B3 fix.

### Onboarding integration probes (t4 integration + N1)

| Check | Expected | Observed | Verdict |
|---|---|---|---|
| Controls legend visible during play | legend node present (STR_CONTROLS_LEGEND) | TODO | TODO |
| One-time onboarding card post-confirm | shown once, dismissible | TODO | TODO |
| Prompt string | 按 Enter 展信 (t2 PROMPT_TWEAK) | TODO actual text | TODO |
| Favicon link + zero browser:404 | data-URI SVG icon; no 404 in consoleFull | TODO | TODO (404 = nit note only) |

### GS-1 schema census spot

Parsed blob field dump per S18 stages (length-capped): TODO — schema ⊆ declared superset,
onboarded?: flag behavior noted if present.

## 3. Console integrity summary

Full-run consoleFull stats (raw.json): EXCEPTION count TODO · UNHANDLED-REJECTION count TODO ·
browser:error count TODO · browser:warning highlights TODO · unregistered-cue warns TODO (expect 0;
finale not traversed this pack — empty-set caveat per CP-10 precedent).
Any EXCEPTION during player flow ⇒ automatic FAIL row per task RULES, filed as QA-FR-## below.

## 4. Issue log (QA-FR-##)

| ID | Sev (S1–S4) | Location file:line | Description | Owner / disposition |
|---|---|---|---|---|
| QA-FR-01 | TODO | TODO | TODO | TODO |

Defect policy: QA lane does NOT touch src/** — defects go to captain by message + this log.

## 5. Residual risks & deferred rows

TODO — e.g. finale lane untouched (CP-10 precedent stands), shard pickup positive path,
interactive-window items; each carries who-reruns-what.

## 6. Sign-off checklist vs DoD

typecheck+build clean ☐ (captain gate) · both routes playable start→finale ☐ (carried from v2 audit;
this pack re-verifies crash-window + save round-trip only) · zero uncaught exceptions in pack ☐ ·
guards active ☐ · onboarding integrated ☐ · report evidence paths complete ☐
