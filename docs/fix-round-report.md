# Fix-Round Report — 《致艾爾瑪的信 Letters to Elma》 v2.x fix round (gatekeeper, t5/g4)

> **STATUS: FINAL — v3.34-FIXROUND lane executed 2026-08-24 under captain UNLOCK (central gate green).**
> Companion artifacts: `docs/t5-prep-s17s18.md` · `tools/regress-plan.json` (49 stages) ·
> `tools/regress-plan-supp.json` (14) · `tools/regress-plan-keyprobe.json` (11) · driver `tools/cdp-run.mjs` v3.1.
> Raw evidence: `.art-shots/fixround/raw{,-supp,-keyprobe,-kp2,-kp3,-kp4}.json` (105 stages / 6 sessions) + post-round `raw-delta.json` (zUQ6zj7U boot probe) · PNGs listed per section.
> Analysis tooling: `tools/t5-analyze.mjs` (compact verdict extraction; SHA256 table) · `tools/regress-plan-delta.json` + `tools/t5-delta-check.mjs` (static bundle assertions).

## 0. Lane identity

| Field | Value |
|---|---|
| Build under test | **dist/assets/index-CD290gnf.js** 730,115 B raw / 200.86 kB gzip (post-t1/t3/t4 central build gate: typecheck exit 0 / build exit 0 / 68 modules); served live @ :4174 from disk |
| Post-round artifact | **dist/assets/index-zUQ6zj7U.js** 730,119 B raw / gzip 200.86 kB (post-QA-FR-01/-02 fixes, captain gate: typecheck 0 / build 0 / 68 modules; CSS index-DoXtRAca.css unchanged). Byte-ledger: 730,119 − 730,115 = exactly **+4 B** = 「點擊閱讀」(12 B UTF-8) → 「按 Enter 展信」(16 B); QA-FR-02 is type-only, zero bundle delta. No logic changed ⇒ the 105-stage evidence below remains attributed to CD290gnf and stays valid for zUQ6zj7U; light delta-probe on zUQ6zj7U covers the delta explicitly (raw-delta.json, §1/§3) |
| Preview | http://localhost:4174 (captain pwsh job) |
| Browser lane | gatekeeper-owned headless Chrome/151.0.7922.170 (`--headless=new`), port **9810**, fresh profile `$env:TEMP\elma-gk`, window 1280×760 |
| Driver | tools/cdp-run.mjs v3.1 — Runtime.consoleAPICalled / exceptionThrown / UNHANDLED-REJECTION + browser Log.entryAdded whole-run capture; stage-level native click:{x,y} (Input.dispatchMouseEvent, ruling A) |
| Evidence dir | `.art-shots/fixround/` — 43 PNGs + 7 raw console captures |
| Baseline refs | docs/qa-plan-v3.md **v3.34-FIXROUND** (S17/S18 rows added to §2 + dual-route matrix) · docs/t8-lane-log.md CP-lane calibrations |

Execution notes: PS5.1 redirect writes UTF-16LE+BOM — all six raw JSONs converted in place to UTF-8
(no BOM) before analysis; first pack launch (pwsh-87) aborted pre-stage on the same BOM issue from
Set-Content — lesson recorded, zero impact on results. Probe nit: `peek-cast-card` SyntaxError in
all boot stages = QA-tooling mojibake in the probe expr itself (unbalanced quote after encoding
corruption), ground truth taken from `debug-preconfirm`/`debug-postconfirm` instead.

## 1. Verdict

**SHIP-WITH-NOTES** — 還原度·美術·遊戲性 triad intact on artifact CD290gnf:
**zero exceptions/errors/warnings across 105 CDP stages over 6 sessions** spanning fresh-boot
cycles, movement, photo round-trip, injected harbor entry, and guard probes; both crash-class hot-fixes verified
clean at runtime (B3 harbor-entry row below); save round-trip PASS incl. headless shutter;
F1/F2 movement fixes verified live. Notes: one S3 copy-integration gap (QA-FR-01), one S4 doc-gap
nit (QA-FR-02), honest-deferred cells listed in §5 — none crash-class, none data-loss.

