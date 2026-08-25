/**
 * 《致艾爾瑪的信 Letters to Elma》— narrative data v2 (dual-route)
 * Owner: story-weaver · Contract: docs/data-contract-v2.md (FROZEN 2026-08-24,
 * countersigned by core-engineer). Engine composes route order (amy forward /
 * elma reverse, incl. within-chapter traversal); this file NEVER encodes order.
 *
 * Canon source: docs/story-bible-v2.md (lore-keeper t1). Beat citations use the
 * bible's source tags: [G570]/[G571] = official first-press letter texts (via fan
 * translation), [G838]/[G847] = official Elma-diary texts (via fan translation),
 * [WIKI-JA]/[WIKI-EN] = encyclopedic facts, BLOG-E/BLOG-O = fan-analysis hubs.
 * Slot numbers refer to the bible §3.1 14-slot mirror-pairing table.
 *
 * COPYRIGHT HARD RULES: all letter/diary/shard bodies are ORIGINAL zh-Hant prose
 * inspired by the themes of Yorushika 『だから僕は音楽を辞めた』 / 『エルマ』 and
 * their official setting documents. ZERO lyrics, zero sentences from any fan
 * translation, zero official-subtitle 『』 phrasing beyond factual track-title
 * citation. Intertext figures (Darger, Buson, Liszt) appear as factual mentions,
 * never quotations. Names 艾米／艾爾瑪 are playable narrator-personae inside the
 * written documents (letters/diary) per story-bible-v2 §9 R-NAMES (v2.0-r1,
 * supersedes design-vision.md canon ruling #2); outside play text they stay
 * confined to title/cards/credits. Amy's ending method is never stated outright
 * (E-3 soft flag); Elma's mirrored act is rendered strictly as elegy through
 * light and found objects.
 */

import type { CharacterKey, EnvKey, MotifKey } from '../core/types';

/** One cast's side of a message point: card heading + original prose body. */
export interface LetterSide {
  /** Letter window title, zh-Hant. */
  title: string;
  /** Letter paragraphs, zh-Hant (authoring bar: 3–4 short paragraphs). */
  body: string[];
}

export interface MessagePointDataV2 {
  /** Stable id — v1-compatible, feeds save-v2 shards[] migration. */
  id: string;
  /** HUD prompt label, zh-Hant ≤ 12 chars (shared by both casts). */
  label: string;
  /** Per-cast letter. Engine reads letters[cast]; shipped data fills BOTH. */
  letters: Partial<Record<CharacterKey, LetterSide>>;
  /** Optional audio/visual cue override; defaults to chapter/env mood. */
  motif?: MotifKey;
  /** Sanctioned asymmetry escape hatch: point exists only in that cast's run. */
  onlyIn?: CharacterKey;
}

export interface ChapterTitles {
  /** zh-Hant chapter title shown on the intro/outro cards. */
  title: string;
  /** Factual JP track title cited as subtitle (canon ruling #3). */
  subtitle: string;
}

export interface ChapterDataV2 {
  id: string;
  envKey: EnvKey;
  /** Required for BOTH casts; validated in adaptChapters (build-time error if incomplete). */
  titles: Record<CharacterKey, ChapterTitles>;
  /** Intro line on chapter entry, per cast. */
  intro: Record<CharacterKey, string>;
  /** Outro line riding the fade-out, per cast. */
  outro?: Record<CharacterKey, string>;
  points: MessagePointDataV2[];
}

/**
 * Six chapters, array order = AMY's outward journey (Year X).
 * ELMA's run (Year X+1) traverses the SAME array reversed — her framing is the
 * retrospective retelling: she reads his story from its final page backwards,
 * from the sea where it ended to the rainy platform where it began.
 */
