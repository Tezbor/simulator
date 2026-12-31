// Small hands-on moments of the job: scanning, the photo report, counting change, loading.
import { btn, h, pick, randInt } from '../shared/dom';
import { som, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { save } from '../shared/store';
import { fargoLogo } from '../shared/ui';
import type { Game } from './game';

/** The mark on the parcels he carries: the one on his car and his vest. */
const boxMark = (): HTMLElement => {
  const s = save().courier;
  return s.sticker && s.logo !== 'fargo' ? h('img', { src: `./brand/${s.logo}-logo.svg`, alt: '', draggable: 'false' }) : fargoLogo();
};

/** A marker runs along a bar; stop it in the green. Resolves with how well (0–1). */
export function timing(g: Game, title: string, hint: string, button: string, kind: 'scan' | 'photo' | 'push'): Promise<number> {
  if (g.hasty) return Promise.resolve(1);
  return new Promise((resolve) => {
    const mark = h('i', { class: 'tm-mark' });
    const zone = h('i', { class: 'tm-zone' });
    const bar = h('div', { class: 'tm-bar' }, zone, mark);
    // at the teahouse: two backs, and the bowl one sees between them now and then
    const man = (cls: string): HTMLElement => h('div', { class: 'tm-man ' + cls }, h('i'), h('b'));
    const frame = kind === 'push' ? h('div', { class: 'tm-frame tm-push' }, h('div', { class: 'tm-bowl' }), man('l'), man('r'))
      : h('div', { class: 'tm-frame tm-' + kind }, h('div', { class: 'tm-parcel' }, h('span', null, boxMark())), kind === 'photo' ? h('div', { class: 'tm-corners' }) : h('div', { class: 'tm-laser' }));
    let pos = 0;
    let dir = 1;
    let raf = 0;
    let last = performance.now();
    let done = false;
    const speed = 1.15 + Math.random() * 0.35;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      pos += dir * speed * dt;
      if (pos > 1) { pos = 1; dir = -1; }
      if (pos < 0) { pos = 0; dir = 1; }
      mark.style.left = pos * 100 + '%';
      if (kind === 'photo') frame.style.setProperty('--off', (pos - 0.5) * 60 + 'px');
      else if (kind === 'push') frame.style.setProperty('--gap', Math.max(0, 1 - Math.abs(pos - 0.5) / 0.3) * 46 + 'px');
      if (!done) raf = requestAnimationFrame(tick);
    };
    const s = g.modal([
      h('p', { class: 'sheet-text' }, hint),
      frame,
      bar,
      btn(button, () => {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf);
        const q = Math.max(0, 1 - Math.abs(pos - 0.5) / 0.5);
        const good = q > 0.72;
        if (kind === 'photo') sfx.shutter(); else if (good) sfx.scan(); else sfx.bad();
        frame.classList.add(good ? 'ok' : 'meh');
        window.setTimeout(() => { s.close(); resolve(q); }, 520);
      }, 'btn btn-go btn-lg btn-block'),
    ], { title, cls: 'phone-sheet' });
    raf = requestAnimationFrame(tick);
  });
}

/** Pick the right one of three (the change to give back, the code the recipient says). */
export function pickOne(g: Game, title: string, text: string | Node, options: string[], right: number): Promise<boolean> {
  if (g.hasty) return Promise.resolve(true);
  return new Promise((resolve) => {
    let tries = 0;
    const row = h('div', { class: 'pick-row' });
    const s = g.modal([typeof text === 'string' ? h('p', { class: 'sheet-text' }, text) : text, row], { title, cls: 'phone-sheet' });
    options.forEach((o, i) => {
      const b = btn(o, () => {
        if (i === right) {
          sfx.ok();
          b.classList.add('right');
          window.setTimeout(() => { s.close(); resolve(tries === 0); }, 380);
        } else {
          tries++;
          sfx.bad();
          b.classList.add('wrong');
          b.disabled = true;
        }
      }, 'btn btn-lg pick');
      row.appendChild(b);
    });
  });
}

/** Three sums, one of them right. */
export function changeOptions(due: number): { opts: string[]; right: number } {
  const wrong = new Set<number>();
  while (wrong.size < 2) {
    const w = due + pick([-10_000, -5_000, -2_000, 2_000, 5_000, 10_000]);
    if (w > 0 && w !== due) wrong.add(w);
  }
  const all = [due, ...wrong].sort(() => Math.random() - 0.5);
  return { opts: all.map((n) => som(n)), right: all.indexOf(due) };
}