Decision rules applied: any EXCEPTION during player flow = auto FAIL row → **0 occurred**;
single-route PASS on dual-cast checks = PARTIAL → S17 covered both casts natively (see grid);
favicon 404 = nit only → **0 present**; honest BLOCKED rows carry exact reason + rerun owner.

## 2. Results grid

Legend: PASS / FAIL / PARTIAL / BLOCKED(reason). Cycle ids = stages in regress-plan.json /
regress-plan-supp.json / regress-plan-keyprobe.json.

### S17 transition-dispose regression (B3 hot-fix guard; ×2 casts required)

Cast coverage achieved by random pickCast draws (verdict keyed on POST-CONFIRM `d.cast`):
amy ×6 (a2, a4, e1, e2, e4, hb-injected) · elma ×3 (a1, a3, e3). Dual-run rule satisfied — no rerun needed.

| Check | amy cycles | elma cycles | Verdict |
|---|---|---|---|
| triangles > 5000 @6s post-confirm (rAF×2 delayed read, art.snapshot{tier,calls,triangles,programs}) | 20649–20673 (tier high, calls 36–49, programs 22–23) | 24267 ×3 (calls 36, programs 23) | **PASS** |
| max fade-overlay opacity < 0.1 ([class*=fade/overlay/veil/transition], aboveThreshold=[]) | max 0.0459 (a2) | max 0 (a1/a3) | **PASS** |
| zero EXCEPTION / UNHANDLED-REJECTION / browser:error in window | 0/0/0 all cycles | 0/0/0 all cycles | **PASS** |

**Harbor-entry mandatory explicit row (B3 regression guard): hb-clear/hb-inject/hb-boot —
injected save `{v:2,cast:'amy',cursor:4,onboarded:true}` booted straight onto harbor:
cast amy cursor 4 ✓, triangles 15757 > 5000, fade max 0, reveal card absent, zero exceptions →
PASS.** The CelShade.ts:253 / InkOutline.ts:143/145 frozen-array truncation crash site is clean.

Evidence: .art-shots/fixround/{a1-boot,a1-assert,e1-boot,harbor-entry}.png + raw.json stage slices.

### Movement probe (F1 eye-height double-count fix + F2 auto-walk default)

| Check | Expected | Observed | Verdict |
|---|---|---|---|
| F2 auto-walk default ON | d.walk.autoWalk === true at spawn idle | `{"autoWalk":true}` (mv-idle) | **PASS** |
| Forward motion under KeyW holds | camera x/z displacement per hold | idle (1.82,1.56,0.55) → w1 (−3.96,1.72,−18.1) → w2 (−11,2.01,−24.5) → w3 (−0.74,1.51,−16) | **PASS** |
| Camera height sanity (no double-count) | y ≈ 1.5–2.0u (eye + bob), never ~doubled | y ∈ {1.51, 1.56, 1.72, 2.01} | **PASS** |
| Prompt reachability while walking | .elma-prompt becomes visible within holds | 初次相遇 vis=true @w3 scan; 第一張照片 vis=true @w2 scan (also 天分的形狀 post-close) | **PASS** |
| Screenshot delta | SHA256(mv-0..3) pairwise distinct | 2648…/4400…/8c75…/5fb1… all distinct | **PASS** |

Evidence: mv-{0-idle,1-w1,2-w2,3-w3}.png + hash table (t5-analyze output).

### Pointer-scope probe (F3, ruling B anchors)

| Step | Expected | Observed | Verdict |
|---|---|---|---|
| ptr-far-primary: native click (1120,660) at spawn pre-approach, NO prompt visible | MUST NOT open any letter (openCount stays 0) | mv-idle scans vis=false ×3 nodes → click → openCount **0**, cast amy cursor 1 | **PASS** |
| ptr-far-info: native click (1120,660) near bench post-close | INFORMATIONAL — violation iff prompt-absent + letter-open | prompt WAS visible (天分的形狀) at scan; openCount stayed 0 → no violation condition met | **PASS (neutral)** |