export const CHAPTERS: ChapterDataV2[] = [
  // ─────────────────────────────── ch0 · rainfield ───────────────────────────────
  // Dominant slot-pair 01 (frame devices: his box-top address vs her train window);
  // slot-13 threshold accent. Beats: prev-year 8/8 moonlit flight [G571]; letters
  // begin 3/14 [G570]; departure 4/10 [G571]; her 3/14 Copenhagen border crossing
  // [G838]; box reaches grandmother's home in deep autumn [G847 X追憶8].
  {
    id: 'prologue',
    envKey: 'rainfield',
    titles: {
      amy: { title: '出發的雨夜', subtitle: '八月、某、月明かり' },
      elma: { title: '東行的車窗', subtitle: '車窓' },
    },
    intro: {
      amy: '雨下得很輕，像是怕吵醒什麼。',
      elma: '故事要從最後一頁讀起。這一次，由我往回走。',
    },
    outro: {
      amy: '列車啟動。那句再見，沒有說出口。',
      elma: '車窗上的雨痕往後跑。原來他的第一頁，是我的最後一站。',
    },
    points: [
      {
        id: 'ch0-bench-1',
        label: '月台長椅',
        letters: {
          amy: {
            title: '夏天的盡頭',
            body: [
              '親愛的艾爾瑪：我在月台長椅上坐下來，把時刻表折成很小的一塊。上面所有的班次都往北，沒有一班開回昨天。',
              '去年夏天逃出來的那個晚上，我騎著腳踏車穿過樹影，月亮圓得不像話。那時我就決定了——當夏天結束的時候，一切一起結束。一年，剛好夠把一件事做完。',
              '雨落在遮棚上，噠、噠、噠。我數著，像以前數拍子那樣。數著數著就不害怕了。',
            ],
          },
          elma: {
            title: '長椅的另一端',
            body: [
              '給艾米：我坐在你坐過的位置。木頭被雨泡得發深，不知道是不是同一年留下的顏色。',
              '信裡你說，出發那天你誰也沒有約。現在我知道了——因為你要約的人，一年後才收到地址。',
              '我把傘收起來。淋一點你的雨，應該不算失禮。',
            ],
          },
        },
      },
      {
        id: 'ch0-case-1',
        label: '留下的琴盒',
        letters: {
          amy: {
            title: '行李的重量',
            body: [
              '打包清單：墨水瓶、鋼筆、相機、木吉他，還有那口裝滿詩和樂譜的木箱。秤重的時候，行李意外地輕。',
              '真正放不下的東西一件都帶不走：舞台的燈、掌聲的形狀、還有寫不出來的那些歌。它們太輕了，輕到一放手就飄走。',
              '留下的是舊的我。帶走的，是想親眼確認一次的東西。',
            ],
          },
          elma: {
            title: '你帶走的與留下的',
            body: [
              '給艾米：清單我抄下來了，貼在日記內頁。墨水瓶、鋼筆、相機、吉他、木箱——原來一個人的最後一年，可以整理得這麼乾淨。',
              '你在海邊留下的背包我見過了。原來最後陪你的，還是這幾樣。',
              '下次打包的時候，記得把最重要的放在最上面。這次換我學你。',
            ],
          },
        },
      },
      {
        id: 'ch0-ticket-1',
        label: '單程車票',
        letters: {
          amy: {
            title: '沒有歸期的票',
            body: [
              '售票員問我要去哪裡。我說出那個北方的國家，唸起來像在念別人的故事。他沒有問我什麼時候回來。',
              '也許我的臉看起來就不像會回來的人。也好——歸期是一種負擔，我已經決定不再背任何會過期的東西。',
              '艾爾瑪，這不是逃跑。是去找一樣還沒弄丟乾淨的東西。',
            ],
          },
          elma: {
            title: '兩張向東的票',
            body: [
              '給艾米：列車從大城出發往東，驗護照的時候我才發現，國境早已落在身後。你信裡寫過類似的瞬間——原來有一種界線，要回過頭，才看得出它畫在哪裡。',
              '我的票根和你的一樣，都是單程。差別只在：你的一年是最後一年，我的這一年，是用來把你讀完的。',
              '窗外開始下雨了。很好，天氣跟你出發那天對上了。',
            ],
          },
        },
      },
      {
        id: 'ch0-note-1',
        label: '未寄的字條',
        motif: 'rain',
        letters: {
          amy: {
            title: '第一封信的第一行',
            body: [
              '三月十四日，我在六疊大的房間裡開始寫信。收件人寫了名字，地址欄空著——反正這些信哪裡也不去。',
              '墨水要省著用。字寫小一點，行距窄一點，這樣一句話可以活得更久。',
              '艾爾瑪，寫給不會讀到的人，反而是自由的。所有不敢說的，都變成了文體。',
            ],
          },
          elma: {
            title: '箱子抵達的那天',
            body: [
              '給艾米：深秋，外婆家的門口多了一口木箱，附了一張陌生人的字條，說是在北方海邊撿到，照箱裡的地址寄來了。',
              '我們相遇的那間咖啡館，露台已經拆掉了，圍起來準備蓋新樓。世界的記性比我們想的還要短。',
              '從讀完那些信的那天起，夜裡總覺得看得見一些影子。我不怕。那是你說過的話，還在走。',
            ],
          },
        },
      },
    ],
  },

  // ─────────────────────────────── ch1 · meadow ───────────────────────────────
  // Dominant slot-pair 03 (shared 「、某、」 grammar: moonlight ↔ heart-fireworks);
  // slot-08 pigment accent (his window-tears → her body). Beats: August day-fields
  // and night-flight landscapes [G571]; her evening-calm rewriting of his August
  // [G847]; balcony fireworks semicircle (Japan memory) §2.2; her photo-spot
  // matching 3/22 [G838].
  {
    id: 'meadow',
    envKey: 'meadow',
    titles: {
      amy: { title: '夏末草原', subtitle: '五月は花緑青の窓辺から' },
      elma: { title: '晚風與花', subtitle: '夕凪、某、花惑い' },
    },
    intro: {
      amy: '草原比記憶裡的任何一首歌都安靜。',
      elma: '傍晚的風停下來，草浪睡著了。',
    },
    outro: {
      amy: '暮色降下，螢火升空，像倒放的星。',
      elma: '煙火只看得見一半。原來美麗本來就是半個。',
    },
    points: [
      {
        id: 'ch1-wind-1',
        label: '草浪的方向',
        letters: {
          amy: {
            title: '風有了形狀',
            body: [
              '出了車站走很久，草原就開始了。沒有圍牆，沒有舞台，只有草一路鋪到天邊。',
              '風過的時候，草浪一格一格亮起來又暗下去，像有人用手掌撫過一面巨大的琴。我看著看著，發現自己並不想把它寫成歌。',
              '我只是想把它看清楚。很久以來的第一次。',
            ],
          },
          elma: {
            title: '走在你的步伐裡',
            body: [
              '給艾米：傍晚起不了風，草全部站著不動，像在聽什麼。這種時辰你們叫它夕凪——連海都會累的時間。',
              '我照著信裡描述的角度走：先順光，再逆光，最後停在草比你高的地方。模仿一個人的走路方式，原來是最誠實的想念。',
              '遠處有花的顏色浮上來，分不清是記憶還是眼前。',
            ],
          },
        },
      },
      {
        id: 'ch1-firefly-1',
        label: '低空的螢火',
        motif: 'fireflies',
        letters: {
          amy: {
            title: '會回應的光',
            body: [
              '入夜之後，草叢深處浮起細小的光。一明，一暗，像誰撒了一把沒寫完的字。',
              '我停下腳步，牠們並不躲；舉起手，有一隻繞著指尖停了一下才飛走。被注視而不逃走——這種感覺，想借給妳一份。',
              '月光從雲縫漏下來的時候，我忽然懂了所謂乾淨的光：它只負責照亮，不要求任何回報。',
            ],
          },
          elma: {
            title: '只屬於夜晚的',
            body: [
              '給艾米：影子只在晚上出現，白天什麼都沒有。今天傍晚，陽台的記憶突然回來了——那年煙火被大樓擋住，我們只看得見半圓。',
              '你當時說，看不到的那一半才是最美的。我一直記得這句話，雖然你可能只是隨口說說。',
              '草叢裡有光升起來，一明一暗。我伸手，牠繞過我的指尖，像繞過你的一樣。',
            ],
          },
        },
      },
      {
        id: 'ch1-camera-1',
        label: '第一張照片',
        letters: {
          amy: {
            title: '用取景框代替五線譜',
            body: [
              '在鎮上買了一台二手相機。老闆說快門有一點慢，「但是黃昏的東西都跑不掉」。我很喜歡這句不太可靠的保固。',
              '第一張拍的是草原盡頭的樹。沖洗出來看了很久：歪的、過曝的、什麼技巧都沒有——卻像一句完整的話。',
              '原來不寫音符也可以保存一個下午。照片收進信封了，就是妳手上那張。',
            ],
          },
          elma: {
            title: '把地平線對回去',
            body: [
              '給艾米：我拿著你的照片去找同一棵樹。找到了——比你拍的更歪一點，因為路過的牛移動了我的耐心。',
              '按下快門的那瞬間，我大概知道你為什麼迷上這件事：把世界框起來，它就暫時不會消失。',
              '沖印店的老闆問我要不要修片。我說不用，歪掉的部分才是重點。',
            ],
          },
        },
      },
      {
        id: 'ch1-dusk-1',
        label: '白夜的邊緣',
        letters: {
          amy: {
            title: '為什麼不停留',
            body: [
              '這個季節的天黑得很慢。十點了，天邊還留著一線蜜色的光。',
              '五月曾經有過這種顏色的眼淚。那時我把一種有毒的綠色顏料寫進歌裡，因為美得不講道理的東西，往往都有毒。妳後來替我把那個顏色流出來了。對不起。',
              '所以我往前走，把美好收進口袋而不是留在身後。停留是需要資格的，我怕我申請不過。',
            ],
          },
          elma: {
            title: '捨不得天黑',
            body: [
              '給艾米：十點了天還亮著。旅館的房東說，再往北一點，太陽根本不下山。',
              '我每天早上在破陽台上重讀你的信，讀完才出門。這儀式沒有實際作用，就像天邊那道光沒有實際作用——但沒有它們，我大概走不到今天。',
              '眼淚下來的時候我想起你寫過的顏料。原來那種綠，真的會從眼睛流到臉頰。',
            ],
          },
        },
      },
    ],
  },

  // ─────────────────────────────── ch2 · auroraforest ───────────────────────────────
  // Dominant slot-pair 10 — the church-instrumental mirror (bible §1.8): his 5/6
  // Lund rain-shelter doorway [G571, incl. pickpocket stealing spare ink] vs her
  // 7/22 Gotland forest church, widow reunion at the husband's grave [G847;
  // arbitration E-1 adopted]. Also: Lund cathedral clock 4/20; her pew-imitation
  // 3/23 [G838]; slot-11 voice accent (パレード/声); her 7/30 dream [G847].
  {
    id: 'aurora',
    envKey: 'auroraforest',
    titles: {
      amy: { title: '北方的教堂', subtitle: 'パレード' },
      elma: { title: '森裡的教會', subtitle: '森の教会' },
    },
    intro: {
      amy: '森林把腳步聲借走了，作為入場費。',
      elma: '樹很高。高到悲傷在這裡要排隊。',
    },
    outro: {
      amy: '極光熄滅的方式，像有人輕輕收起一匹布。',
      elma: '蠟燭沒有吹熄。有些火是留給下一個人的。',
    },
    points: [
      {
        id: 'ch2-pine-1',
        label: '針葉之下',
        letters: {
          amy: {
            title: '安靜得聽見心跳',
            body: [
              '走進針葉林，世界把音量轉小。松針一層一層吸掉腳步聲，連呼吸都變得鄭重。',
              '在盧德的小教堂躲過雨，也在那裡被人摸走了現金和備用的墨水。從那天起每個字都要省著寫——小偷大概不知道，他偷走的是我半年的遺言。',
              '安靜不是空無一物。安靜是只剩下最重要的東西還在響。',
            ],
          },
          elma: {
            title: '坐在你坐過的位置',
            body: [
              '給艾米：你在信裡寫過，進教堂只是為了坐下。今天我也進去了，挑了第三排靠走道——猜的。猜錯也沒關係，反正椅子記得的不是我。',
              '石頭的涼從椅面透上來。原來你躲避人群的方法，是躲進更古老的安靜裡。',
              '我也學會了：安靜的時候，心跳就是唯一的伴奏。',
            ],
          },
        },
      },
      {
        id: 'ch2-curtain-1',
        label: '天空的帷幕',
        motif: 'aurora',
        letters: {
          amy: {
            title: '只為一人升起的幕',
            body: [
              '夜半，林間空地上方，綠色的光緩緩展開，像劇場的帷幕被看不見的手拉開。',
              '從前站在台上我最怕拉幕的一瞬間。今晚整座天空為我一個人演出——沒有人售票，也沒有人等著鼓掌。喉嚨深處有很多話正在成形，像一支只有我自己聽得見的遊行。',
              '散場的時候，光收束成細細一條退回夜裡。原來謝幕不需要掌聲。',
            ],
          },
          elma: {
            title: '夢裡的隊伍',
            body: [
              '給艾米：昨晚夢到你。我跟著你走進一座森林教堂，旁邊有一棵開滿紅花的細瘦樹。你沒有回頭，但走得很慢，慢到確定我跟得上。',
              '後來場景換了：一片月亮照著的海，我用沙堆你的人臉，堆好了就塌，塌了再堆。醒來的時候，咖啡館的露台正在下雨。',
              '極光今晚也出來了。它在天上走的樣子，很像一支安靜的隊伍。',
            ],
          },
        },
      },
      {
        id: 'ch2-cabin-1',
        label: '無人的燈',
        letters: {
          amy: {
            title: '林中的小教堂',
            body: [
              '步道旁有一座很小的木造教堂，看樣子已經沒人在用，門卻沒有上鎖。窗台上留著一盞點亮的油燈。',
              '我沒有吹熄它。躲雨的那扇教堂門也曾經這樣為陌生人開著——這個世界上有一種善意，專門做沒有署名的生意。',
              '艾爾瑪，如果有一天妳看到這裡：請記得真的有人相信陌生人會來。我打算把這個相信，也裝進木箱。',
            ],
          },
          elma: {
            title: '墓園的花',
            body: [
              '給艾米：森林深處的教會，墓園裡有一座刻著單字的墓——只刻了「男人」。渡輪上遇到過的那位夫人跪在前面，擺花、點蠟燭、禱告。',
              '她也認得你。她給我看過照片：三個笑著的人。她對我說了謝謝，明明該說節哀的是我。',
              '我把蠟燭留到熄。有些火是別人點的，輪不到我們吹。',
            ],
          },
        },
      },
      {
        id: 'ch2-breath-1',
        label: '發光的呼吸',
        letters: {
          amy: {
            title: '太近的天空',
            body: [
              '極光最盛的時候，呼出的白氣微微染上了綠。我愣了一下，又呼了一次。還是綠的。',
              '四月在大教堂看過天文鐘——時間在那裡是被行星推出來的，一格一格，慢得心安理得。今晚的天空也是一座鐘，只是指針換成了光。',
              '分不清是夜太冷還是天空太近。有些事只要發生過，就算數。',
            ],
          },
          elma: {
            title: '嚥回去的話',
            body: [
              '給艾米：冷空氣裡呼吸會現形，一小團一小團的。我試著對著夜空說那句話，說到一半又嚥回去——話走到喉嚨深處就被接住了。',
              '神好像住在喉嚨底下。祂收下了那句話，保管費是沉默。',
              '呼出的白氣散了。就當作說完了。',
            ],
          },
        },
      },
    ],
  },

  // ─────────────────────────────── ch3 · lake ───────────────────────────────
  // Dominant slot-pair 02 (direct answer: his confession vs her chase) + slot-05
  // waystation accent. Beats: 藍二乗 written 3/21 in the six-tatami room, poem with
  // 80 characters left [G570]; Linköping 5/17 [G571]; her 4/5 rail failure
  // stranding in the lake town + Buson-following-Bashō discovery (= her model for
  // imitation) [G838]; 湖の街 inst stillness.
  {
    id: 'lake',
    envKey: 'lake',
    titles: {
      amy: { title: '鏡湖', subtitle: '藍二乗' },
      elma: { title: '湖底的歌', subtitle: '憂一乗' },
    },
    intro: {
      amy: '天空掉進水裡，沒有碎。',
      elma: '湖水很平。平得像在等誰沉下來。',
    },
    outro: {
      amy: '風起，湖水皺了，星星才想起自己該在天上。',
      elma: '離開的時候回頭看，湖還是完整的。少掉的好像是我。',
    },
    points: [
      {
        id: 'ch3-still-1',
        label: '不動的水',
        motif: 'lake',
        letters: {
          amy: {
            title: '上下顛倒的世界',
            body: [
              '湖平靜得過分，星星在水裡也有一份，一模一樣，連閃爍的方式都相同。',
              '我沿著岸走了很久，想找出上下兩個世界的破綻，結果只找到自己——站在中間那條細細的線上。',
              '艾爾瑪，後來我發現，我寫的每一首其實都是同一首：通通都在寫妳。這算才華還是病，我至今沒有結論。',
            ],
          },
          elma: {
            title: '在水底追你',
            body: [
              '給艾米：鐵路壞了，我被留在湖邊的小鎮。計畫外的一天，什麼都不能做，只能看湖。',
              '你的信裡有一種往下潛的語氣。今天我看懂了——你一直在水底往前游，追一個還沒出現的和聲。我在岸上追你，追成倒影。',
              '明天鐵路修好就要走了。湖會記得有人來對過焦距嗎？',
            ],
          },
        },
      },
      {
        id: 'ch3-stars-1',
        label: '雙重星空',
        motif: 'lake',
        letters: {
          amy: {
            title: '數星星的方法',
            body: [
              '我開始數星星，數到一半忘了哪些算過，只好從頭再來。',
              '後來換了方法：把每一顆都想成一封寫了沒寄的信。這樣就不用計算總數，只需要確認——它們都在，一直都在。',
              '活頁紙只剩八十個字的份量了。天亮之前，我把整整一座湖數成了存摺。',
            ],
          },
          elma: {
            title: '走在足跡上的人',
            body: [
              '給艾米：旅館書架上有一本談俳句的舊書。裡面說，曾經有人沿著前一位大師的足跡把路重新走了一遍——不是為了超越，是為了確認那些句子真的長在路上。',
              '原來我不是第一個做這種事的人。這個發現讓我鬆了好大一口氣：模仿不是墮落，是一種古老的閱讀法。',
              '今晚的湖面上星星有兩倍多。你的那份，我替你看。',
            ],
          },
        },
      },
      {
        id: 'ch3-boat-1',
        label: '陸地上的舟',
        letters: {
          amy: {
            title: '草地上的小舟',
            body: [
              '離湖很遠的草地深處擱著一艘藍色小舟，船底乾乾的，邊緣長了一圈草。',
              '明明哪裡也去不了，我還是跨進去坐了一會兒，握住那支不知道指向哪裡的槳，輕輕划了幾下空氣。',
              '有趣的是，我真的感覺到一點點前進。夢裡的事拿到白天來做，好像也沒有不行。',
            ],
          },
          elma: {
            title: '不划的船',
            body: [
              '給艾米：同一艘船。我認得出來，因為你信裡提過船底的草圈——一年了，草只是換了一批，形狀沒變。',
              '我也坐進去了，但沒有划。想再聽一次你哼歌的樣子，哪怕走音的那種。這個願望太小了，小到神可能忘記登記。',
              '坐到腿麻才下船。原來等待也有重量。',
            ],
          },
        },
      },
      {
        id: 'ch3-name-1',
        label: '名字的回音',
        motif: 'lake',
        letters: {
          amy: {
            title: '被改了一個音的名字',
            body: [
              '夜深無人，我對著湖面喊妳的名字。聲音貼著水滑出去，過了很久才回來。',
              '回音把那三個字輕輕改了一個音，聽起來更像一句問候，而不是名字。也許名字本來就該是問候的一種。',
              '我又喊了自己的。湖沒有回答，只是把我那份也悄悄收下了。',
            ],
          },
          elma: {
            title: '練習簽名',
            body: [
              '給艾米：我在便條上練習簽名，簽的是你給我的那一個。一筆一劃都不像我的字，卻越寫越像我。',
              '你造出這個名字的時候，大概是希望有一個女孩可以哭、可以膽小、可以把詩寫得很好，而不用道歉。收到。正在努力達標。',
              '湖把名字送出去又還回來。還回來的時候尾音軟軟的，是你唸的方式。',
            ],
          },
        },
      },
    ],
  },

  // ─────────────────────────────── ch4 · harbor ───────────────────────────────
  // Dominant slot-pair 07 — the DIRECT PLOT HANDOFF: his rain-cleared town poem
  // left unwritten (June) vs her completing it on 6/30 [G838]. Accents: slot-09
  // twilight (his busking humiliation 6/26 — verdict paraphrased, never quoted
  // [G571]; her hollow); slot-04 café pair; Darger essay 5/29 [G571]; 8/25 blue-sky
  // waiting [G571]; ferry widow + photo of three + "Tack" 7/5; ring-wall bench
  // 7/12; greed confession 7/18; tasteless food 5/15 [G838]. Letters were NEVER
  // mailed (E-2) — his post point reframed accordingly.
  {
    id: 'harbor',
    envKey: 'harbor',
    titles: {
      amy: { title: '雨晴之前的街', subtitle: '六月は雨上がりの街を書く' },
      elma: { title: '雨終於晴了', subtitle: '雨晴るる' },
    },
    intro: {
      amy: '小鎮把顏色都掛在了窗外。',
      elma: '這座城的雨，下得跟你的六月一樣久。',
    },
    outro: {
      amy: '渡輪向北，小鎮的燈火縮成一枚別針。',
      elma: '積雨雲散開的聲音，像很遠的地方有人在鼓掌。',
    },
    points: [
      {
        id: 'ch4-houses-1',
        label: '彩色的房子',
        letters: {
          amy: {
            title: '重新調準的顏色',
            body: [
              '港口的小鎮把房子漆成各種顏色：赭紅、鵝黃、墨綠，一棟挨著一棟，像終於調準的和弦。',
              '旅店的燈下讀到一個人的事：他寫了一萬五千頁的長篇，生前沒有人讀過一頁。原來世界一直有人在做沒有觀眾的事，而且做得理直氣壯。',
              '艾爾瑪，「日常」並沒有消失。它只是在世界的別處好好過著——這句話借給妳。',
            ],
          },
          elma: {
            title: '難吃的晚餐',
            body: [
              '給艾米：這裡的菜餚被你嫌棄過，我今天親自驗證了，你的味覺沒有說謊。可是我吃得很乾淨——餓到一定程度，批評會先陣亡。',
              '彩色的房子在雨裡顏色會變深：赭紅沉成成磚，鵝黃沉成奶油。你挑的日子比較好，你來的時候是晴天吧。',
              '有人澆花，有人補漁網。沒有人抬頭看我，也沒有人防備我。外鄉人的身分，兩年通用。',
            ],
          },
        },
      },
      {
        id: 'ch4-alley-1',
        label: '躲雨的街燈',
        motif: 'rain',
        letters: {
          amy: {
            title: '來不及的那首詩',
            body: [
              '又是和出發那晚幾乎一樣的雨。這一次我剛好走到一盞街燈下面——銅綠色的燈罩，光圈剛好罩住一個人和一個背包。',
              '雨停的那一刻，石板路整條亮起來，像剛寫好的一頁。我知道那首詩來不及了。六月的街道只肯濕一次，錯過就永遠是別人的風景。',
              '艾爾瑪，如果有一天妳替我站在這裡，拜託妳，替我把那首寫完。',
            ],
          },
          elma: {
            title: '替你寫完',
            body: [
              '給艾米：我在這個街燈下面站了很多天。你的信寫到雨停就停了，像被誰按住的句子。',
              '今天傍晚，雲裂開了。金色的光斜斜切進巷子，蒸汽從石板上冒起來——就是這個。我掏出筆記本，手抖得厲害，一個字一個字把你沒寫完的那首，替你寫完了。',
              '寫完抬頭，巷子裡沒有人。鼓掌的工作交給了積雨雲。',
            ],
          },
        },
      },
      {
        id: 'ch4-harbor-1',
        label: '清晨的漁市',
        motif: 'sea',
        letters: {
          amy: {
            title: '一杯不用名字的咖啡',
            body: [
              '清晨的漁市比任何地方都醒得早。碎冰上的魚閃銀光，蒸汽從湯桶裡直直升上去。',
              '攤主看我發呆，遞來一杯熱咖啡，沒問名字也沒問來歷。我曾經在藍天下等過一個人，等到把想說的話全部收回口袋——人潮裡的等待是不作聲的。',
              '捧著那杯咖啡忽然很想哭，當然沒有。人間煙火比任何和聲都溫柔。',
            ],
          },
          elma: {
            title: '三個笑著的人',
            body: [
              '給艾米：渡輪上又遇到那位夫人。她翻出一張照片：三個年輕人靠在欄杆上笑，其中一個側臉，很像你信裡描述的你——年輕一點，還會大笑的版本。',
              '她指著照片說了謝謝。不知道是謝謝我聽她說話，還是謝謝命運把她認識的人一個一個送到她船上。',
              '下船的時候我也學她說了那句謝謝。發音不標準，但她笑了。',
            ],
          },
        },
      },
      {
        id: 'ch4-lighthouse-1',
        label: '燈塔的理由',
        letters: {
          amy: {
            title: '不求回應的光',
            body: [
              '黃昏在城牆邊唱歌給陌生人聽。有一個人從頭聽到尾，我以為遇到了知音——他聽完只說了四個字，說這是首無聊的歌，然後走了。',
              '那個黃昏的顏色我一輩子忘不掉：天和夜糊在一起，分不出界線，像有人把兩種絕望調成同一種色號。',
              '下山路上經過燈塔。管理員說，海太大，總要有一盞亮著。艾爾瑪，我想通了——發光的意義不在被看見，在於海太大。',
            ],
          },
          elma: {
            title: '城牆上的坦白',
            body: [
              '給艾米：今天走到你信裡的長椅了。城牆、海、能把人曬成蜂蜜色的光——你沒有騙我。',
              '坐在你的位置上，我要向你坦白一件事：我羨慕過你。想要被很多人聽見、想要名字被印在封面上的那種羨慕。你把舞台讓掉的時候，我在心裡偷偷撿起來過。',
              '說出來之後輕多了。燈塔在海的另一端亮著。它大概早就知道：人人都想被看見，這不丟臉；丟臉的是假裝不想。',
            ],
          },
        },
      },
      {
        id: 'ch4-post-1',
        label: '最北的郵戳',
        letters: {
          amy: {
            title: '一定會到的',
            body: [
              '小郵局的窗口只容得下兩隻手。我站在窗口前面很久，最後什麼都沒有寄。',
              '艾爾瑪，這些信從第一天起就不是用寄的。它們會躺進木箱，跟照片和樂譜在一起，等一個願意幫忙的陌生人，等一個秋天。',
              '郵務士蓋章的聲音篤、篤、篤，是替別人響的。我的信不需要郵戳——需要的是妳有一天打開箱子的聲音。',
            ],
          },
          elma: {
            title: '不用寄的信',
            body: [
              '給艾米：我終於懂了你為什麼一封都沒有寄。有些信的用途不是傳達，是保存——把說話的人，按當時的樣子存下來。',
              '我也沒有寄任何東西回家。筆記本、你的鋼筆、這本日記，全部隨身。它們的地址寫的是我。',
              '回去的船上我會把日記寫完。寫完的那一天，這趟路才算真的走過。',
            ],
          },
        },
      },
    ],
  },

  // ─────────────────────────────── ch5 · snowfield ───────────────────────────────
  // Finale cluster: slot-14 mutual name mirror (his elegy titled with her name,
  // dated 8/31 [G571/G847] vs her elegy) + slot-13 threshold (seabed moonlight)
  // accents. His beats: ink and paper run out 8/31; box contents = one work that
  // imitates him = portrait of his whole life; prayer that a stranger mails it;
  // her poems showed him "moonlight" — flawless light illumines only night; plaza
  // piano memory [X追憶7]; sea-end implied, never stated (E-3 soft flag). Hers:
  // white-paint blankness + can't-write degradation 8/21–26; Medeltidsveckan crowds
  // 8/7 [G847]; the REAL notebook found 8/27 with unsent poems incl. the rain-
  // cleared one, final page dated 8/31 titled with her name; name-origin memory
  // [X追憶11]; the pier, pen glowing in the mud, morning relics [G847]; ノーチラス
  // = officially HIS own writing found in the guitar case 9/8 (arbitration E-5);
  // 9/12 decision to set his poems to music.
  {
    id: 'snowfield',
    envKey: 'snowfield',
    titles: {
      amy: { title: '雪原與木箱', subtitle: 'エルマ' },
      elma: { title: '月光的海底', subtitle: 'エイミー' },
    },
    intro: {
      amy: '雪把來時的路輕輕收回去了。',
      elma: '白色的盡頭是海。海的那一端，故事開始往回走。',
    },
    outro: {
      amy: '木箱留在潮線之上，像一枚等待寄出的郵票。',
      elma: '筆尖朝北。剩下的路，換我用歌唱完。',
    },
    points: [
      {
        id: 'ch5-first-1',
        label: '初雪',
        motif: 'snow',
        letters: {
          amy: {
            title: '另一種保存法',
            body: [
              '雪是在我睡著的時候落下的。醒來時來時的腳印全不見了，世界像被誰重新寫過一遍。',
              '墨水和紙在同一天用完。世界大概不好意思讓我先空下來，所以連大地一起變白。白不是結束——白是留給下一個人的空白頁。',
              '走吧。最後一段路，乾乾淨淨地走。',
            ],
          },
          elma: {
            title: '白色的日子',
            body: [
              '給艾米：日記最近幾頁越來越短。不是沒有話，是話在半路就化了，像落在手心的雪。',
              '中世紀週的市集來了，街上全是人和音樂，羊皮鼓、走調的提琴。我擠在人群裡想：你看過這些嗎？你有沒有在某個角落，聽完一整首再走？',
              '紙上什麼都沒有。不是平靜，是白色把我蓋住了。',
            ],
          },
        },
      },
      {
        id: 'ch5-sign-1',
        label: '雪地上的字',
        letters: {
          amy: {
            title: '給天空看的一行字',
            body: [
              '我在雪地上用腳步踩出一行字，寫給看得比人高的讀者。',
              '寫完抬頭，新雪剛好落下，把字填平了一半，另一半還亮著。這樣就好——要是全部被記住，反而太沉重了。',
              '最後一首歌的題目我已經想好了。兩個音，是妳的名字。等妳看到的那天，它就是妳的了。',
            ],
          },
          elma: {
            title: '真正的筆記本',
            body: [
              '給艾米：信是草稿，筆記本才是正文——我現在才知道這個規則。你的字在真本裡大膽得多，塗改也狠得多。',
              '最後幾頁有幾首從來沒有謄進信裡的詩：包括那首雨晴的街道。原來它存在。你不是寫不出來，只是沒有來得及。我六月替你寫的那首，就當作我們合著的吧。',
              '最後一頁的日期是八月三十一日。是一首歌，題目只有兩個音。那是你為我取的名字。',
            ],
          },
        },
      },
      {
        id: 'ch5-chest-1',
        label: '給艾爾瑪的木箱',
        letters: {
          amy: {
            title: '木箱',
            body: [
              '親愛的艾爾瑪：如果妳打開這口木箱，會看到三樣東西——一路拍下的照片，幾首還沒有名字的歌，還有這些信。它們其實是同一件作品：一首模仿我一生的歌。',
              '妳的詩教會我一件重要的事。有一種光完美無瑕，只照夜裡的東西——妳寫字的樣子就是那種光。我這輩子最好的作品，是認出它。',
              '墨水用完了，這是最後一封。如果有陌生人撿到這口箱子，拜託照著地址寄出去。木箱不重。妳搬得動的。',
            ],
          },
          elma: {
            title: '開箱的人',
            body: [
              '給艾米：木箱在外婆家打開。照片、樂譜、信，按你的習慣排放得整整齊齊——打包的人在很冷的房間裡，還是顧到了別人開箱的心情。',
              '咖啡館的露台已經變成工地。世界的記性很短，幸好木箱的記性很長。',
              '現在箱子跟我一起上路，走完你走過的地方。它不重。你說得對。',
            ],
          },
        },
      },
      {
        id: 'ch5-dawn-1',
        label: '黎明前的微光',
        motif: 'dawn',
        letters: {
          amy: {
            title: '最後一封信',
            body: [
              '月亮還沒走，天邊已經泛白了。冰封的海面盡頭浮出一條極細的光，像誰在天與水之間墊了一張紙。',
              '廣場那次彈琴，我彈的是〈鐘〉。彈到最快的段落忽然明白：音樂的起點也許比樂器古老得多——在浮游生物、休止符、宇宙還沒出聲之前，它就在了。那麼我的這一生值多少，不用等誰來判。',
              '夜要結束了，艾爾瑪。海很安靜。把最重要的話留在陸地上之後，人就可以走得輕一點。往後妳遇到的每一個晴天，都有我的一份。',
            ],
          },
          elma: {
            title: '海底的月光',
            body: [
              '給艾米：沙灘上只有一頭鹿。樹影裡有個背影，我追過去，一直追到防波堤的盡頭——然後我懂了你最後那天的風。海水接住我的方式，比想像中溫柔。',
              '陽光從水面漏進來，一格一格，真的是月光。泥裡有一點亮，是你的鋼筆。你把筆留下了——你早知道會有人來找。',
              '隔天早上，海灘還給我一只倒了的墨水瓶、你的背包，和那本真正的筆記本。吉他盒裡躺著一首你親手寫的歌，最後一句是要一起走的意思。艾米，接下來換我了：我要把你留下的詩，一首一首譜成歌。',
            ],
          },
        },
      },
    ],
  },
];