export function codeOptions(code: string): { opts: string[]; right: number } {
  const set = new Set<string>([code]);
  while (set.size < 3) {
    const a = code.split('');
    const i = randInt(0, 3);
    a[i] = String((Number(a[i]) + randInt(1, 8)) % 10);
    if (Math.random() < 0.5) { const j = (i + 1) % 4; const x = a[i]; a[i] = a[j]; a[j] = x; }
    set.add(a.join(''));
  }
  const all = [...set].sort(() => Math.random() - 0.5);
  return { opts: all.map((c) => c.split('').join(' ')), right: all.indexOf(code) };
}

/** Arm against arm: she pushes all the time, and only quick taps push back. Four and a bit a second win, one thumb can do it. */
export function tug(g: Game, title: string, hint: string, button: string): Promise<boolean> {
  if (g.hasty) return Promise.resolve(false);
  return new Promise((resolve) => {
    const mark = h('i', { class: 'tug-mark' }), bar = h('div', { class: 'tug-bar' }, mark);
    let k = 0.5, t0 = performance.now(), last = t0, raf = 0, on = true;
    const end = (won: boolean): void => { if (!on) return; on = false; cancelAnimationFrame(raf); window.removeEventListener('keydown', key); s.close(); resolve(won); };
    const push = (): void => { if (!on) return; k += 0.06; sfx.tap(); if (k >= 1) { mark.style.left = '100%'; end(true); } };
    const key = (e: KeyboardEvent): void => { if (!e.repeat && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE')) { e.preventDefault(); push(); } };
    const b = h('button', { type: 'button', class: 'btn btn-primary btn-big tug-go', onpointerdown: (e: Event) => { e.preventDefault(); push(); } }, button);
    const s = g.modal([h('p', { class: 'tug-how' }, hint), bar, b], { title, dismissable: false, cls: 'tug-sheet' });
    window.addEventListener('keydown', key);
    const tick = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      // harder with every second
      k -= dt * (0.12 + ((now - t0) / 1000) * 0.015);
      mark.style.left = `${Math.max(0, Math.min(1, k)) * 100}%`;
      bar.style.setProperty('--k', String(k));
      if (k <= 0) end(false); else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame((n) => { t0 = last = n; tick(n); });
  });
}

/** Loading at the sorting centre: scan your own parcels, leave the ones of another route. */
export function loading(g: Game, routeCode: string, count: number): Promise<number> {
  if (g.hasty) return Promise.resolve(0);
  return new Promise((resolve) => {
    let left = count;
    let mistakes = 0;
    const other = String.fromCharCode(65 + ((routeCode.charCodeAt(0) - 65 + 1 + randInt(0, 3)) % 6)) + randInt(10, 99);
    const tiles: { mine: boolean; label: string }[] = [];
    for (let i = 0; i < count; i++) tiles.push({ mine: true, label: routeCode + '-' + String(i + 1).padStart(2, '0') });
    for (let i = 0; i < Math.max(2, Math.round(count / 3)); i++) tiles.push({ mine: false, label: other + '-' + String(randInt(1, 30)).padStart(2, '0') });
    tiles.sort(() => Math.random() - 0.5);
    const counter = h('b', null, '0 / ' + count);
    const grid = h('div', { class: 'load-grid' });
    const s = g.modal([
      h('p', { class: 'sheet-text' }, t('c.load.hint', routeCode)),
      h('div', { class: 'load-head' }, h('span', null, t('c.load.code')), h('b', { class: 'load-code' }, routeCode), h('span', { class: 'grow' }), counter),
      grid,
      btn(t('c.load.skip'), () => { sfx.tap(); s.close(); resolve(mistakes); }, 'btn btn-ghost btn-block'),
    ], { title: t('c.load.title'), cls: 'phone-sheet' });
    for (const tile of tiles) {
      const b = btn([h('i', { class: 'load-bar' }), h('span', null, tile.label)], () => {
        if (b.classList.contains('done')) return;
        if (tile.mine) {
          sfx.scan();
          b.classList.add('done');
          left--;
          counter.textContent = count - left + ' / ' + count;
          if (left === 0) window.setTimeout(() => { s.close(); resolve(mistakes); }, 420);
        } else {
          sfx.bad();
          mistakes++;
          b.classList.add('wrong');
          b.disabled = true;
        }
      }, 'load-tile');
      grid.appendChild(b);
    }
  });
}