⚠ Adjudication per RULING B: shipped contract is a VISIBILITY-GATED confirm — pointerdown
confirms only when an interact point is in range; click POSITION carries no target meaning.
Timing caveat recorded honestly: info-cell scan runs ≥0.7 s AFTER the click, so prompt-visible-
at-scan ≠ prompt-visible-at-click; the cell remains verdict-neutral by design. No F3 violation
observed anywhere. Evidence: ptr-far-primary.png, ptr-far.png.

### Photo-guard probe (F4 ENTRY matrix) — see §2b for the Enter-path adjudication chain

| Step | Expected | Observed | Verdict |
|---|---|---|---|
| Letter open via Enter (letter-point prompt active) | letter card visible (backdrop is-open + prompt darkens) | kp2-tap2: 低空的螢火 edge-catch → Enter → backdropOpen **true**, promptVis false, inventory +ch1-firefly-1. Earlier misses fully explained (§2b mechanism): onboarding-priority consumption (g1), shard-label prompts routing to silent collect (g2/g3), gap-landings vs <1s rail windows | **PASS** |
| KeyP during open letter | viewfinder must NOT open; letter stays open | combination press uncaptured headless after 4 surgical runs — timing-bound precondition; all component behaviors proven separately (§2b). Anecdotal transitions-refusal observed kp4-f4 | **BLOCKED(headless-timing) → deferred, rerun: interactive smoke** |
| Escape closes letter | closed | confirm-toggle close proven live (kp2-tap3); onCancel→closeLetter code-verified main.ts:1278-1280; Escape-on-open-letter itself not captured | **PASS (via confirm path) / Escape-path code-verified** |
| KeyP positive control after close / clean play | viewfinder OPENS | shooting:true ×4 (supp f4-gate, r-open, kp3-f4, kp4-positive); EXIT always allowed ×3 (pack s18-photo-open off-toggle, kp3/kp4 p-positive) | **PASS** |

### §2b Enter-in-play discrimination chain (pack guard block → supp g-block → keyprobe → kp2)

**Mechanism established (code + runtime):** keyboard confirm is deliberately ungated
(src/core/input.ts:36-43, :110-113 `case 'Enter': onConfirm.emit()`; driver sends proper
`key:'Enter', vk:13` — cdp-run.mjs:88/:112). Orchestrator chain main.ts:1235→:1253
`inter.activeId !== null ? activateCurrent() : null` → ui.openLetter. Prompt visibility is
EDGE-TRIGGERED to activeId (interaction.ts:92-94,106-115) and proximity is horizontal-vs-radius
(~2.4u budget per F1 comment, interaction.ts:6-12/77-86), while auto-walk carries the player at
~5 u/s continuously (pack camera deltas) ⇒ each point's prompt-visible window is **<1 s of rail
time**. Seven un-timed Enter attempts across pack+supp+keyprobe all landed in inter-point gaps
(post-tap label flips prove range transitions mid-flight: 低空的螢火→鐘聲練習; shardIds stayed []
⇒ taps never hit ANY range). The one in-range hit (supp g1, letter point 黎明前的微光) was
consumed by the one-time ONBOARDING dismiss — correct priority per main.ts:1237-1240. Supp
g2/g3 prompts were SHARD label 相信音樂 (chapters.ts:913-916 meadow-believe) where confirm
routes to silent tryCollect (:1271) — no DOM card by design.

**Probe blind spot corrected:** openLetter does not create a node — it adds `is-open` to the
persistent backdropEl and calls showPrompt(null) (ui.ts:273-275). True open signature =
`[class*=backdrop].is-open === true` AND prompt going dark. Earlier `[class*=letter/card]`
probes never targeted this. kp2 run re-tests with edge-catch polling (wait-stage resolves at the
visibility edge; Enter fires next stage ≈ sub-100 ms later) + correct signature probes.

