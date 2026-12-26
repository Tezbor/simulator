// Pieces shared by the Depo+ screens: the top bar, a screen that repaints on a language
// change, rank badges and star rows.
import { btn, clear, h, svg } from '../shared/dom';
import { onLang, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { ICON, depoLogo, langButton, soundButton } from '../shared/ui';
import { setupButton } from '../shared/setup';
import { RANKS } from './data';
import { I } from './art';

export interface Nav {
  role(): void;
  market(): void;
  shop(): void;
  customer(): void;
  exit(): void;
}

export function topBar(onBack: () => void, middle?: Node | null): HTMLElement {
  return h(
    'header',
    { class: 'dp-top' },
    btn(svg(ICON.back), () => {
      sfx.tap();
      onBack();
    }, 'dp-round', { 'aria-label': t('ui.back') }),
    middle ?? depoLogo(false),
    h('div', { class: 'dp-top-right' }, langButton(), soundButton(), setupButton({ part: 'depo' })),
  );
}

/** A screen that is rebuilt from scratch when the language changes. */
export function screen(stage: HTMLElement, cls: string, build: (root: HTMLElement, first: boolean) => void): () => void {
  const root = h('div', { class: 'dp-screen ' + cls });
  stage.appendChild(root);
  build(root, true);
  const off = onLang(() => {
    const y = root.scrollTop;
    clear(root);
    build(root, false);
    root.scrollTop = y;
  });
  return () => {
    off();
    root.remove();
  };
}

const MEDAL =
  '<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg"><path d="M12 2h6l3 9h-7zM28 2h-6l-3 9h7z" fill="currentColor" opacity=".55"/><circle cx="20" cy="24" r="14" fill="currentColor"/><circle cx="20" cy="24" r="10.500" fill="none" stroke="#fff" stroke-width="1.600" opacity=".7"/><path d="m20 16.500 2.300 4.700 5.200.700-3.800 3.600.900 5.100-4.600-2.400-4.600 2.400.900-5.100-3.800-3.600 5.200-.700z" fill="#fff"/></svg>';

export function rankBadge(i: number, cls = ''): HTMLElement {
  const el = h('span', { class: 'rank-badge ' + cls, html: MEDAL });
  el.style.color = RANKS[i].color;
  return el;
}

const FIVE = Array.from({ length: 5 }, () => I.star).join('');

/** Five stars, filled up to `v` (0..5). */
export function starsRow(v: number, cls = ''): HTMLElement {
  const fg = h('span', { class: 'stars-fg', html: FIVE });
  fg.style.width = Math.max(0, Math.min(100, (v / 5) * 100)) + '%';
  return h('span', { class: 'stars ' + cls }, h('span', { class: 'stars-bg', html: FIVE }), fg);
}
