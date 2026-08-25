# V3 精緻化輪章程（yorusika-polish）— 權威文檔 v1.0

北極星：messenger.abeto.co 的 total tranquility＋MV 級克制。目標是關閉評分五缺口：
(1) 自由滑鼠視角＋鏡頭手感；(2) 每章英雄級物件＋剪影層次；(3) 環境生命感；
(4) 轉場與水/天品質；(5) 極光章減飽和。UI 加信紙質感。

## §1 全域硬約束（違反＝退件）
- 全程序化資產：BufferGeometry/InstancedMesh/ShaderMaterial/canvas 貼圖/inline SVG+CSS。
  禁 glTF、外部圖檔、音檔；禁任何版權物（專輯封面、MV 幀、實景照片、官方字型、歌詞）。
- update()/tick 路徑零配置（預配置 scratch 向量）；QualityFlags 三檔 high|medium|low 必須全可用且優雅降級。
- 既有模組 export 簽名只增不破。
- High 檔每章 ≤120 draw calls；單一英雄物件 ≤5000 tris。
- 敘事封版：src/data/chapters.ts 一字不改。新 UI 文案限 zh-Hant，並附錄披露到 docs/onboarding-copy-v2.md §rev4。
- TypeScript strict 不變綠。存檔 schema v2 相容（save2.ts 不動語意）。
- debug 凍結介面不破：__ELMA_DEBUG__ flat 八欄（cast,cursor,order,shardCollected,shardTotal,
  photoThumbs,capturedTargets,qualityTier）＋art.{quality,setQuality('high'|'medium'|'low'),tierLabel(),
  snapshot{tier,calls,triangles,programs}}＋walk.autoWalk＋camera。
- 手動行走語意不回退：autoWalk=false 預設、IDLE_NUDGE_SECONDS=8 提示、Enter/Space 互動、
  Esc 取消、P 拍照＋空白快門、WASD/方向鍵、橫向走廊 ±3.4u、camera.y=path.y+bob。
- QA 探鉤不破：所有 .elma-* class（含 .elma-fade.is-black、.elma-intro）、.photo-ui.is-shooting、
  prompt 元素 className 含 "prompt"、[data-elma-ui] 輸入守衛。

