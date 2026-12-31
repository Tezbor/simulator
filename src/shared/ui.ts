// Shared pieces of interface: toasts, modal sheets, the top bar with language and sound.
import { btn, clear, h, svg } from './dom';
import { LANGS, LANG_SHORT, getLang, setLang, t, type Lang } from './i18n';
import { persist, save } from './store';
import { setSound, sfx, unlockAudio } from './audio';
import { links } from './links';
import { tidy } from './tidy';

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
  people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.4"/><path d="M2.800 19.500a6.200 6.200 0 0 1 12.400 0M15.500 4.900a3.400 3.400 0 0 1 0 6.200M17.300 13.700a6.200 6.200 0 0 1 3.900 5.800"/></svg>',
  one: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.7"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.8" width="6" height="11.4" rx="3" fill="currentColor"/><path d="M5.4 11.4a6.6 6.6 0 0 0 13.2 0M12 18v3.2"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9.5a6 6 0 0 1 12 0c0 5 2 6.3 2 7.5H4c0-1.200 2-2.500 2-7.500z"/><path d="M10 20.200a2.200 2.200 0 0 0 4 0"/></svg>',
  calm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.200 5a6 6 0 0 1 9.800 4.500c0 1.900.3 3.200.7 4.200M6.200 8.300c-.6 5.600-2.200 7.200-2.200 8.700h12.500"/><path d="M10 20.200a2.200 2.200 0 0 0 4 0M4 3.500l16.500 17"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 5.2v13.6a1 1 0 0 0 1.55.83L15 14v4.8a1 1 0 0 0 2 0V5.2a1 1 0 0 0-2 0V10L6.55 4.37A1 1 0 0 0 5 5.2z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l13-7.5a1 1 0 0 0 0-1.72l-13-7.5A1 1 0 0 0 7 4.5z"/></svg>',
};

/** The Fargo logo, drawn after the brand guide (on dark or red ground all of it is white): the paper plane and the name, 95 × 15.4 units. */
export const FARGO = {
  ink: 'M0 0h26L2.9 4.9z',
  red: 'M3.8 7.4 26 0 6.6 15.3 5 10.9 2.5 12.1z',
  word: 'M31.07 0.10 40.57 0.10 40.57 0.17 40.03 2.37 33.30 2.37 32.87 5.53 38.70 5.53 38.40 7.83 32.53 7.83 31.73 13.73 29.17 13.73zM45.03 0.10 48.17 0.10 48.20 0.17 51.07 13.73 48.00 13.73 47.37 9.90 43.07 9.90 41.40 13.73 38.33 13.73zM55.30 0.10 61.97 0.10 62.83 0.17 63.53 0.27 64.30 0.50 64.87 0.83 65.23 1.23 65.47 1.70 65.60 2.23 65.63 3.57 65.37 5.43 64.93 6.80 64.53 7.47 63.80 8.13 62.90 8.53 61.77 8.73 64.83 13.73 61.60 13.73 58.70 8.83 56.87 8.83 56.20 13.73 53.37 13.73zM74.43 0.10 76.33 0.10 77.40 0.20 78.97 0.53 79.70 0.80 79.97 0.93 79.97 1.00 79.00 3.07 78.20 2.77 77.10 2.47 76.30 2.33 75.20 2.27 74.23 2.30 73.27 2.43 72.53 2.73 72.10 3.03 71.80 3.33 71.40 3.90 71.03 4.67 70.70 5.83 70.40 8.03 70.40 9.33 70.60 10.23 70.83 10.67 71.17 11.00 71.63 11.27 72.27 11.43 73.20 11.53 74.37 11.53 75.23 11.43 76.30 11.17 76.77 7.80 73.80 7.80 74.30 5.63 79.70 5.60 78.73 12.60 78.03 12.93 77.20 13.20 75.90 13.50 74.70 13.67 72.67 13.73 71.37 13.63 70.27 13.43 69.70 13.23 69.20 12.97 68.50 12.33 68.10 11.70 67.77 10.70 67.63 9.80 67.67 7.83 67.93 5.93 68.27 4.57 68.67 3.50 69.10 2.70 69.67 1.93 70.40 1.27 71.47 0.67 72.13 0.43 72.90 0.27zM88.27 0.10 90.50 0.13 91.97 0.37 92.57 0.57 93.20 0.90 93.60 1.20 94.07 1.70 94.53 2.53 94.73 3.10 94.87 3.67 94.97 4.73 94.83 6.83 94.57 8.33 94.33 9.20 93.77 10.57 93.03 11.67 92.13 12.53 91.03 13.17 90.13 13.47 88.20 13.73 86.30 13.73 85.30 13.63 84.30 13.43 83.30 13.00 82.50 12.33 82.13 11.83 81.87 11.30 81.63 10.60 81.47 9.63 81.47 8.00 81.67 6.37 82.03 4.77 82.37 3.83 83.00 2.67 83.60 1.90 84.27 1.30 84.83 0.93 85.80 0.50 87.00 0.23zM46.30 2.20 46.17 2.37 44.00 7.83 47.03 7.83 46.40 2.23zM88.07 2.27 86.93 2.40 86.30 2.67 85.97 2.90 85.60 3.27 85.23 3.80 84.97 4.33 84.67 5.20 84.47 6.07 84.23 7.73 84.20 9.13 84.27 9.67 84.43 10.27 84.83 10.93 85.27 11.27 85.77 11.47 86.67 11.57 88.40 11.57 89.17 11.50 89.83 11.30 90.50 10.87 90.97 10.33 91.43 9.50 91.73 8.63 92.03 7.20 92.20 5.73 92.20 4.73 92.13 4.20 92.00 3.70 91.77 3.20 91.43 2.80 91.10 2.57 90.70 2.40 89.63 2.27zM57.80 2.37 57.20 6.57 61.07 6.53 61.63 6.40 61.93 6.23 62.20 5.97 62.40 5.60 62.60 4.90 62.73 3.70 62.60 2.93 62.37 2.63 62.03 2.47 61.33 2.37z',
};

