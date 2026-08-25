import { Signal0 } from './emitter';

/* ── Displayed UI strings (zh-Hant) ─────────────────────────────────────────
 * Centralized here so content QA has ONE designated UI module to scan (qa-plan
 * C5) and story-weaver can refine wording via the captain without touching
 * component code.
 * ────────────────────────────────────────────────────────────────────────── */
const STR_PROMPT_HINT = '按 Enter 展信'; // t2/g2 PROMPT_TWEAK (docs/onboarding-copy-v2.md §3; was '點擊閱讀')
const STR_CLOSE = '關閉';
const STR_MUTE_LABEL = '切換聲音';
const STR_MUTE_ON = '音';
const STR_MUTE_OFF = '靜';
const STR_UNREAD_HINT = '夜色深處仍有未讀的信……';
/** Idle reminder for pure-manual walking (user-directed post-fix round). */
const STR_MOVE_HINT = '按住　W　前行';
const STR_CREDITS_TITLE = '致艾爾瑪的信';
const STR_RESTART = '重新展信';
/** Title-screen tagline (story-weaver, adopted via captain — design-vision Pitch). */
const STR_TAGLINE = '把夜寫成一封信';
/** Persistent bottom-corner controls legend (t2/g2 CONTROLS_LEGEND; revised
 * post-fix-round for pure-manual walking per direct user request — authority
 * doc docs/onboarding-copy-v2.md §rev3). One entry per line. */
const STR_CONTROLS_LEGEND: readonly string[] = [
  '按住　W／↑　前行',
  'S／↓　後退',
  'A·D／←·→　左右移動',
  '按住左鍵拖曳　環顧四周',
  'Enter／空白鍵　展信',
  'Esc　闔上／取消',
  'P　拍照（空白鍵快門）',
];
/** One-time onboarding card shown after the cast reveal confirms
 * (t2/g2 ONBOARDING_CARD; revised post-fix-round for pure-manual walking —
 * teaches hold-to-move explicitly). */
const STR_ONBOARDING_LINES: readonly string[] = [
  '夜色已經上路了。',
  '按住 W 或 ↑，你才會往前走。',
  'A、D 左右移動；走近燈點就能展信。',
];
/* Cast-select overlay (v2 t7; wording engine-drafted, story-weaver refines
 * via the captain — qa-plan C5 keeps ALL UI strings in this one module).
 * t10 reworked the entry to reveal-not-choose (showCastReveal). */
const STR_REVEAL_TITLE = '夜色已經決定了。';
const STR_REVEAL_PROMPT = '—— 展信 ——';
/** Finale divider between the closing-letter register and the credits register. */
const FINALE_DIVIDER = '＊';
/** Non-commercial fan disclaimer (qa-plan C2) — original text. */
const STR_DISCLAIMER =
  '本作品為非商業同人致敬，靈感來自 Yorushika 專輯《エルマ》，玩法概念致敬 messenger.abeto.co。' +
  '本作與 Yorushika、n-buna、Universal Music 及 abeto 無任何隸屬或授權關係。' +
  '所有遊戲內文字皆為原創，僅以名稱引用專輯與歌曲名；若權利人有意見，將立即下架。';

const FADE_MS = 850;
const INTRO_VISIBLE_MS = 4600;

function el(tag: string, cls: string, parent?: HTMLElement): HTMLElement {
  const node = document.createElement(tag);
  node.className = cls;
  if (parent !== undefined) parent.appendChild(node);
  return node;
}

/** One selectable traveller card on the cast-select overlay (decoupled from
 * gameplay/route.ts — core stays dependency-free). */
export interface SelectOption {
  key: string;
  name: string;
  blurb?: string;
}

/**
 * DOM UI layer: star HUD, approach prompt, chapter intro line, letter card,
 * mute button, fade overlay and credits screen. All elements live under one
 * `[data-elma-ui]` root so InputController can ignore them.
 */
export class UIController {
  readonly onLetterClosed = new Signal0();
  readonly onMuteToggle = new Signal0();
  readonly onRestart = new Signal0();
  /** Fired once when the one-time onboarding card is dismissed (t4/g2) —
   * the orchestrator latches save v2 `onboarded` here. */
  readonly onOnboardingClosed = new Signal0();

  readonly root: HTMLDivElement;