/**
 * Ending sequences per cast. Split on the literal line '＊' into
 * [closing letter | credits] exactly like v1 finaleText (contract Addendum A #5).
 * Endings are deliberately asymmetric (story-bible-v2 §3.3): Amy's route closes on
 * 8/31 — ink out, the box prayer; Elma's route closes on 9/25 — the departure, the
 * burning horizon, and the decision to sing. Credits/disclaimer tail repeats.
 */
export const FINALE_TEXT: Record<CharacterKey, string[]> = {
  amy: [
    '墨水用盡的那天，我把一生裝進木箱。',
    '信一封都沒有寄——收件地址，寫在明年。',
    '如果有陌生人拾起它：請交給秋天。',
    '隔年深秋，木箱抵達她的門前。',
    '星光連成線，一路指向南方，',
    '指向妳所在的地方。',
    '雪停了。早安，艾爾瑪。',
    '＊',
    '本作是一款非商業的粉絲致敬作品。',
    '靈感源自 Yorushika『だから僕は音楽を辞めた』與『エルマ』，及其初回限定版書簡・日記設定文獻。',
    '未使用任何原曲、歌詞或攝影；文字、美術、音樂與程式皆為原創。',
    '原作之所有權利歸 n-buna、suis 與 Universal Music Japan 所有。',
    '玩法致敬 Abeto《Messenger》（messenger.abeto.co）。',
    '謝謝妳，陪我走完這片夜色。',
  ],
  elma: [
    '故事走回起點，而我的日記停在九月的港邊。',
    '夜和晚霞燒成同一種顏色那天，有人在人群後面指著什麼，大聲笑了。',
    '甲板之外，水平線在燃燒。原來告別可以這麼亮。',
    '我把你留下的詩，一首一首譜成了歌。',
    '下一首唱完的時候，換你當聽眾。',
    '晚安，艾米。這次換我把夜寫完。',
    '＊',
    '本作是一款非商業的粉絲致敬作品。',
    '靈感源自 Yorushika『だから僕は音楽を辞めた』與『エルマ』，及其初回限定版書簡・日記設定文獻。',
    '未使用任何原曲、歌詞或攝影；文字、美術、音樂與程式皆為原創。',
    '原作之所有權利歸 n-buna、suis 與 Universal Music Japan 所有。',
    '玩法致敬 Abeto《Messenger》（messenger.abeto.co）。',
    '謝謝你，讓我有勇氣把故事讀完。',
  ],
};