export function fargoLogo(cls = ''): HTMLElement {
  return h(
    'span',
    { class: 'logo-fargo ' + cls, 'aria-label': 'Fargo' },
    svg(`<svg viewBox="0 0 95 15.4"><path class="lf-ink" fill-rule="evenodd" d="${FARGO.ink}${FARGO.word}"/><path class="lf-red" d="${FARGO.red}"/></svg>`, 'lf-mark'),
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
const lasts = new WeakMap<HTMLElement, number>();

export function toast(text: string, kind: 'info' | 'good' | 'bad' | 'money' = 'info', ms = 2600): void {
  if (!toastHost || !toastHost.isConnected) {
    toastHost = h('div', { class: 'toasts', 'aria-live': 'polite' });
    document.body.appendChild(toastHost);
  }
  if (tidy() && document.querySelector('.hud-alert:not(.hidden)')?.textContent === text) return;
  // what is still being read is not said twice, it only stays a little longer
  let el = ([...toastHost.children] as HTMLElement[]).find((e) => e.textContent === text && !e.classList.contains('out'));
  if (el) clearTimeout(lasts.get(el));
  else {
    el = h('div', { class: 'toast toast-' + kind }, text);
    toastHost.appendChild(el);
    while (toastHost.children.length > (tidy() ? 2 : 3)) toastHost.removeChild(toastHost.firstChild!);
  }
  const it = el;
  lasts.set(it, window.setTimeout(() => {
    it.classList.add('out');
    setTimeout(() => it.remove(), 300);
  }, ms));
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
  // the buttons at the end stay in sight, however long the sheet is (base.css)
  const row = h('div', { class: 'sheet-actions' });
  while (body.lastElementChild?.matches('.btn')) row.prepend(body.lastElementChild);
  if (row.childElementCount) body.append(row);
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

export async function share(text: string, url = links.game()): Promise<boolean> {
  try {
    if (navigator.share) {
      await navigator.share({ text, url, title: document.title });
      return true;
    }
  } catch {
    return false; // the player closed the share sheet
  }
  try {
    await navigator.clipboard.writeText(text + ' ' + url);
    toast(t('ui.copied'), 'good');
    return true;
  } catch {
    toast(url, 'info', 5000);
    return false;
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
