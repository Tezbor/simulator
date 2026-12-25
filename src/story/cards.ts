// Pages of the story between the scenes: the title, a new month, the day's sum, the first shop and the end.
import { btn, h, svg } from '../shared/dom';
import { num, som, t } from '../shared/i18n';
import { sfx, unlockAudio } from '../shared/audio';
import { ICON, ask, countUp, depoLogo, fargoLogo, langButton, share, soundButton } from '../shared/ui';
import { links, openLink } from '../shared/links';
import { asset } from '../engine/pack';
import { short } from '../life/ui';
import { shopMap } from '../life/ui';

/** Paper snow for big days. */
export function confetti(host: HTMLElement, n = 70): void {
  const el = h('div', { class: 'st-confetti', 'aria-hidden': 'true' }), C = ['#e52a2f', '#ff6501', '#ffd23f', '#2fa04a', '#2a9fd0', '#ffffff'];
  for (let i = 0; i < n; i++) el.append(h('i', { style: { left: Math.random() * 100 + '%', background: C[i % C.length], animationDelay: Math.random() * 0.9 + 's', animationDuration: 2.2 + Math.random() * 2 + 's', transform: `rotate(${Math.random() * 360}deg)` } }));
  host.append(el);
  window.setTimeout(() => el.remove(), 5200);
}

/** A page that ends with one of its buttons. */
function choice<T>(host: HTMLElement, cls: string, build: (pick: (v: T) => void) => (HTMLElement | string | null)[]): Promise<T> {
  return new Promise((done) => {
    const el = h('div', { class: 'st-page ' + cls });
    let over = false;
    el.append(...build((v) => { if (over) return; over = true; unlockAudio(); sfx.ok(); el.classList.add('out'); window.setTimeout(() => el.remove(), 260); done(v); }).filter((x): x is HTMLElement | string => !!x));
    host.append(el);
  });
}

export function titleCard(host: HTMLElement, o: { month: number; begun: boolean; film: boolean; leave: () => void }): Promise<'go' | 'again' | 'film'> {
  return new Promise((done) => {
    let el: HTMLElement;
    const end = (v: 'go' | 'again' | 'film'): void => { unlockAudio(); if (v === 'film') sfx.tap(); else sfx.fanfare(); el.classList.add('out'); window.setTimeout(() => el.remove(), 260); done(v); };
    const draw = (): HTMLElement => h('div', { class: 'st-page st-title' },
      h('div', { class: 'st-top' }, btn(svg(ICON.back), o.leave, 'icon-btn', { 'aria-label': t('ui.menu') }), h('span', { class: 'grow' }), langButton(() => { const n = draw(); el.replaceWith(n); el = n; }), soundButton()),
      h('div', { class: 'st-hero' }, h('div', { class: 'st-logos' }, fargoLogo('on-dark'), depoLogo(true)), h('small', null, t('st.kicker')), h('h1', null, t('st.name')), h('p', null, t('st.pitch')),
        btn([svg(ICON.play), o.begun ? (o.month > 1 ? t('st.goMonth', o.month) : t('st.go')) : t('st.start')], () => end('go'), 'btn btn-primary btn-lg btn-block'),
        o.begun ? btn(t('st.again'), async () => { if ((await ask(t('st.again'), t('st.again.ask'), [{ label: t('ui.cancel'), cls: 'btn btn-primary' }, { label: t('st.again'), cls: 'btn' }], host)) === 1) end('again'); }, 'btn btn-ghost btn-block') : null,
        o.film ? btn([svg(ICON.play), t('film.again')], () => end('film'), 'btn btn-ghost btn-block') : null,
        h('p', { class: 'st-note' }, t('st.time'))));
    host.append((el = draw()));
  });
}

export interface Plan { month: number; title: string; text: string; goal: string; money: number; need: number; options: { id: 'work' | 'shop' | 'fast'; label: string }[] }
/** The morning: what kind of month this is going to be. */
export const morningCard = (host: HTMLElement, p: Plan): Promise<'work' | 'shop' | 'fast'> => choice(host, 'st-morning', (pick) => [
  h('div', { class: 'st-card' }, h('small', null, t('st.month', p.month) + ' · ' + som(p.money)), h('h2', null, p.title), h('p', null, p.text),
    p.goal ? h('div', { class: 'st-goal' }, h('span', null, t('st.day.goal', p.goal)), p.need ? h('b', null, short(Math.min(p.money, p.need)) + ' / ' + short(p.need)) : null, p.need ? h('div', { class: 'life-prog' }, h('i', { style: { width: Math.min(100, (p.money / p.need) * 100) + '%' } })) : null) : null,
    ...p.options.map((o, i) => btn(i ? o.label : [svg(ICON.play), o.label], () => pick(o.id), 'btn btn-block ' + (i ? 'btn-ghost' : 'btn-primary btn-lg'))),
    h('p', { class: 'st-note' }, t('st.day.note'))),
]);

