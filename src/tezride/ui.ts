// Small pieces of Tezride's own interface: the logo, avatars, stars, icons.
import { h, svg } from '../shared/dom';
import { getLang, num } from '../shared/i18n';
import type { Persona } from './people';

const S = (d: string, fill = false): string =>
  fill
    ? `<svg viewBox="0 0 24 24" fill="currentColor">${d}</svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const TI = {
  pause: S('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>', true),
  pin: S('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>'),
  phone: S('<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'),
  chat: S('<path d="M21 12a8 8 0 0 1-11.600 7.100L4 20l1.100-4.600A8 8 0 1 1 21 12z"/>'),
  shield: S('<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
  seat: S('<path d="M7 4h7a2 2 0 0 1 2 2v7H7z"/><path d="M5 13h13a2 2 0 0 1 2 2v2H5z"/><path d="M7 17v3M17 17v3"/>'),
  clock: S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  fuel: S('<path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16"/><path d="M4 21h12M7 8h6"/><path d="M15 9h2a2 2 0 0 1 2 2v6a1.500 1.500 0 0 0 3 0V8l-3-3"/>'),
  star: S('<path d="m12 3 2.700 5.700 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.800z"/>', true),
  smile: S('<circle cx="12" cy="12" r="9"/><path d="M8 14s1.500 2 4 2 4-2 4-2"/><path d="M9 9.500h.01M15 9.500h.01"/>'),
  box: S('<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
  coin: S('<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 9.500h4.500a2 2 0 0 1 0 4H9"/>'),
  lock: S('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  arrow: S('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  check: S('<path d="m5 12.500 4.500 4.500L19 7.500"/>'),
  users: S('<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0"/><path d="M16 4.700a3.500 3.500 0 0 1 0 6.600M18 14.500a6 6 0 0 1 3.500 5.500"/>'),
  info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500h.01"/>'),
  car: S('<path d="M4 16v-3l2-5a2 2 0 0 1 2-1.300h8A2 2 0 0 1 18 8l2 5v3"/><path d="M3 16h18v2a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H6v1a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M6.500 13h.01M17.500 13h.01"/>'),
  route: S('<circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="6" r="2.500"/><path d="M8.500 18H14a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h5.500"/>'),
  minus: S('<path d="M6 12h12"/>'),
  plus: S('<path d="M12 6v12M6 12h12"/>'),
  book: S('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 1 2-2h13"/>'),
  home: S('<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>'),
  music: S('<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2.500"/><circle cx="17" cy="16" r="2.500"/>'),
  tea: S('<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.500a2.500 2.500 0 0 1 0 5H17M8 3v2.500M12 3v2.500"/>'),
};

export function ico(markup: string, cls = 'ico'): HTMLSpanElement {
  return svg(markup, cls);
}

export function tzLogo(onDark = false, cls = ''): HTMLImageElement {
  return h('img', {
    class: 'tz-logo ' + cls,
    src: onDark ? './brand/tezride-logo-on-dark.svg' : './brand/tezride-logo.svg',
    alt: 'Tezride',
    draggable: 'false',
  });
}

export function tzMark(cls = ''): HTMLImageElement {
  return h('img', { class: 'tz-mark ' + cls, src: './brand/tezride-mark.svg', alt: '', draggable: 'false' });
}

export function avatar(p: Persona, cls = ''): HTMLElement {
  return h('span', { class: 'tz-ava ' + cls, style: { background: p.color } }, p.initials);
}

export function stars(n: number, cls = ''): HTMLElement {
  const el = h('span', { class: 'tz-stars ' + cls, 'aria-label': n + ' / 5' });
  for (let i = 1; i <= 5; i++) el.appendChild(svg(TI.star, 'ico tz-star' + (i <= Math.round(n) ? ' on' : '')));
  return el;
}

/** How a passenger feels at a given comfort: 4 delighted … 0 shaken. */
export function moodOf(comfort: number): number {
  return comfort >= 85 ? 4 : comfort >= 68 ? 3 : comfort >= 50 ? 2 : comfort >= 32 ? 1 : 0;
}

const MOUTH = [
  '<path d="M8 16.500q4-3.500 8 0" />',
  '<path d="M8.500 16q3.500-2 7 0" />',
  '<path d="M8.500 15.500h7" />',
  '<path d="M8.500 14.500q3.500 2.500 7 0" />',
  '<path d="M7.500 13.500q4.500 5 9 0z" fill="#101828" />',
];
const FACE_BG = ['#f97066', '#fdb022', '#fde272', '#a6f4c5', '#6ce9a6'];

/** A small drawn face for a mood from `moodOf`. */
export function faceSvg(mood: number): string {
  const m = Math.max(0, Math.min(4, mood));
  return `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.500" fill="${FACE_BG[m]}"/><g fill="none" stroke="#101828" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${MOUTH[m]}</g><circle cx="8.700" cy="9.800" r="1.250" fill="#101828"/><circle cx="15.300" cy="9.800" r="1.250" fill="#101828"/></svg>`;
}

export function rating1(n: number): string {
  return n.toFixed(1);
}

/** A whole number of kilometres: a route's length. */
export function kms(n: number): string {
  return num(n) + '\u00a0' + (getLang() === 'ru' ? 'км' : 'km');
}
