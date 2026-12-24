// Shared pieces of interface: toasts, modal sheets, the top bar with language and sound.
import { btn, clear, h, svg } from './dom';
import { LANGS, LANG_SHORT, getLang, setLang, t, type Lang } from './i18n';
import { persist, save } from './store';
import { setSound, sfx, unlockAudio } from './audio';
import { links } from './links';

export const ICON = {
  sound:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  mute:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/></svg>',
  back:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  share:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  gear:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l13-7.5a1 1 0 0 0 0-1.72l-13-7.5A1 1 0 0 0 7 4.5z"/></svg>',
};

/** The Fargo mark (the two wedges of the logo) with the name set beside it. */
export function fargoLogo(cls = ''): HTMLElement {
  return h(
    'span',
    { class: 'logo-fargo ' + cls, 'aria-label': 'Fargo' },
    svg(
      '<svg viewBox="0 0 58 30"><path class="lf-ink" d="M2 0h52L6 8z"/><path fill="#ed1f2b" d="M9 14 56 1 16 28 11 20 6 22z"/></svg>',
      'lf-mark',
    ),
    h('span', { class: 'lf-word' }, 'FARGO'),
  );
}

export function depoLogo(onDark = false, cls = ''): HTMLImageElement {
  return h('img', {
    class: 'logo-depo ' + cls,
    src: onDark ? './brand/depo-plus-logo-on-dark.svg' : './brand/depo-plus-logo.svg',
    alt: 'Depo+',
    draggable: 'false',
  });
}

// ---- Toasts ------------------------------------------------------------------------------------

let toastHost: HTMLElement | null = null;

export function toast(text: string, kind: 'info' | 'good' | 'bad' | 'money' = 'info', ms = 2600): void {
  if (!toastHost || !toastHost.isConnected) {
    toastHost = h('div', { class: 'toasts', 'aria-live': 'polite' });
    document.body.appendChild(toastHost);
  }
  const el = h('div', { class: 'toast toast-' + kind }, text);
  toastHost.appendChild(el);
  while (toastHost.children.length > 3) toastHost.removeChild(toastHost.firstChild!);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

// ---- Modal sheets ------------------------------------------------------------------------------

export interface Sheet {
  el: HTMLElement;
  body: HTMLElement;
  close: () => void;
}

export interface SheetOpts {
  title?: string;
  cls?: string;
  dismissable?: boolean;
  onClose?: () => void;
  host?: HTMLElement;
}

export function sheet(content: (Node | string)[], opts: SheetOpts = {}): Sheet {
  const body = h('div', { class: 'sheet-body' }, ...content);
  const card = h('div', { class: 'sheet ' + (opts.cls ?? ''), role: 'dialog', 'aria-modal': 'true' });
  const wrap = h('div', { class: 'sheet-wrap' }, card);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    wrap.classList.add('out');
    setTimeout(() => wrap.remove(), 180);
    opts.onClose?.();
  };
  if (opts.title || opts.dismissable) {
    card.appendChild(
      h(
        'div',
        { class: 'sheet-head' },
        h('h2', null, opts.title ?? ''),
        opts.dismissable ? btn(svg(ICON.close), close, 'icon-btn', { 'aria-label': t('ui.close') }) : null,
      ),
    );
  }
  card.appendChild(body);
  if (opts.dismissable) {
    wrap.addEventListener('pointerdown', (e) => {
      if (e.target === wrap) close();
    });
  }
  (opts.host ?? document.body).appendChild(wrap);
  return { el: wrap, body, close };
}

/** A question with buttons. Resolves with the index of the button pressed. */
export function ask(title: string, text: string | Node, options: { label: string; cls?: string }[], host?: HTMLElement): Promise<number> {
  return new Promise((resolve) => {
    const s = sheet(
      [
        typeof text === 'string' ? h('p', { class: 'sheet-text' }, text) : text,
        h(
          'div',
          { class: 'sheet-actions' },
          options.map((o, i) =>
            btn(o.label, () => {
              sfx.tap();
              s.close();
              resolve(i);
            }, o.cls ?? (i === 0 ? 'btn btn-primary' : 'btn')),
          ),
        ),
      ],
      { title, host },
    );
  });
}

// ---- Language and sound buttons ----------------------------------------------------------------

export function langButton(onChange?: () => void): HTMLButtonElement {
  const b = btn(LANG_SHORT[getLang()], () => {
    const i = LANGS.indexOf(getLang());
    const next: Lang = LANGS[(i + 1) % LANGS.length];
    setLang(next);
    save().lang = next;
    persist();
    b.textContent = LANG_SHORT[next];
    sfx.tap();
    onChange?.();
  }, 'chip-btn', { 'aria-label': 'Til / Язык / Language' });
  return b;
}

export function soundButton(): HTMLButtonElement {
  const b = btn(svg(save().settings.sound ? ICON.sound : ICON.mute), () => {
    const on = !save().settings.sound;
    setSound(on);
    persist();
    clear(b);
    b.appendChild(svg(on ? ICON.sound : ICON.mute));
    if (on) {
      unlockAudio();
      sfx.tap();
    }
  }, 'icon-btn', { 'aria-label': t('ui.sound') });
  return b;
}

// ---- Share -------------------------------------------------------------------------------------

export async function share(text: string): Promise<void> {
  const url = links.game();
  try {
    if (navigator.share) {
      await navigator.share({ text, url, title: document.title });
      return;
    }
  } catch {
    return; // the player closed the share sheet
  }
  try {
    await navigator.clipboard.writeText(text + ' ' + url);
    toast(t('ui.copied'), 'good');
  } catch {
    toast(url, 'info', 5000);
  }
}

/** Counts a number up on screen, for money that should feel earned. */
export function countUp(el: HTMLElement, from: number, to: number, fmt: (n: number) => string, ms = 700): void {
  const t0 = performance.now();
  const step = (now: number) => {
    const k = Math.max(0, Math.min(1, (now - t0) / ms));
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
