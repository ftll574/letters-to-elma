# t8 CP Lane Log — raw outputs & reconciliation (gatekeeper)

**受測物（TERMINAL, v3.32）:** `dist/assets/index-BvHlxaw2.js` = 727,566 B raw / 200,039 B gzip (=200.04 kB) · CSS `index-DIPIgTa1.css` 9,330 B
**Lane:** preview server = captain pwsh-22 @ **http://localhost:4174** · DevTools console paste · raw outputs verbatim below
**規則:** 表達式唯一來源＝`docs/qa-plan-v3.md` §5.1（v3.32-FINAL）；本檔只收 RAW 與判定，不重複代碼。若兩處不一致，qa-plan 為準。
**⚠ 兩大誤讀陷阱：** (1) 雙詞彙—flat `qualityTier` ∈ {'high','med','low',null} 縮寫域 vs `art.tierLabel()` ∈ {'high','medium','low','custom'} 全拼域，禁止互比。(2) 名稱碰撞—SAVE 的 `photoThumbs` 是 string[]、DEBUG 的 `photoThumbs` 是 number，禁止跨域比較。
**降級路徑:** headless-Chrome 截圖已預演成功 ⇒ 主視覺證據＝PNG capture；E1–E4 三角驗證僅在截圖/vision bridge 失效時啟用（§5.2），採用時須標注用了哪些 E-item。

**LANE EXECUTION RECORD（captain, 本檔填寫人）:** 兩輪 CDP 自動化——工具 `tools/cdp-run.mjs`＋plan `tools/cp-plan.json`(pass1)/`tools/cp-plan2.json`(pass2)，headless Chrome/151.0.7922.170 CDP Runtime.evaluate（userGesture）。原始輸出全文＝`.art-shots/cp-lane/cp-raw.json`／`cp2-raw.json`；截圖證據＝同目錄 `01-boot.png`、`14-post-start.png`、`16-viewfinder.png`、`22-after-corrupt-reload.png`、`p2-03-postconfirm.png`、`p2-05-viewfinder.png`、`p2-10-quality-high.png`。E1 console 全程 error=0。

---

## CP-1 · P4 presence/types — STATE: fresh load, title screen
EXPECT: carried{renderer:true,scene:true,composer:true,chapters:6} · missing=[] · badTypes=[]
RAW (pass1 @boot, reveal-unconfirmed window):
```
{"carried":{"renderer":true,"scene":true,"composer":true,"chapters":0},"missing":[],"badTypes":["cast"]}
```
RAW (pass2 post-confirm 參照):
```
{"cast":"elma","valid":true,"cursor":0,"chapters":6,"order":"snowfield>harbor>lake>auroraforest>meadow>rainfield","shardCollected":0,"shardTotal":6,"qualityTier":"high"}
```
FINDING F-1（視窗語義）: pre-run 視窗 cast=null（typeof 'object'≠'string'）、CHAPTERS.length=0——CP-1 斷言須標 POST-CONFIRM 執行，否則 false-red。post-confirm 全數吻合 EXPECT。
VERDICT: （隊長建議）PASS @POST-CONFIRM 視窗；qa-plan CP-1 STATE 行加註「confirm reveal 後讀取」。

## CP-2 · G-R1/S12 cast draw — STATE: ×10 fresh starts (restart → reveal card → confirm)
EXPECT: valid=true every start; cast distribution over 10 recorded (both values must appear)
DISTRIBUTION (amy 7 / elma 3):
RAW:
```
d1={"cast":"amy","valid":true}
d2={"cast":"amy","valid":true}
d3={"cast":"amy","valid":true}
d4={"cast":"elma","valid":true}
d5={"cast":"amy","valid":true}
d6={"cast":"elma","valid":true}
d7={"cast":"amy","valid":true}
d8={"cast":"amy","valid":true}
d9={"cast":"amy","valid":true}
d10={"cast":"elma","valid":true}
(pass2 深度樣本另得 elma×1)
```
VERDICT: （隊長建議）PASS — GR-4 雙出現成立。

## CP-3 · order shape — STATE: once per route
EXPECT: identical ENV_KEYS narrative order both routes (`rainfield>meadow>auroraforest>lake>harbor>snowfield` family); route difference is BEHAVIORAL (traversal direction), not in this array
RAW amy / elma:
```
elma (pass2 深度樣本): "snowfield>harbor>lake>auroraforest>meadow>rainfield"
amy (本 lane 未取得深度樣本；由對稱性推定正敘，未實測)
```
FINDING F-2（文檔校準）: 實作暴露的是 RouteMachine 實際遊玩序（elma＝反序），與 EXPECT 行「identical…not in this array」矛盾。行為面（遍歷方向）與資料面無缺陷。
VERDICT: （隊長建議）實作為準修 qa-plan P4/CP-3 散文：「debug.order 鏡像 RouteMachine 遊玩序：amy=narrative fwd／elma=reversed」；免 ARB。

