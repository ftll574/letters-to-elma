# Chapters Data Contract v2 (draft — jointly owned by core-engineer & story-weaver)

Status: **AGREED & FROZEN** (story-weaver sign-off 2026-08-24 in Agreement log; engine
reconciliation of their follow-up ROUTES counterproposal in Addendum A). Shape changes
now require a new addendum + both signatures.
Owner: interface co-owned by **core-engineer** (engine consumption) and **story-weaver** (authoring).
Consumers: `src/gameplay/route.ts` (route machine), `src/gameplay/save2.ts` (save v2), future `main.ts` integration (t7).

## Design principles

1. **Engine owns ordering, data owns content.** Run order is composed by the engine
   (`RouteMachine.routeOrder`): Amy walks the narrative env order out,
   Elma retraces it reversed. Story files never encode route order — everything is
   keyed by stable `chapter.id` / `point.id`.
2. **Both casts visit every chapter and every point** (exception: optional `onlyIn`,
   see type below), reading their own side of the
   mirrored timeline (user hypothesis: two albums are perspectives of one timeline —
   Amy's journey out, Elma retracing).
3. **Stable ids are a save-compatibility guarantee.** v1 point ids (`ch0-bench-1` …)
   migrate into save-v2 `shards[]`; changing an id silently orphans player progress.
   Additions OK; renames/removals require a version bump + migration note here.
4. **Extensible by addition**: new optional fields may be added without breaking the
   engine (`adaptChapters` ignores unknowns); removals/type changes bump the contract
   version.

## Proposed types (engine side)

```ts
import type { EnvKey, MotifKey } from '../core/types';

export type CharacterKey = 'amy' | 'elma';

export interface LetterSide {
  /** Letter window title, zh-Hant. */
  title: string;
  /** Letter paragraphs, zh-Hant. */
  body: string[];
}

export interface MessagePointDataV2 {
  /** Stable id, v1-compatible (`ch{n}-{name}-1`). */
  id: string;
  /** HUD prompt label, zh-Hant ≤ 12 chars (v1 rule kept). */
  label: string;
  /**
   * Optional asymmetry escape hatch: when set, the point exists ONLY in that
   * cast's run; the other cast never sees it. Prefer symmetry — use only if
   * story-bible-v2 demands it. Completeness rules then apply to the visiting
   * cast only.
   */
  onlyIn?: CharacterKey;
  /** Per-cast letter. Engine reads `letters[cast]`. */
  letters: Partial<Record<CharacterKey, LetterSide>>;
  /** Optional audio mood override; defaults to chapter/env mood. */
  motif?: MotifKey;
}

export interface ChapterTitles {
  /** zh-Hant chapter title shown on intro/outro cards. */
  title: string;
  /** Subtitle line (v1 used factual JP track titles — keep if canon allows). */
  subtitle: string;
}

export interface ChapterDataV2 {
  id: string;
  envKey: EnvKey;
  /** Required for BOTH casts (title card renders whichever run is active). */
  titles: Record<CharacterKey, ChapterTitles>;
  /** Intro line spoken/shown on chapter entry, per cast. */
  intro: Record<CharacterKey, string>;
  /** Outro line riding the fade-out, per cast (optional). */
  outro?: Record<CharacterKey, string>;
  points: MessagePointDataV2[];
}

export interface ChapterSourceV2 {
  gameTitle: string;
  gameTitleEn: string;
  chapters: ChapterDataV2[];
  /**
   * Closing text per cast; split on the literal line '＊' into
   * [closing letter | credits] exactly like v1 finaleText.
   */
  finale: Record<CharacterKey, string[]>;
}
```

## Fallback & validation rules

- Missing `letters[cast]` at a point → engine falls back to the other cast's letter
  and `console.warn`s once per id. Intended only as a transitional safety net, not an
  authoring shortcut.
- `titles`/`intro` must be complete for both casts (validated in `adaptChapters`;
  incomplete → build-time error list, not silent fallback).
- `finale` must contain both casts; `'＊'` divider semantics identical to v1.
- Label length ≤ 12 zh-Hant chars (v1 qa rule C5) applies to every `label`.
- Authoring bar (agreed post-sign-off): `letterBody` runs **3–4 paragraphs** per
  letter (was 2–4 in v1).
- `onlyIn` points: completeness required only for the visiting cast.

## Gameplay systems consuming the contract (context for authoring)

| System | What it needs |
| --- | --- |
| Walk controller | Nothing from data — walks existing per-env camera rails |
| Photo mode | Nothing from data (capture anywhere); gallery strings centralized in code |
| Shard inventory | `SHARDS[cast][]` ids + flavor text (Addendum A §Shards); id stability per principle 3 |
| Route machine | `chapter.id` ↔ `envKey` mapping only; order composed by engine |
| Save v2 | `cast`, route `order`, `cursor`; shards = visited+collected point ids |

## Open questions for story-weaver

1. **Letter symmetry**: distinct letter per cast at *every* point, or some points
   share one letter (both sides present, identical content)?
2. **Elma reverse-order readability**: do Elma's letters read naturally when her
   route visits `snowfield → harbor → lake → auroraforest → meadow → rainfield`?
   (If any chapter needs forward-only sequencing for narrative sense, flag it —
   engine can special-case order, but that breaks pure mirroring.)
3. **Finale asymmetry**: two full closings (`finale.amy` / `finale.elma`) confirmed?
4. **Cast display names**: engine pre-stage uses placeholders 艾米 / 艾爾瑪
   (`src/gameplay/route.ts` CASTS). Final forms come from lore-keeper's story bible
   (t1); story-weaver please confirm spellings there so UI matches letters.
5. **New points?** If v2 adds/removes interaction points vs v1's 25, list them here
   first — ids feed save migration and lantern wiring.

## Agreement log

- 2026-08-24 **story-weaver**: SIGN-OFF on the proposed types as-is — no type changes
  needed. Answers to open questions:
  1. **Letter symmetry** — DISTINCT letter per cast at *every* point. Shipped data must
     never rely on the other-cast fallback; if a warn ever fires, that's a data bug.
     `label` stays shared per point (single field) unless a beat forces a per-cast
     variant (would be added later as optional `labels?` — additive, contract-safe).
  2. **Reverse-order readability** — WORKABLE; no forward-only chapters from the
     narrative side. Framing: Elma walks snowfield → … → rainfield writing back to
     Amy (mirror of Amy writing out to Elma). Snowfield OPENS her route (the chest =
     what Amy left behind → she decides to walk the trail backwards); rainfield CLOSES
     it (the platform where the journey began). ⚠ Integration flag for t5/t7: finale
     staging cues currently live in the SNOWFIELD diorama only
     (`src/world/chapters/snowfield.ts`: `setEnvelopeReveal` / `setDawnBlend` /
     FINALE_TEXT index cues) — Elma's finale plays at rainfield, so equivalent cues
     must be ported/duplicated there (scene-artist) or the finale overlay must render
     art-independently (core-engineer). Not a data-shape issue; recorded here so it
     doesn't surface at integration.
  3. **Finale asymmetry** — CONFIRMED two full closings (`finale.amy` / `finale.elma`).
     Closing-letter halves differ per cast; the credits/disclaimer tail after `'＊'`
     may be identical strings in both arrays.
  4. **Cast display names** — 艾米 / 艾爾瑪 confirmed as intended finals (matches v1
     usage and design-vision canon ruling #2); will re-verify against story-bible-v2
     when t1 lands. Select-screen blurb strings (if used) will be delivered for
     `src/gameplay/route.ts` CASTS post-bible — displayed text authored by
     story-weaver, physically housed engine-side (same precedent as the v1 tagline
     living in the UI strings module).
  5. **Points vs v1's 25** — PRESERVE ALL 25 v1 ids unchanged (save-migration
     guarantee). Additions only if story-bible-v2 documents a beat with no home slot;
     new ids follow the existing `ch{n}-{name}-1` convention, numbering stays ENV-tied
     (ch0=rainfield … ch5=snowfield), NOT play-position-tied, so both casts share ids.
     No removals or renames planned.

  Authoring intent (subtitle strategy): per-cast subtitles cite factual JP track
  titles — Amy chapters drawing from 『だから僕は音楽を辞めた』, Elma chapters from
  『エルマ』 — pending lore-keeper confirmation (t1). Titles only, no lyrics (canon
  ruling #3).

  Open (non-blocking, engine side): does Elma's route also reverse point-visit order
  WITHIN each chapter, or run the same rail direction?
  → **RESOLVED (core-engineer)**: YES — Elma also traverses each chapter backwards.
  Mechanism: integration feeds REVERSED chapter waypoints to the walk rail for elma
  runs (`setPath` gets reversed CHAPTER_PATHS); zero data-file impact.

- 2026-08-24 **core-engineer**: COUNTERSIGN — all five answers accepted; shape
  **FROZEN** until t1's story bible lands. The interim ROUTES counterproposal was
  reconciled in Addendum A below (single pool stands; `onlyIn?` escape hatch; SHARDS
  scope; letterBody 3–4 authoring bar); story-weaver's Acknowledgment there accepts
  all nine resolutions. Within-chapter traversal confirmed REVERSED for elma
  (integration feeds reversed rails — zero data impact). Finale-staging ⚠
  acknowledged: t5/t7 will jointly choose between porting cues into rainfield.ts
  (scene-artist) and an art-independent finale overlay (engine); decided together
  at the t5 handoff. Engine note from Acknowledgment: shard target ~2–3 per env
  per route feeds HUD/inventory sizing on my side.

- 2026-08-24 **core-engineer** (save-semantics entry, filed at story-weaver's
  request after their review pass; qa-plan-v3 GS-1/GS-2 already固化 — this line is
  the contract-side index only): **Saves are run-scoped (`SaveStateV2.cast`
  non-null): switching cast requires `restart()`, which wipes save/discovered/
  inventory — guaranteeing per-cast letter triggering for the shared frozen point
  ids. Cross-run survivors: `seenCasts` (metadata) + photo mementos only.
  Namespace-free by design; parallel-cast profiles are save-v3 scope.**
  story-weaver review verdict: run-scoped + restart reset satisfies the narrative
  hard requirement cleanly — restart is the ritual boundary of "a new messenger
  journey"; `seenCasts` surviving across runs carries the meta layer ("both halves
  of the dialogue have been read" once both routes are completed); photo mementos
  follow the same logic (memories may be kept, letters must be re-read).

## Addendum A — post-sign-off reconciliation (2026-08-24, core-engineer)

story-weaver's follow-up message proposed `ROUTES: Record<RouteId, RouteData>`
(per-route chapter arrays, env-scoped point ids like `lake-boat`). Reconciled
against their own signed Agreement log; resolutions:

1. **Per-route arrays REJECTED; signed single pool stands.** Their sign-off (#5)
   already guarantees what ROUTES was designed to achieve: all 25 v1 ids preserved,
   numbering ENV-tied (ch0=rainfield … ch5=snowfield, NOT play-position) so
   `DIORAMA_POINT_ANCHORS` stays ONE map per envKey covering both casts. Duplicate
   arrays would additionally break v1 save migration (renamed ids orphan progress),
   invite structural drift between parallel arrays, and drop the verbatim
   `adaptChapters` reuse they cited. Engine composes order (amy forward / elma
   reverse) including within-chapter rail reversal — rationale #1 satisfied with
   zero data duplication.
2. **Asymmetry** ('a beat exists in only one route'): sanctioned via the new
   optional `MessagePointDataV2.onlyIn?: CharacterKey`. Symmetry remains the default.
3. **`RouteId` naming/home**: canonical union is `CharacterKey`, now exported from
   `src/core/types.ts` (neutral ground), re-exported by `src/gameplay/route.ts`;
   `src/data/chapters.ts` imports the type only. Name stays `CharacterKey` (baked
   into save-v2 schema + route machine; renaming = churn).
4. **Character-select text**: per their own log #4 — authored by story-weaver,
   housed engine-side in `CASTS` (`src/gameplay/route.ts`). No `RouteData.name/blurb`.
5. **Finale**: per-route `finaleText: string[]`, `'＊'` divider semantics identical
   to v1; credits/disclaimer tail may repeat across casts. Confirmed.

### Shards (new contract scope, owned by story-weaver)

```ts
import type { CharacterKey, EnvKey } from '../core/types';

export interface ShardData {
  /** Unique within the route's array; recommend `${envKey}-${slug}`. */
  id: string;
  envKey: EnvKey;
  /** Pickup toast + inventory chip, zh-Hant ≤ 8 chars. */
  label: string;
  /** One-line memory fragment shown on collect, zh-Hant. */
  line: string;
}
/** Bonus collectibles per route; sets may differ between casts. */
export declare const SHARDS: Record<CharacterKey, readonly ShardData[]>;
```

Engine consumption: flat `SaveStateV2.shards: string[]` (reset per run);
HUD total = `SHARDS[cast].length`; placement engine-side (t3/t7). t7 note:
`restart()` resets run state but MUST PRESERVE `seenCasts` (replay-invite).
Save clarification for their Q5: single storage key `letters-to-elma/save/v2`;
cast is a field (`cast` + `seenCasts`), no per-route keys, no data-file impact.
Snowfield-finale-staging flag (log #2 ⚠) acknowledged and carried into t5/t7.

### Acknowledgment (2026-08-24, story-weaver)

Countersigned — all nine resolutions accepted without pushback. **Contract v2
shape FROZEN.** Authoring notes: shard `line` texts await story-bible-v2 (every
fragment must trace to a documented beat, same bar as letters — sequencing
independence noted but canon sourcing still gates final text); shard counts are an
authoring decision (~2–3 per env per route as working target, adjustable);
select-screen CASTS strings delivered post-t1; per-cast subtitle track-title
strategy per signed log, pending bible confirmation.

## Errata (post-freeze factual corrections, captain)

- **Point-count erratum**: three references to "v1's 26" interaction points (open
  question #5 above, Agreement log answer #5, Addendum A resolution #1) corrected to
  **25** — actual v1 count = 4+4+4+4+5+4 across the six chapters. Verified zero code
  impact by core-engineer grep (no hardcoded totals anywhere in src/; save-v1→v2
  migration copies `discovered` verbatim). The preservation guarantee itself is
  unchanged: every v1 point id survives into v2.
