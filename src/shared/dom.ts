// Tiny DOM helpers: the games use plain DOM for all 2D screens, so no UI framework is needed.

type Child = Node | string | number | null | undefined | false | Child[];
type Attrs = Record<string, unknown> | null;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Attrs,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = String(v);
      else if (k.startsWith('on') && typeof v === 'function') {
        el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      } else if (k === 'dataset' && typeof v === 'object') {
        Object.assign(el.dataset, v);
      } else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  append(el, children);
  return el;
}

export function append(el: Element, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

/** A button that reacts on pointer down for games (no 300 ms feel) but still works with keyboard. */
export function btn(label: Child, onTap: (ev: Event) => void, cls = 'btn', attrs: Attrs = null): HTMLButtonElement {
  const b = h('button', { type: 'button', class: cls, ...(attrs ?? {}) }, label);
  b.addEventListener('click', (ev) => {
    ev.preventDefault();
    onTap(ev);
  });
  return b;
}

export function svg(markup: string, cls = 'ico'): HTMLSpanElement {
  return h('span', { class: cls, html: markup, 'aria-hidden': 'true' });
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Deterministic random numbers, so the city is the same for every player. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(arr: readonly T[], rnd: () => number = Math.random): T {
  return arr[Math.floor(rnd() * arr.length)];
}

export function randInt(lo: number, hi: number, rnd: () => number = Math.random): number {
  return lo + Math.floor(rnd() * (hi - lo + 1));
}

export function vibrate(ms: number | number[]): void {
  try {
    if ('vibrate' in navigator) navigator.vibrate(ms);
  } catch {
    /* not supported */
  }
}