/**
 * Bonus collectibles per cast (contract Addendum A — owned by story-weaver).
 * Each shard unlocks a 追憶-style memory fragment (bible §3.3 gate map): Route A
 * unlocks his-side memories (X2 meeting / X3 blank night / X5 piano / X6 talent /
 * X7 La Campanella), Route B unlocks hers (X8 box arrival / X10 concealed illness /
 * X11 names / X13 imagined ocean / X18 believe-in-music / X19 be-gentle).
 * Placement coordinates are engine-side (t3/t7); envKey here is the authoring
 * assignment. Counts may differ per cast (HUD reads array length).
 */
export interface ShardData {
  /** Unique within the route's array; ${envKey}-${slug} convention. */
  id: string;
  envKey: EnvKey;
  /** Pickup toast + inventory chip, zh-Hant ≤ 8 chars. */
  label: string;
  /** One-line memory fragment shown on collect, zh-Hant (original prose). */
  line: string;
}

export const SHARDS: Record<CharacterKey, readonly ShardData[]> = {
  amy: [
    {
      id: 'rainfield-moonlit-ride',
      envKey: 'rainfield',
      label: '月夜車行',
      line: '逃出打工的那晚，月亮圓得不像話。我一路笑著騎，笑聲散在東福見的樹影裡——那時還不知道，那是決定的日子。[追憶·三]',
    },
    {
      id: 'meadow-campanella',
      envKey: 'meadow',
      label: '鐘聲練習',
      line: '〈鐘〉最快的段落是在模仿遠方的鐘。我彈給草原聽，草原沒有意見——這正是我最需要的聽眾。[追憶·七]',
    },
    {
      id: 'auroraforest-gift',
      envKey: 'auroraforest',
      label: '天分的形狀',
      line: '有人說天分像骨頭，沒有的人站不直。我想我是靠憤怒站著的——憤怒至少全年無休。[追憶·六]',
    },
    {
      id: 'harbor-plaza-piano',
      envKey: 'harbor',
      label: '廣場鋼琴',
      line: '公共鋼琴的琴蓋上留著前一個人的溫度。我彈了半首就停——觀眾只有一隻鴿子，牠聽得很公平。[追憶·五]',
    },
    {
      id: 'harbor-cafe-meeting',
      envKey: 'harbor',
      label: '初次相遇',
      line: '玻璃門推開的聲音，一杯沒攪動的咖啡，還有一個把詩寫在帳單背面的怪客人——我們的開始平凡得可疑。[追憶·二]',
    },
  ],
  elma: [
    {
      id: 'snowfield-box-arrival',
      envKey: 'snowfield',
      label: '深秋木箱',
      line: '深秋，外婆家門口多了一口木箱。奇蹟的不是寄達，是這世上真的有陌生人，願意替你走完最後一趟郵局。[追憶·八]',
    },
    {
      id: 'auroraforest-concealed',
      envKey: 'auroraforest',
      label: '藏起的病',
      line: '日記字縫裡藏著一張我沒見過的診斷書。原來你連離開，都選了不打擾人的方式。[追憶·十]',
    },
    {
      id: 'lake-names',
      envKey: 'lake',
      label: '名字由來',
      line: '你說，艾爾瑪是一個可以哭、可以膽小、還可以把詩寫得很好的女孩的名字。收到。正在努力達標。[追憶·十一]',
    },
    {
      id: 'snowfield-imagined-sea',
      envKey: 'snowfield',
      label: '想像之海',
      line: '你寫過一片地圖上沒有的海。我一直以為那是比喻。原來有些人，是先寫下地址，再慢慢學會游泳的。[追憶·十三]',
    },
    {
      id: 'meadow-believe',
      envKey: 'meadow',
      label: '相信音樂',
      line: '你相信過我不敢相信的事：說音樂是真的能救人的東西。好吧。從今天起，換我替你繼續相信。[追憶·十八]',
    },
    {
      id: 'rainfield-gentle',
      envKey: 'rainfield',
      label: '要溫柔啊',
      line: '日記的最後幾行不是再見，是一句對自己的叮嚀：往後的日子，要活得溫柔一點。[追憶·十九]',
    },
  ],
};

export const GAME_TITLE = '致艾爾瑪的信';
export const GAME_TITLE_EN = 'Letters to Elma';