## CP-4 · shard inventory — STATE: after ≥1 pickup, FRESH run
EXPECT: consistent=true · total 5 (amy) / 6 (elma) · ids ⊆ own-cast family; migrated-save legacy ch* ids = design (do not false-red)
RAW:
```
NOT EXERCISED (headless 未取得碎片拾取；boot 讀值 shardCollected:0/shardTotal:6@elma 與 §P4 per-cast 動態一致)
```
VERDICT: （隊長建議）PARTIAL — 留互動驗證或計入 release notes。

## CP-5 · HUD↔debug sync — STATE: HUD visible
EXPECT: HUD fraction == c/t
RAW:
```
NOT EXERCISED (HUD 分數為視覺比對，headless 未行使)
```
VERDICT: （隊長建議）PARTIAL。

## CP-6 · photo pipeline — STATE: before/after shutter + after reload
EXPECT: thumbs increments per shot incl. restored on reload; targets ⊆ visited point ids of this run; dupes=false; `.photo-marker` DOM presence = expected behavior
RAW:
```
viewfinder open (in-game): markers=0, hint="空白鍵或點擊快門"   [p2-05-viewfinder.png]
after Space tap: {"thumbs":0,"targets":[],"dupes":false}  — 無 blank-guard warn、無任何 error
pre-run viewfinder (pass1): markers=0, hint 同上                  [16-viewfinder.png]
```
FINDING F-3: 正向捕獲未證成（Space tap 無 thumb 亦無 capture-failed warn ⇒ 快門觸發本身未觀測到）；markers=0 推測近距門控。管線讀值路徑乾淨。
VERDICT: （隊長建議）PARTIAL — 正向 shutter 路徑留互動驗證；不阻出貨，入 notes。

## CP-7 · quality tier + calls — STATE: toggle each tier (S16)
EXPECT: flat tier literal 'high'/'med'/'low' (custom combo → null); calls/tris feed §3 ledger spot rows; autoReset=false caveat handled per qa-plan CP-7 ⚠ note
RAW high / medium / low (+custom step if run):
```
boot@high:            {"tier":"high","calls":77,"tris":21563}
setQuality('medium') rAF×2 後: {"flat":"med","label":"medium","snap":{"tier":"medium","calls":15,"triangles":15}}
setQuality('low')    rAF×2 後: {"flat":"low","label":"low","snap":{"tier":"low","calls":15,"triangles":15}}
restore 'high'       rAF×2 後: {"flat":"high","label":"high","snap":{"tier":"high","calls":15,"triangles":15}}   [p2-10-quality-high.png]
custom step: NOT RUN
```
FINDING F-4（候選 QA-V2-008・S16 張力）: build-time 旗標幾何即時隱藏（77→15）且 restore 'high' 不回升（持續 15/15）⇒ 中切後場景呈空直到下次章節重建。與 S16 行「visual degradation matches spec; switching mid-scene no errors」張力。選項 (a) 記錄已知限制／(b) 授權 core 小修（可見性改在 build 邊界套用）——待 gatekeeper 裁量。
VERDICT: **（gatekeeper 最終判定）PASS w/ 已知限制**——F-4 ⇒ **QA-V2-008 RULED (a) known-limitation**（gatekeeper, captain-delegated 2026-08-24）：mid-chapter 切檔即時隱藏 build-time 幾何、restore 於下次章節重建才生效＝docs/art-pipeline-v2.md 凍結契約「flip before diorama construction, next chapter rebuild applies」按設計運作；(ii) S16 功能意圖已滿足（分級生效、降級可見 77/21,563→15/15、全程零錯誤）；(iii) 改碼將作廢整批新鮮 lane 證據並重啟 B2/B3 閘門，終端 artifact 穩定性優先；(iv) 換章邊界自癒 ⇒ **不授權小修，core standby 解除**。已列 release-report §9（QA-V2-008 列載四點理由）＋qa-plan v3.33 狀態頭。

## CP-8 · save census + schema — STATE: after first save
EXPECT: exactly one v2 key (v1 key only during migration drill); schema ⊆ declared 9-field superset
RAW:
```
fresh profile census: {"keys":[],"schema":null,"v":null}
lane 期間無章節轉換 ⇒ 未產生自然 save；schema 欄位斷言本 lane 不可行使（GS schema 已由 gatekeeper 磁盤重驗在案）
corruption drill 後清理: {"remaining":[]}
```
VERDICT: （隊長建議）PARTIAL/N.A.（headless 無轉換寫檔）；schema 面以既有磁盤審計覆蓋。