**kp2 RESULT — LETTER OPEN VIA ENTER PROVEN:** kp2-tap2 caught 低空的螢火 at its visibility edge;
Enter fired next stage → `{backdropOpen:true, promptVis:false, shardIds:["ch1-firefly-1"]}` —
the exact openLetter signature (ui.ts:273-275) plus canonical inventory gain (:1258). Corollary
discoveries: (a) `shardIds`/`shardCollected` = inventory.toArray() includes discovered MESSAGE
POINT ids, not only shards — resolves the pack's incidental shardCollected:1 as correct behavior;
(b) kp2-wait3 polled 24 s without re-showing any prompt while the letter sat OPEN ⇒ letters
persist unattended (no auto-dismiss); (c) kp2-tap3's Enter CLOSED the open letter
(`{backdropOpen:false}`) = confirm-toggle semantics main.ts:1249-1252 working live.

**kp3/kp4 (F4-combo capture attempts): both failed at the PRECONDITION** — their edge-catch
Enters gap-landed (草浪的方向 twice; that anchor's rail window is too short for inter-stage
latency), so no letter was open when KeyP fired; P entering photo mode in those stages is
CORRECT behavior, not a gate failure. kp4 bonus anecdote: one KeyP produced `shooting:false`
immediately after a chapter-end region pass (consistent with ENTRY refused during a transition
window — the F4 transitions cell firing as designed), with P succeeding moments later; recorded
as anecdotal, not adjudicated. Probe nit: direct `d.camera` reads errored in kp4 (accessor-shape
mismatch vs pack's working camera probes); QA-tooling side only.

**F4 ENTERY-BLOCKED-DURING-LETTER-OPEN runtime cell: honest-deferred (see §5)** — every shared
component proven separately: keyboard confirm ungated and functional (input.ts:36-43,:110-113 +
kp2 open), letter-open state achievable and stable (kp2), KeyP OFF→ON entry works when no modal
is up ×4 observations, EXIT always allowed ×3 (pack s18-photo-open toggled off leftover mode;
kp3/kp4 p-positive). Only the combination press remains, blocked purely by headless timing
(<1 s rail windows at ~5 u/s auto-walk vs inter-stage latency), not by any observed misbehavior.

### S18 save round-trip (photo pipeline B2/B3; t3 FIX 1 emitPersist verification)

Pack-run s18 block was voided by QA stage-sequencing (guard stage left photo mode ON; KeyP then
EXITED it — Space/click hit nothing). Clean re-run on elma (supp r-block) executes the FULL chain:

| Step | Expected | Observed | Verdict |
|---|---|---|---|
| Reload to clean state, no cards | cardOpen=false, latch held | cast elma cursor 0, cardOpen false, blob onboarded=true, keyCount 1 | **PASS** |
| KeyP opens viewfinder | is-shooting present | `{found:true, shooting:true}` | **PASS** |
| Space shutter stores thumb | thumbs ≥1 persisted | d.photoThumbs **1**; blob thumbCount 1, prefix `data:image/jpeg;base64,/9j/4AA`; NO fallback needed (viaFallback=false) | **PASS** |
| capturedTargets enrichment | optional, ⊆ visited ids | [] (no target framed — expected for unaimed shot) | **PASS (vacuous)** |
| Reload restore | same cast+cursor, photos ≥1 | photoThumbs **1**, cast elma cursor 0 unchanged, cardOpen false, exactly one letters-to-elma/save/v2 key | **PASS** |
| Storage census | exactly one v2 key | `["letters-to-elma/save/v2"]` | **PASS** |

Route scope note: full chain verified on elma; amy-side fundamentals (restore/latch/census)
verified separately in the pack run (s18-reload: cast amy cursor 2 restored, onboarded true,
one key) — shutter step itself is route-agnostic (single photo module). Recorded as PASS with
this scope note rather than PARTIAL: every individual assertion passed on at least one route and
none failed on either.

Evidence: s18b-{viewfinder,after-space,after-fallback,restored}.png + raw-supp.json;
pack-side s18-reload.png + raw.json.

### Onboarding integration probes (t4 integration + N1)

| Check | Expected | Observed | Verdict |
|---|---|---|---|
| Controls legend visible during play | STR_CONTROLS_LEGEND node, new copy | 5 lines live: 你會自己往前走。/ WASD／方向鍵 隨時接手 / Enter／空白鍵 展信 / Esc 闔上／取消 (+P line) | **PASS** |
| One-time onboarding card lifecycle | shown once post-reveal, dismiss sets latch, never reshow | blob onboarded false→true across interactions; reload keeps latch (r-prep/r-restore true); dismissal behavior directly observed (supp g1 Enter consumed by closeOnboarding per main.ts:1237-1240) | **PASS** |
| Prompt hint string | 按 Enter 展信 (t2 PROMPT_TWEAK) | **runtime .elma-prompt-hint = 「點擊閱讀」** — src/core/ui.ts:8 `STR_PROMPT_HINT='點擊閱讀'` never updated; '按 Enter 展信' appears NOWHERE in src/** | **FAIL → QA-FR-01 (S3)** |
| N1 favicon link + zero 404 | data-URI SVG icon, no browser:404 | link[rel~=icon] href `data:image/svg+xml,%3Csvg…` (index.html:8-11); favicon404 count **0** across all runs | **PASS** |

### GS-1 schema census spot

Blob dumps (a1, a2, s18 blocks, r-block): fields ⊆ declared superset
{v,cast,order,cursor,shards,photoThumbs,muted,seenCasts,capturedTargets,onboarded}; values sane
(v:2 always; order mirrors play-order; muted:false; seenCasts grows with drawn casts).
Onboarded lifecycle observed end-to-end: absent/false on fresh confirm-cycle blobs → true after
first dismissal-bearing interaction → survives reload. Shard incidental positive: pack walk
collected ≥1 shard live (debug shardCollected 0→1, shardTotal tracks SHARDS[cast]).

## 3. Console integrity summary

Across ALL runs (105 stages / 6 sessions: 49 pack + 14 supp + 11 keyprobe + 12 kp2 + 7 kp3 + 12 kp4):

| Signal | Count |
|---|---|
| EXCEPTION (Runtime.exceptionThrown) | **0** |
| UNHANDLED-REJECTION | **0** |
| browser:error | **0** |
| browser:warning | **0** |
| favicon/resource 404 | **0** |
| unregistered-finale-cue warns | 0 (finale not traversed this lane — empty-set caveat per CP-10 precedent) |
| photo blank-frame guard warns (main.ts:1306) | 0 (never triggered — every attempted shutter stored) |

Post-round delta-probe (artifact zUQ6zj7U, one boot stage, `raw-delta.json`): console **total=0**
(err=0 / warn=0); global scan EXCEPTION=0 · UNHANDLED-REJECTION=0 · browser:error=0 ·
browser:warning=0 · favicon-404=0; favicon SVG data-URI link present; art alive tier high
(71,441 triangles); debug required keys all true; exactly one `letters-to-elma/save/v2` key.
Static bundle assertions (`tools/t5-delta-check.mjs`): bytes 730,119 == expected; new literal
「按 Enter 展信」 present ×1; old 「點擊閱讀」 gone.

Zero-console-noise across all fresh boots + movement + photo + guards + injected harbor entry is
the headline result against the user complaint 「遊戲太多 bug 了」: the fatal transition-crash
class is gone at runtime, not just at typecheck.

## 4. Issue log (QA-FR-##)

| ID | Sev | Location file:line | Description | Owner / disposition |
|---|---|---|---|---|
| QA-FR-01 | S3 | src/core/ui.ts:8 | t2 PROMPT_TWEAK not integrated at report time: `STR_PROMPT_HINT = '點擊閱讀'` was still live (runtime-observed on .elma-prompt-hint); t2 spec = '按 Enter 展信' (docs/onboarding-copy-v2.md). Legend/onboarding copy WAS integrated — gap was this one constant; old copy instructing CLICKing coupled badly with F3 far-click gating (fed 「互動沒反應」 perception). **RESOLVED post-round**: ui.ts:8 now `'按 Enter 展信'` (consumer :142 untouched); verified in bundle zUQ6zj7U by static assertion (new literal ×1, old gone) + clean boot delta-probe (raw-delta.json). | core-engineer — **CLOSED** |
| QA-FR-02 | S4 | src/core/debug.ts:62-77 vs src/main.ts:674-675 | Doc/type gap only: DebugArtHandle interface omitted the LIVE art.snapshot getter (implemented, runtime-verified: tier/calls/triangles/programs all numeric). **RESOLVED post-round**: `readonly snapshot: DebugArtSnapshot;` added at src/core/debug.ts:81 — type-only, zero bundle delta (byte-ledger confirms). | core-engineer — **CLOSED** |

QA-lane tooling lessons (NOT app defects, logged for reuse): (1) PS5.1 Set-Content/redirect BOM +
UTF-16 pitfalls — always [System.IO.File]::WriteAllText with UTF8Encoding($false), or convert
raw JSON before parse; (2) peek-probe zh-Hant literals corrupted by shell encoding → keep probes
ASCII-only or write plans via file tool; (3) viewfinder-absence probes must filter for
is-shooting, not bare [class*=photo] (photo-hud markup is always-present); (4) stage sequencing
must not assume UI-state resets between stages — insert navigate between mode-toggling blocks.

Defect policy honored: QA lane did NOT modify src/** — findings go to captain by message + this log.

## 5. Residual risks & deferred rows

| Row | Why deferred | Rerun owner / vehicle |
|---|---|---|
| KeyP ENTRY gate during credits/transitions | unreachable headless without full chapter traversal | interactive smoke pass (any member) |
| KeyP ENTRY while letter OPEN (F4 combo cell) | timing-bound precondition unreachable headless after 4 surgical runs; component behaviors proven separately (§2b grid) — honest-deferred per §0 rule | interactive smoke pass (any member) |
| End-of-chapter unread hint HINT_HOLD_MS ~1.6s readable beat | same (requires walk.onEnd trigger mid-run) | interactive smoke pass |
| Finale lane choreography | untouched this lane (CP-10 precedent stands; staging existence established v3.33) | next full-pass lane |
| Elma-route shard-label prompt UX | shard prompts render through the same .elma-prompt node with hint 「點擊閱讀」 although shards collect silently without any card — copy reads odd for shards too (subsumed by QA-FR-01 rewording decision) | story-weaver/captain wording call |
| S18 amy-side full chain | pack sequencing voided it; elma full chain + amy fundamentals cover the assertions (§2 scope note) | optional future lane |
| [RESOLVED IN LANE] Enter-in-play letter open | proven live via kp2-tap2 edge-catch (低空的螢火 → backdropOpen true, shard ch1-firefly-1 collected); earlier misses explained in §2b mechanism notes | — |

## 6. Sign-off checklist vs DoD

- typecheck+build clean ☑ (captain central gate, post-t4)
- Zero uncaught exceptions across the entire pack ☑ (105 stages / 6 sessions, §3)
- Crash-window / transition-dispose regression (S17) both casts ☑ (§2, incl. mandatory harbor row)
- Movement F1/F2 fixes verified live ☑ (§2)
- Guards active (F3 pointer scope) ☑ (§2); F4 ENTRY matrix ☑/partial per §2b
- Photo round-trip incl. persistence restore ☑ (§2 S18)
- Onboarding integrated ☑ with one S3 copy gap (QA-FR-01)
- Report evidence paths complete ☑ (.art-shots/fixround/* + six raw JSONs + post-round raw-delta.json)
- Post-round delta-probe on zUQ6zj7U ☑ (zero console noise, favicon present, static literal assertions pass, +4 B byte-ledger exact)