## §2 檔案所有權（單一寫者制，越權＝退件）
| 車道 | 成員 | 獨佔檔案 |
|---|---|---|
| ENGINE | fix/core-engineer | src/main.ts、src/gameplay/walk.ts、src/core/input.ts、新增 src/core/look.ts |
| ART-FX | v2/scene-artist | src/world/fx/{AuroraRibbon,WaterPlane,SkyGradient,FilmGrade,ColorScript,GrassInstances,PineInstances}.ts ＋新檔 MistBank/BirdFlock/GodRays/WindGust.ts ＋src/world/fx/index.ts barrel |
| ART-WORLD | v1/scene-artist | src/world/chapters/{rainfield,meadow,harbor}.ts、props.ts（唯一寫者） |
| ART-SHOW | v2/scene-artist 兼 | src/world/chapters/{auroraforest,lake,snowfield}.ts |
| UI | fix/story-weaver | src/core/ui.ts、src/styles.css、index.html |
| QA | fix/gatekeeper | docs/qa-plan*、tools/*.json 計畫檔 |
| CAPTAIN | 隊長 | 中央 gate、main.ts 仲裁、最終報告 |

注意：ART-FX 與 ART-SHOW 同人不同波，先後執行不衝突。ColorScript.ts 歸 ART-FX——各章調色值以 §5 表為準，ART-WORLD/ART-SHOW 不改該檔，缺值在完工回報提出由 ART-FX 補。

## §3 波次計畫
- **W1（平行）**：ENGINE 自由視角＋鏡頭手感｜ART-FX 五原語＋極光參數｜UI 信紙質感｜QA 寫驗證計畫。
- GATE-1：隊長 typecheck+build。
- **W2（平行）**：ART-WORLD 三章＋ART-SHOW 三章，消費 W1 原語契約。
- GATE-2：隊長中央 gate。
- **W3**：QA CDP 雙路線巡禮＋像素取證＋效能帳冊 → SHIP 判定 → 隊長終局報告。

### W1 原語契約（W2 據此先行設計，不必等實作）
```ts
// MistBank.ts — soft alpha billboard 霧堆
new MistBank({ count=48, width=90, depth=90, yMin=0.4, yMax=2.6,
               drift=[0.35,0.12], tint='#c9d4e6', opacity=0.16, tier }): FXPrimitive
// BirdFlock.ts — instanced boids-lite 環繞
new BirdFlock({ count=8, center=[x,y,z], radius=30, speed=2.2, wingHz=3,
                tint='#0e1420', scale=0.9, tier }): FXPrimitive   // med×0.6 low×0.4 隻數
// GodRays.ts — additive 光柱
new GodRays({ count=5, color='#ffe9c4', intensity=0.35, width=2.5, height=28,
              tiltDeg=12, tier }): FXPrimitive                   // low 檔整組停用
// WindGust.ts — 共用 uniform 匯流排（非 primitive）
WindGust.attach(target:{material|instance}, {strength=1, period=6}): {update(dt)} 
// GrassInstances/PineInstances 以 additive 參數接入（簽名只增）
```

## §4 完成定義（DoD）
- 每章至少 1 個英雄級物件細節升級；≥5 章有環境生命元素。
- 極光青綠系畫面占比 ≤25%（pixel 取證驗證），同時保留極光存在感。
- 自由視角出貨：拖曳環顧＋近互動點彈簧回中＋reduced-motion 停用＋提示文案（披露）。
- 全程雙路線 CDP 巡禮零 console exception；存檔往返正常。
- 中央 gate：typecheck/build exit 0；gzip 相對 DHk_cK3E 基線（730,610B raw / ~201KB gzip）增幅 ≤45KB。
- 各車道完工回報格式：變更檔案清單＋行為摘要＋tri/draw-call 成本＋自證 `cmd /c "npm run typecheck"` exit 0。

## §5 調色目標表（ColorScript.ts 由 ART-FX 依此修改）
- auroraforest：天空地板 '#16202b'；緞帶 ramp ['#2e6b63','#57b3a6','#8fe0d4']、emission ×0.6、
  寬度 ×0.75、高度 +15%、curtain 5→4；地面霧 '#101820'。目標占比 ≤25%。
- lake：主鑰不動（#3D3766 族）；水面深 '#232a4a'、sparkle tint '#aebfff'、銀河帶 alpha .12。
- meadow：風浪週期 6s；光種子 40 枚 instanced quad。
- rainfield：窗光暖 '#ffb26b' 自發光平面；濕地面 sheen 假反射平面 opacity ~.18。
- harbor：石紋 canvas 底 '#6d675e' 縫 '#4a463f' 苔 '#3f5a44' 下三分之一；船晃 amp .06 ω .5；
  海鷗 7 隻；窗燈閃爍保留獎勵 glow 家族（glowStrength .58 fog far 158 不動）。
- snowfield：foam 線 alpha 脈動 .25↔.45 @3s；海煙 60 quad 漂移；木箱木紋 canvas
  '#5a4634'/'#6b5540' 條紋＋鐵件 '#3a3f47'；黎明 grade 不動（#B68488 方向已驗證）。

## §6 流程配方與教訓（沿用）
- 成員 lane 用 `cmd /c "npm run typecheck"`；Start-Process 在成員 lane 被拒；build 一律隊長中央 gate
  （Start-Process npm.cmd recipe）。preview server pwsh-22 @ localhost:4174（serves dist from disk）。
- Chrome headless 埠避開 Hyper-V 禁區：用 :9800/:9801/:9810。CDP driver tools/cdp-run.mjs v3.1，
  exprs 必須 [{name,expr}]、pre[] 無效、注入存檔＝setItem+setTimeout(reload) 後下一 stage 導航。
- vision API 可能仍 429 → 像素取證（vision_dominant_colors 本地計算）為準。
- 本 session spawn 類工具（workflow agent()/subagent）故障：一律用既有成員 send_message 通道。
- 訊息交錯慢性病：ack-once；一切以磁碟文檔對帳，勿考古訊息。
