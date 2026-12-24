// Small helpers for feel: instant taps, things that fly, numbers that float up, confetti,
// and a scope that cleans up every timer and listener when a screen goes away.
import { h } from '../shared/dom';

/** Reacts on pointer down (no delay on phones) and still works with a keyboard. */
export function tap<T extends HTMLElement>(el: T, fn: (ev: Event) => void): T {
  let last = -1e9;
  el.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    if ((el as unknown as HTMLButtonElement).disabled) return;
    last = performance.now();
    fn(ev);
  });
  el.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (performance.now() - last < 700) return;
    if ((el as unknown as HTMLButtonElement).disabled) return;
    fn(ev);
  });
  return el;
}

export interface Scope {
  readonly dead: boolean;
  after(ms: number, fn: () => void): void;
  loop(fn: (dt: number) => void): void;
  add(off: () => void): void;
  dispose(): void;
}

export function makeScope(): Scope {
  const timers = new Set<number>();
  const offs: (() => void)[] = [];
  let raf = 0;
  let dead = false;
  return {
    get dead() {
      return dead;
    },
    after(ms, fn) {
      if (dead) return;
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (!dead) fn();
      }, ms);
      timers.add(id);
    },
    loop(fn) {
      let prev = performance.now();
      const step = (now: number) => {
        if (dead) return;
        const dt = Math.min(0.1, Math.max(0, (now - prev) / 1000));
        prev = now;
        fn(dt);
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    },
    add(off) {
      if (dead) off();
      else offs.push(off);
    },
    dispose() {
      if (dead) return;
      dead = true;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      cancelAnimationFrame(raf);
      for (const off of offs.splice(0)) {
        try {
          off();
        } catch {
          /* a listener that is already gone */
        }
      }
    },
  };
}

function centre(r: DOMRect): { x: number; y: number } {
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Moves a picture from one element to another. Purely visual: the state has already changed. */
export function fly(layer: HTMLElement, markup: string, from: Element | DOMRect, to: Element | DOMRect, ms = 340, size = 44): void {
  const a = from instanceof Element ? from.getBoundingClientRect() : from;
  const b = to instanceof Element ? to.getBoundingClientRect() : to;
  if (!a.width && !a.height) return;
  const ca = centre(a);
  const cb = centre(b);
  const node = h('div', { class: 'dp-fly', html: markup });
  node.style.width = size + 'px';
  node.style.height = size + 'px';
  node.style.left = ca.x - size / 2 + 'px';
  node.style.top = ca.y - size / 2 + 'px';
  layer.appendChild(node);
  if (!node.animate) {
    node.remove();
    return;
  }
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;
  const anim = node.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 26}px) scale(1.18)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.86)`, opacity: 0.9 },
    ],
    { duration: ms, easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'forwards' },
  );
  const done = () => node.remove();
  anim.onfinish = done;
  anim.oncancel = done;
  window.setTimeout(done, ms + 400);
}

/** "+3 000 so‘m" rising from a spot. */
export function floater(layer: HTMLElement, text: string, at: Element | { x: number; y: number }, cls = ''): void {
  let x: number;
  let y: number;
  if (at instanceof Element) {
    const r = at.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top;
  } else {
    x = at.x;
    y = at.y;
  }
  const node = h('div', { class: 'dp-float ' + cls }, text);
  node.style.left = Math.max(64, Math.min(window.innerWidth - 64, x)) + 'px';
  node.style.top = Math.max(40, y) + 'px';
  layer.appendChild(node);
  window.setTimeout(() => node.remove(), 1100);
}

const CONFETTI = ['#ff6501', '#1c1c1c', '#ffb37a', '#1f7a35', '#e8b93c', '#ffffff'];

export function confetti(layer: HTMLElement, n = 36): void {
  const box = h('div', { class: 'dp-confetti' });
  for (let i = 0; i < n; i++) {
    const p = h('i');
    p.style.left = Math.random() * 100 + '%';
    p.style.background = CONFETTI[i % CONFETTI.length];
    p.style.animationDelay = Math.random() * 0.5 + 's';
    p.style.animationDuration = 1.6 + Math.random() * 1.2 + 's';
    p.style.setProperty('--dx', (Math.random() * 2 - 1) * 60 + 'px');
    p.style.setProperty('--rot', (Math.random() * 2 - 1) * 720 + 'deg');
    if (i % 3 === 0) p.style.borderRadius = '50%';
    box.appendChild(p);
  }
  layer.appendChild(box);
  window.setTimeout(() => box.remove(), 3400);
}

export function shake(el: HTMLElement): void {
  el.classList.remove('dp-shake');
  void el.offsetWidth;
  el.classList.add('dp-shake');
}

export function pop(el: HTMLElement): void {
  el.classList.remove('dp-pop');
  void el.offsetWidth;
  el.classList.add('dp-pop');
}
