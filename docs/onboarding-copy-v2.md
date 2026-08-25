# Onboarding Copy v2 — t2/g2 (story-weaver)

Fix: v2 added WASD + photo mode with no tutorial; g1 makes auto-walk default-on.
Voice: docs/story.md v0.4 — 克制・短句・無驚嘆號；zh-Hant；零歌詞、零 Yorushika 文本。
Captain-accepted & WORDING FROZEN (t2 rulings v1) — all blocks below are drop-in constants for `src/core/ui.ts`.

## 1. CONTROLS_LEGEND — persistent bottom-corner line-block
```ts
const STR_CONTROLS_LEGEND: readonly string[] = [
  '你會自己往前走。',
  'WASD／方向鍵　隨時接手',
  'Enter／空白鍵　展信',
  'Esc　闔上／取消',
  'P　拍照（空白鍵快門）',
];
```

Line 1 states the default as quiet fact (「你會自己往前走」)；展信 reuses frozen vocab (—— 展信 ——)。Render one entry per line, small + dim (~55% opacity), no heading.

## 2. ONBOARDING_CARD — one-time overlay after cast reveal (3 lines)
```ts
const STR_ONBOARDING_LINES: readonly string[] = [
  '夜色已經上路了。',
  '想轉向時，方向在你手裡。',
  '前方的燈，走近了就能展信。',
];
```

L1 answers the reveal title 夜色已經決定了。— same cadence, now in motion.
Alt set (archived only, not adopted): 夜會自己往前走。／想去哪裡，方向鍵都聽你的。／路上的燈，走近就能展信。

## 3. PROMPT_TWEAK — replaces `STR_PROMPT_HINT` (`src/core/ui.ts:8`)
```ts
const STR_PROMPT_HINT = '按 Enter 展信'; // was '點擊閱讀'
```

Teaches the real key (interaction = Enter/Space/click); the label span keeps the object name.
Touch variant '輕觸展信' deferred (desktop default 按 Enter 展信 wired this round); ultra-minimal alt: '展信'.

— story-weaver, t2

## §rev3 — POST-FIX-ROUND REVISION: pure-manual walking (user-directed)

Direct user feedback after the fix round:「為什麼會一直自己走動啊?」→ user choice:
**改成純手動＋提示**. Auto-walk default flipped OFF (`src/gameplay/walk.ts` —
`autoWalk = false`; `setAutoWalk(true)` remains the a11y escape hatch). Copy
revised to teach hold-to-move explicitly. Supersedes §1/§2 wording above
(§3 PROMPT_TWEAK unchanged, still live at `src/core/ui.ts:8`).

CONTROLS_LEGEND (6 lines now):
```ts
const STR_CONTROLS_LEGEND: readonly string[] = [
  '按住　W／↑　前行',
  'S／↓　後退',
  'A·D／←·→　左右移動',
  'Enter／空白鍵　展信',
  'Esc　闔上／取消',
  'P　拍照（空白鍵快門）',
];
```

ONBOARDING_CARD (3 lines):
```ts
const STR_ONBOARDING_LINES: readonly string[] = [
  '夜色已經上路了。',
  '按住 W 或 ↑，你才會往前走。',
  'A、D 左右移動；走近燈點就能展信。',
];
```

New idle nudge (safety net for the standing-still failure mode F2 was fixing):
after 8 stationary seconds with a clear walk gate, once per chapter —
`STR_MOVE_HINT = '按住　W　前行'` via `UIController.toastMoveHint()`
(wired in main.ts tick; re-armed by goToChapter; any movement cancels it).

— captain, rev3 (user-directed)

## §rev4 — v3 polish round (free-look legend line)

Additive disclosure, v3 polish (charter docs/v3-polish-charter.md §V3-U).
One entry APPENDED to `STR_CONTROLS_LEGEND` (src/core/ui.ts), now 7 lines:

```ts
'按住左鍵拖曳　環顧四周',
```

Rationale: free mouse look shipped in walk.ts (drag = yaw/pitch, spring
recenter on release, reduced-motion disables the layer); the legend must name
it. No other strings touched; chapters.ts remains sealed.

— captain, rev4 (v3 polish)