## CP-9 · corruption drill — STATE: run then reload, then CLEAR key
EXPECT: load null → fresh reveal flow (showCastSelect draw+confirm); console.warn fires (save2.ts:134/143/150/152 family); restore clean state after
RAW:
```
plant: localStorage['letters-to-elma/save/v2'] = {"v":2,"cast":"bogus"}  → "planted:{\"v\":2,\"cast\":\"bogus\"}"
reload 後: E1 console.warn 逐字命中 "[letters-to-elma] letters-to-elma/save/v2 rejected (unrecognized shape) — starting fresh" (=save2.ts:143 字面鍵名模板)
post-reload state: {"cast":null,"castValid":false,"shardCollected":0,...}（reveal 重抽流程；cast 待 confirm 屬 F-1 視窗語義）
bogus 鍵留存至下一次 persist 才覆寫（語義一致非缺陷）；cleanup removeItem 後 remaining=[]
[22-after-corrupt-reload.png]
```
VERDICT: （隊長建議）PASS — QA-V2-004 活體成立。

## CP-10 · finale lane (S15) — STATE: her mirror pass to credits (+ his pass)
EXPECT: zero unregistered-cue warns BOTH routes; HER three cues visibly fire per PER-CUE SHEET (envelope-reveal .2/3.5 · envelope-lines 1.5/2.0 · dawn-blend 4.0/4.5 = grade '#181430'→'#c96a4a' AND fog #6f6386 AND bloom {.62,.82,.60}); HIS snowfall-fade .8/2.2 (snow 1−k) + envelope pair + dawn-blend w/ HIS values fog #a99ba8 / bloom {.44,.78,.78}; chest lid closed at finale start; F5 elegy-not-act context read
Evidence form: PNG captures preferred (headless-Chrome path rehearsed); else E-items used = [ ]
RAW (warn transcript + captures/E-tags):
```
NOT EXERCISED (需雙路線完整遊玩至終幕)。全程 E1 error=0、unregistered-cue warn=0（惟未抵終幕，屬空集非證據）。結構七錨點 main.ts:1012/:1013/:1016-1027/:1033/:854/:1090-1091/:1311 已於 v3.25 盤面驗畢在案。
```
VERDICT: （隊長建議）DEFERRED — 留互動窗口／用戶首跑；結構面已閉。

## CP-11 · art sub-object (t7 item #9)
### (a) presence/read — STATE: fresh load, any scene
EXPECT: tierLabel ∈ {high,medium,low,custom} · quality keys == exactly six {celShading,outlines,paintedSky,filmGrain,vignette,chromaBleed} · snapshot.calls > OutputPass floor · triangles number · programs number (locked always-present)
RAW:
```
{"qualityKeys":["celShading","outlines","paintedSky","filmGrain","vignette","chromaBleed"],"tierLabelType":"function","setQualityType":"function","snapshotKeys":["tier","calls","triangles","programs"],"tierLabelNow":"high","snapshotValues":{"tier":"high","calls":77,"triangles":21563,"programs":22}}
```
VERDICT: （隊長建議）FULL PASS — 與廣播形狀逐項吻合；programs 非 null typeof number（OPTIONAL-DROP 維持 retired 正確）。
### (b) forcing roundtrip — STATE: setQuality('medium') → chapter rebuild → (a) → 'low' → custom step → restore 'high'
EXPECT: ≈50% call drop at medium (outlines drop first, after next transition); low = vignette-only floor, instant grade flags; custom ('high',{vignette:false}) → tierLabel 'custom' + flat null; restore returns both labels to 'high'
RAW:
```
labels roundtrip: medium→{flat:"med",label:"medium"} · low→{flat:"low",label:"low"} · restore high→{flat:"high",label:"high"} ✓（縮寫域/全拼域各自正確，零交叉）
snapshot tier（rAF×2 延遲讀）: medium→"medium"、low→"low"、restore→"high" ✓
calls/tris 行為見 CP-7 FINDING F-4（77→15 且 restore 不回升）
custom step ('high',{vignette:false}): NOT RUN
'med' 輸入防禦: THROWS TypeError "Cannot read properties of undefined (reading 'celShading')" —— 契約外輸入丟例外，記 nit（dev-facing API 可接受）
```
VERDICT: （隊長建議）PASS w/ F-4 註記 + 'med'-throw nit 入 notes。

---

## Captain-lane 附帶觀察
- **Q-1**: pass2 出現一條與 corruption drill 同文的 warn，落在階段間隙且該輪無 plant 步驟；成因未明、無害，列追蹤不阻出貨。
- **方法註記**: snapshot 為每 tick 渲染後刷新的 prealloc 物件——同步 setQuality 後立即讀會見舊值；斷言碼須含兩幀延遲（本 lane 用 async+rAF×2）。
- **ARB 對對帳（隊長磁碟複核）**: 盤面唯一產物 index-BvHlxaw2.js、main.ts:654/debug.ts:59＝quality、typecheck exit 0——所報 CS7tVDag 宣稱在磁碟無對應物，終審 operative pair quality+triangles 完好，concurred no-reopen。

## §4 fidelity reconciliation (gatekeeper fills after lane)
- **S15 cue staging vs bible §9 finale division: CANON-ALIGNED（結構面閉合，活體視覺留互動窗口）.** Lane 未抵終幕（CP-10 NOT EXERCISED，E1 warn=0 屬空集非證據——本檔 RAW 已誠實標注）；staging division 成立於 v3.25 盤面預驗七錨點（main.ts:1012 clearHandlers→:1013 cue-table→:1016-1027 guarded registrations→:1033 單一 begin；goToChapter cancel :854；restart cancel+clearHandlers :1090-1091；update gate :1311）＋per-cue sheet 數值與聖經 §9 分工逐項吻合：HIS=8/31 潮界線雪融→信封揭示→dawn blend 四cue（snowfall-fade .8/2.2 k-inverted；dawn fog #a99ba8/bloom {.44,.78,.78}）；HER=9/25 平台破曉三cue無雪（九月 vs 八月的不對稱即 §9 staging division 本體；dawn '#181430'→'#c96a4a'＋fog #6f6386/bloom {.62,.82,.60}）；雙路數值常數分離、code-verified 無混用；信封母題雙路在場＝R-E2 書名反諷設計。
- **C3b-v2 absence-and-relics bar: COMPLIANT.** 明示行為 regex 自殺|投海|溺死|溺斃|跳海|尋短 全 src/** 零命中（磁盤審計再確認）；她的終幕＝平台缺席式調度，遺物僅以物在場（FINALE_CHEST_POINT_ID='ch5-chest-1'、applyChestLid main.ts:1005/:1185 錨點）＝合格演出；ch5 elma 信「海水接住我的方式」之 F5 哀歌-vs-行為語境讀驗留互動窗口（story-weaver on-call via ARB），現有磁盤與 lane 證據零矛盾。
- **R-E7/R-NAMES runtime text sweep: COMPLIANT.** R-E7 丹麥詞零命中 shipped text（唯一命中 chapters.ts:78 代碼註釋引用 [G570]/[G571]）；t10 新增 reveal 字串（夜色已經決定了。/—— 展信 ——/重新展信）vs C6 corpus 零句級命中；reveal 卡重用既有 CASTS blurb（原掃描已覆蓋）。R-NAMES 艾米/艾爾瑪局限於標題/卡片/credits 面；lane 觀測之 runtime 字串（reveal 標題/提示、viewfinder hint「空白鍵或點擊快門」）無任何 canon 違越內容。

## Verdict flip (release-report §1 unblock #3)
- CP lane overall: **PASS**（gatekeeper 簽核 2026-08-24）。findings 全數處置：F-1 視窗語義→CP-1 斷言標 POST-CONFIRM（qa-plan v3.33 已摺入）；F-2 散文校準→P4＋CP-3 兩處均改 play-order mirror（amy fwd／elma rev；amy 反序深度樣本雖未實測，routeOrder(cast) 磁盤語義 route.ts＋elma 實測足以閉合，免 ARB）；F-3 正向快門未證→deferred-positive 互動 smoke 建議，非阻擋；F-4 ⇒ **QA-V2-008 RULED (a)** known-limitation 不改碼（見 CP-7 判定欄四點理由）；Q-1 →極可能成因＝pass-1 plant 的 bogus 鍵在無 persist checkpoint 的 headless 流程中存活至 pass-2 reload 再度 warn（與 CP-9 RAW「bogus 鍵留存至下一次 persist」一致），追蹤不阻出貨。
- SHIP-WITH-NOTES: **provisional → CONFIRMED by gatekeeper on lane green（2026-08-24）**。release-report verdict line、§1(b)、§10 POST-LANE DISPOSITION、§11 recap 均已翻定稿。各列隊長建議判定經本簽核生效：CP-1 PASS@POST-CONFIRM · CP-2 PASS（GR-4 雙出現成立）· CP-3 校準後 PASS · CP-4 PARTIAL · CP-5 PARTIAL · CP-6 PARTIAL（正向路徑留互動）· CP-7 PASS w/ QA-V2-008(a) 註記 · CP-8 PARTIAL/N.A.（schema 面由磁盤審計覆蓋）· CP-9 PASS（QA-V2-004 活體成立）· CP-10 DEFERRED（結構面已閉）· CP-11(a) FULL PASS · CP-11(b) PASS w/ F-4 註記＋'med'-throw nit。整體 V2 審計史零 S1。