export const sumCard = (host: HTMLElement, d: { parcels: number; income: number; costs: number; net: number }): Promise<void> => choice(host, 'st-sum', (pick) => {
  const big = h('b', null, som(0)), row = (a: string, b: string): HTMLElement => h('div', { class: 'st-row' }, h('span', null, a), h('b', null, b));
  countUp(big, 0, d.net, (n) => (n < 0 ? '−' : '+') + som(Math.abs(n)), 1200);
  if (d.net > 0) sfx.cash();
  return [h('div', { class: 'st-card' }, h('h2', null, t('st.sum')), h('div', { class: 'st-row big' }, h('span', null, t('st.sum.net')), big), row(t('st.sum.parcels'), num(d.parcels)), row(t('st.sum.income'), '+' + som(d.income)), row(t('st.sum.costs'), '−' + som(d.costs)),
    btn(t('st.sum.home'), () => pick(undefined), 'btn btn-primary btn-lg btn-block'))];
});

export const lostCard = (host: HTMLElement, cause: string, lost: number): Promise<void> => choice(host, 'st-sum', (pick) => [
  h('div', { class: 'st-card' }, h('h2', null, t('c.over.' + cause)), h('p', null, t(`c.over.${cause}.text`)), lost ? h('p', null, t('c.over.lost', som(lost))) : null, h('p', { class: 'st-note' }, t('c.over.real')),
    btn(t('st.lost'), () => pick(undefined), 'btn btn-primary btn-lg btn-block')),
]);

export const shopCard = (host: HTMLElement, share_: number, can: boolean): Promise<boolean> => choice(host, 'st-shop', (pick) => [
  h('div', { class: 'st-card' }, depoLogo(true), h('h2', null, t('st.shop.title')), h('p', null, t('st.shop.text', short(share_))),
    can ? btn(t('st.shop.open', short(share_)), () => pick(true), 'btn btn-primary btn-lg btn-block') : null, btn(t('st.shop.later'), () => pick(false), 'btn btn-ghost btn-block')),
]);

/** What became of everybody, and the way back into the game. */
export const endCard = (host: HTMLElement, d: { months: number; parcels: number; shops: string[] }): Promise<void> => choice(host, 'st-end', (pick) => {
  const list = h('ul', null, [1, 2, 3, 4, 5, 6, 7, 8].map((i) => h('li', { style: { animationDelay: 1.2 + i * 0.75 + 's' } }, t('st.end.' + i))));
  return [h('div', { class: 'st-card' }, h('h1', null, t('st.end.title')), h('p', { class: 'st-note' }, t('st.end.sub')), h('div', { class: 'life-map', html: shopMap(['tas', ...d.shops.filter((x) => x !== 'tas')]) }), h('p', null, h('b', null, t('st.end.stats', d.months, num(d.parcels), d.shops.length + 1))), list,
    btn(t('st.end.free'), () => pick(undefined), 'btn btn-primary btn-lg btn-block'),
    btn([svg(ICON.share), t('ui.share')], () => void share(t('st.end.share', d.months, d.shops.length + 1)), 'btn btn-block'),
    h('p', { class: 'st-note' }, t('st.end.cta')),
    h('div', { class: 'st-ctas' }, btn(t('hub.cta.courier'), () => openLink(links.courier()), 'btn btn-ghost'), btn(t('hub.cta.point'), () => openLink(links.openPoint()), 'btn btn-ghost')))];
});

/** A snapshot from somebody's memory slides into the picture. */
export function memory(host: HTMLElement, n: 1 | 2 | 3 | 4): () => void {
  const img = h('img', { alt: '', onerror: () => img.remove() }) as HTMLImageElement;
  const el = h('div', { class: 'st-memory m' + n }, n === 4 ? h('div', { class: 'life-map' }) : img, h('span', null, t('st.memory.' + n)));
  if (n === 4) {
    // the shops light up one after another
    const box = el.firstElementChild as HTMLElement, all = ['tas', 'sam', 'bux', 'and', 'xor', 'qqr', 'far', 'nam', 'qas', 'sur', 'nav', 'jiz', 'sir', 'tvl'];
    let i = 0;
    const next = (): void => { box.innerHTML = shopMap(all.slice(0, ++i)); if (i > 1) sfx.tick(); if (i < all.length && (i < 2 || el.isConnected)) window.setTimeout(next, 330); };
    next();
  } else img.src = asset(`story/${n}.webp`);
  host.append(el);
  return () => { el.classList.add('out'); window.setTimeout(() => el.remove(), 300); };
}

export function caption(host: HTMLElement, key: string): void {
  host.querySelectorAll('.st-cap').forEach((e) => e.remove());
  const el = h('div', { class: 'st-cap' }, h('b', null, t(key)), h('span', null, t(key + '.s')));
  host.append(el);
  window.setTimeout(() => el.remove(), 4600);
}