  private starsEl!: HTMLElement;
  private introEl!: HTMLElement;
  private promptEl!: HTMLElement;
  private promptLabelEl!: HTMLElement;
  private backdropEl!: HTMLElement;
  private cardTitleEl!: HTMLHeadingElement;
  private cardBodyEl!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private fadeEl!: HTMLElement;
  private creditsEl!: HTMLElement;
  /** Cast-select overlay (v2 t10 reveal entry; see showCastReveal). */
  private selectEl!: HTMLElement;
  /** Reveal card shown after the night draws the reader (t10). */
  private revealEl!: HTMLElement;
  private revealNameEl!: HTMLElement;
  /** Boot-overlay tagline (per-cast since v2 — see setTagline). */
  private taglineEl: HTMLElement | null = null;
  /** Persistent bottom-corner controls legend (t4/g2). */
  private controlsEl!: HTMLElement;
  /** One-time onboarding overlay after cast reveal (t4/g2). */
  private onboardEl!: HTMLElement;

  private cardOpen = false;
  private muted = false;
  private creditsOpen = false;
  private selectOpen = false;
  /** One-time onboarding card visibility (t4/g2). */
  private onboardOpen = false;
  private introTimer = 0;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'elma-ui') as HTMLDivElement;
    this.root.setAttribute('data-elma-ui', '');
    parent.appendChild(this.root);

    // Title-screen tagline (captain scope-add, story-weaver wording): sits
    // directly under 致艾爾瑪的信 on the boot overlay, before the pulse dot.
    const loadingCard = document.querySelector('#loading .loading-card');
    if (loadingCard !== null) {
      const tag = el('div', 'loading-tagline');
      tag.textContent = STR_TAGLINE;
      const dot = loadingCard.querySelector('.loading-dot');
      if (dot !== null) loadingCard.insertBefore(tag, dot);
      else loadingCard.appendChild(tag);
      this.taglineEl = tag;
    }

    const hud = el('div', 'elma-hud', this.root);
    this.starsEl = el('div', 'elma-stars', hud);
    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'elma-mute';
    this.muteBtn.title = STR_MUTE_LABEL;
    this.muteBtn.setAttribute('aria-label', STR_MUTE_LABEL);
    this.muteBtn.textContent = STR_MUTE_ON;
    this.muteBtn.addEventListener('click', () => this.onMuteToggle.emit());
    hud.appendChild(this.muteBtn);

    this.introEl = el('div', 'elma-intro', this.root);

    this.promptEl = el('div', 'elma-prompt', this.root);
    this.promptLabelEl = el('span', 'elma-prompt-label', this.promptEl);
    el('span', 'elma-prompt-hint', this.promptEl).textContent = STR_PROMPT_HINT;

    // Persistent controls legend (g2): quiet bottom-left line-block. Hidden
    // by the body-level .is-narrative class (styles.css) whenever a
    // narrative surface owns the screen — no JS toggling needed.
    this.controlsEl = el('div', 'elma-controls', this.root);
    for (let i = 0; i < STR_CONTROLS_LEGEND.length; i++) {
      el('div', 'elma-controls-line', this.controlsEl).textContent = STR_CONTROLS_LEGEND[i];
    }

    // One-time onboarding card (g2): lives inside [data-elma-ui] so scene
    // input ignores it; its OWN click listener dismisses (backdrop pattern),
    // and Enter/Space dismiss via the orchestrator's confirm branch.
    this.onboardEl = el('div', 'elma-onboard', this.root);
    const onboardPanel = el('div', 'elma-onboard-panel', this.onboardEl);
    for (let i = 0; i < STR_ONBOARDING_LINES.length; i++) {
      el('p', 'elma-onboard-line', onboardPanel).textContent = STR_ONBOARDING_LINES[i];
    }
    this.onboardEl.addEventListener('click', () => this.closeOnboarding());

    this.backdropEl = el('div', 'elma-card-backdrop', this.root);
    const card = el('article', 'elma-card', this.backdropEl);
    this.cardTitleEl = el('h2', 'elma-card-title', card) as HTMLHeadingElement;
    this.cardBodyEl = el('div', 'elma-card-body', card);
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'elma-card-close';
    closeBtn.textContent = '✕';
    closeBtn.title = STR_CLOSE;
    closeBtn.setAttribute('aria-label', STR_CLOSE);
    closeBtn.addEventListener('click', () => this.closeLetter());
    card.appendChild(closeBtn);
    this.backdropEl.addEventListener('click', (e) => {
      if (e.target === this.backdropEl) this.closeLetter();
    });

    this.fadeEl = el('div', 'elma-fade', this.root);

    this.creditsEl = el('div', 'elma-credits', this.root);

    this.selectEl = el('div', 'elma-select', this.root);

    // Reveal card (t10): the drawn traveller appears here; one confirm
    // button inside [data-elma-ui], rebuilt per reveal by showCastReveal.
    this.revealEl = el('div', 'elma-select elma-reveal', this.root);

    this.setMuted(false);
  }

  /* ── Boot tagline ── */

  /**
   * Swap the boot-overlay tagline text (v2: per-cast, from CastMeta.tagline).
   * No-op when the #loading overlay was absent at construction time.
   */
  setTagline(text: string): void {
    if (this.taglineEl !== null) this.taglineEl.textContent = text;
  }

  /* ── HUD stars ── */

  setStars(discovered: number, total: number): void {
    while (this.starsEl.firstChild !== null) {
      this.starsEl.firstChild.remove();
    }
    for (let i = 0; i < total; i++) {
      const s = el('span', i < discovered ? 'elma-star is-lit' : 'elma-star', this.starsEl);
      s.textContent = '★';
    }
    this.starsEl.setAttribute('aria-label', `${discovered}/${total}`);
  }

  /* ── Chapter intro line ── */

  showIntro(text: string): void {
    this.introEl.classList.remove('is-outro');
    this.introEl.textContent = text;
    this.introEl.classList.remove('is-visible');
    // Force a reflow so the animation restarts even when text is unchanged.
    void this.introEl.offsetWidth;
    this.introEl.classList.add('is-visible');
    if (this.introTimer !== 0) window.clearTimeout(this.introTimer);
    this.introTimer = window.setTimeout(() => {
      this.introTimer = 0;
      this.introEl.classList.remove('is-visible');
    }, INTRO_VISIBLE_MS);
  }

  /**
   * Chapter outro beat: same stage as the intro line but HOLDS until the
   * next showIntro/showOutro replaces it — a finished chapter's closing
   * sentence rides through the transition fade instead of vanishing early.
   */
  showOutro(text: string): void {
    if (this.introTimer !== 0) {
      window.clearTimeout(this.introTimer);
      this.introTimer = 0;
    }
    this.introEl.textContent = text;
    this.introEl.classList.remove('is-visible');
    void this.introEl.offsetWidth;
    this.introEl.classList.add('is-outro', 'is-visible');
  }

  /* ── Approach prompt ── */

  showPrompt(label: string | null): void {
    if (label === null || this.cardOpen) {
      this.promptEl.classList.remove('is-visible');
      return;
    }
    this.promptLabelEl.textContent = label;
    this.promptEl.classList.add('is-visible');
  }

  /* ── Letter card ── */

  get isOpen(): boolean {
    return this.cardOpen;
  }

  openLetter(title: string, paragraphs: readonly string[]): void {
    this.cardTitleEl.textContent = title;
    while (this.cardBodyEl.firstChild !== null) {
      this.cardBodyEl.firstChild.remove();
    }
    for (let i = 0; i < paragraphs.length; i++) {
      const p = document.createElement('p');
      p.textContent = paragraphs[i];
      this.cardBodyEl.appendChild(p);
    }
    this.backdropEl.classList.add('is-open');
    this.cardOpen = true;
    this.showPrompt(null);
  }

  closeLetter(): void {
    if (!this.cardOpen) return;
    this.backdropEl.classList.remove('is-open');
    this.cardOpen = false;
    this.onLetterClosed.emit();
  }

  /* ── Mute ── */

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.muteBtn.textContent = muted ? STR_MUTE_OFF : STR_MUTE_ON;
    this.muteBtn.classList.toggle('is-muted', muted);
  }

  /** Unread-letters nudge shown once per completed-but-incomplete chapter. */
  toastUnreadHint(): void {
    this.showIntro(STR_UNREAD_HINT);
  }

  /** Idle reminder for pure-manual walking (shown once per chapter). */
  toastMoveHint(): void {
    this.showIntro(STR_MOVE_HINT);
  }

  /* ── Scene transition fade ── */

  fade(toBlack: boolean): Promise<void> {
    this.fadeEl.classList.toggle('is-black', toBlack);
    return new Promise<void>((resolve) => {
      let done = false;
      const finish = (): void => {
        if (done) return;
        done = true;
        this.fadeEl.removeEventListener('transitionend', finish);
        resolve();
      };
      this.fadeEl.addEventListener('transitionend', finish);
      window.setTimeout(finish, FADE_MS + 120);
    });
  }

  /* ── Credits / finale ── */

  get isCreditsOpen(): boolean {
    return this.creditsOpen;
  }

  showCredits(lines: readonly string[], subtitle: string): void {
    while (this.creditsEl.firstChild !== null) {
      this.creditsEl.firstChild.remove();
    }
    const panel = el('div', 'elma-credits-panel', this.creditsEl);
    const h1 = el('h1', 'elma-credits-title', panel);
    h1.textContent = STR_CREDITS_TITLE;
    const sub = el('p', 'elma-credits-subtitle', panel);
    sub.textContent = subtitle;

    // Two registers (story-weaver finale spec): everything before the ＊
    // divider is the closing letter — slow staggered reveal; after it, the
    // credits render smaller and dimmer. One continuous cascade via --i.
    let split = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim() === FINALE_DIVIDER) {
        split = i;
        break;
      }
    }
    const letterLines = split < 0 ? lines : lines.slice(0, split);
    const creditLines = split < 0 ? ([] as string[]) : lines.slice(split + 1);

    let cascade = 0;
    const letter = el('div', 'elma-finale-letter', panel);
    for (let i = 0; i < letterLines.length; i++) {
      const p = document.createElement('p');
      p.textContent = letterLines[i];
      p.style.setProperty('--i', String(cascade++));
      letter.appendChild(p);
    }
    if (creditLines.length > 0) {
      const divider = el('p', 'elma-finale-divider', panel);
      divider.textContent = FINALE_DIVIDER;
      divider.style.setProperty('--i', String(cascade++));
      const list = el('div', 'elma-finale-credits', panel);
      for (let i = 0; i < creditLines.length; i++) {
        const p = document.createElement('p');
        p.textContent = creditLines[i];
        p.style.setProperty('--i', String(cascade++));
        list.appendChild(p);
      }
    }
    const disclaimer = el('p', 'elma-disclaimer', panel);
    disclaimer.textContent = STR_DISCLAIMER;
    const restart = document.createElement('button');
    restart.type = 'button';
    restart.className = 'elma-restart';
    restart.textContent = STR_RESTART;
    restart.addEventListener('click', () => this.onRestart.emit());
    panel.appendChild(restart);
    this.creditsEl.classList.add('is-open');
    this.creditsOpen = true;
  }

  hideCredits(): void {
    this.creditsEl.classList.remove('is-open');
    this.creditsOpen = false;
  }

  /* ── Route entry (v2 t10: reveal-not-choose) ── */

  get isSelectOpen(): boolean {
    return this.selectOpen;
  }

  /** Hide both route-entry overlays and clear the open flag. */
  hideSelect(): void {
    this.selectEl.classList.remove('is-open');
    this.revealEl.classList.remove('is-open');
    this.selectOpen = false;
  }

  /**
   * Show the drawn traveller (t10 route semantics: reveal-not-choose).
   * The card carries no cast names before the draw; onConfirm (Enter/Space)
   * and the button both confirm via confirmCastReveal. Lives inside the
   * [data-elma-ui] root like every other overlay.
   */
  showCastReveal(option: SelectOption, onConfirm: (key: string) => void): void {
    while (this.revealEl.firstChild !== null) {
      this.revealEl.firstChild.remove();
    }
    const panel = el('div', 'elma-select-panel', this.revealEl);
    const title = el('h2', 'elma-select-title', panel);
    title.textContent = STR_REVEAL_TITLE;
    const card = el('div', 'elma-select-card elma-reveal-card', panel);
    const nameSpan = el('span', 'elma-reveal-name elma-select-name', card);
    nameSpan.textContent = option.name;
    this.revealNameEl = nameSpan;
    if (option.blurb !== undefined) {
      const blurb = el('span', 'elma-select-blurb', card);
      blurb.textContent = option.blurb;
    }
    const prompt = document.createElement('button');
    prompt.className = 'elma-reveal-confirm';
    prompt.type = 'button';
    prompt.textContent = STR_REVEAL_PROMPT;
    prompt.addEventListener('click', () => onConfirm(option.key));
    card.appendChild(prompt);
    this.revealEl.classList.add('is-open');
    this.selectOpen = true;
  }

  /** Reveal entrance beat: fade the drawn name in from blank. */
  playRevealName(): void {
    this.revealNameEl.classList.remove('is-revealed');
    // Force a reflow so removing+re-adding restarts the CSS transition.
    void this.revealNameEl.offsetWidth;
    this.revealNameEl.classList.add('is-revealed');
  }

  /* ── Onboarding card (one-time, g2) ── */

  get isOnboardingOpen(): boolean {
    return this.onboardOpen;
  }

  /** Show the one-time post-reveal onboarding card (any confirm/click closes). */
  showOnboarding(): void {
    if (this.onboardOpen) return;
    this.onboardOpen = true;
    this.onboardEl.classList.add('is-open');
    this.showPrompt(null);
  }

  /** Dismiss the card and latch persistence via onOnboardingClosed. */
  closeOnboarding(): void {
    if (!this.onboardOpen) return;
    this.onboardOpen = false;
    this.onboardEl.classList.remove('is-open');
    this.onOnboardingClosed.emit();
  }

  /* ── Reduced motion ── */

  setReducedMotion(reduced: boolean): void {
    this.root.classList.toggle('elma-rm', reduced);
  }
}
