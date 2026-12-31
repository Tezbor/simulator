// Three papers in the director's office: read, sign with a finger, and the stamp comes down.
import { btn, h, vibrate } from '../shared/dom';
import { t } from '../shared/i18n';
import { sfx } from '../shared/audio';

function paper(host: HTMLElement, n: number, of: number): Promise<void> {
  return new Promise((done) => {
    const c = h('canvas', { width: 640, height: 200, 'aria-label': t('st.sign.hint') }) as HTMLCanvasElement, ctx = c.getContext('2d')!;
    const stamp = h('div', { class: 'st-stamp' }, h('b', null, 'FARGO'), h('span', null, t('st.sign.ok')));
    const auto = btn(t('st.sign.auto'), () => void scribble(), 'btn btn-ghost');
    const el = h('div', { class: 'st-paper', style: { '--tilt': (n - 2) * 1.2 + 'deg' } },
      h('small', null, `№ ${n} / ${of}`), h('h2', null, t('st.sign.' + n)),
      h('ol', null, ['a', 'b', 'c'].map((k) => h('li', null, t('st.sign.' + n + k)))),
      h('div', { class: 'st-line' }, c, h('span', null, t('st.sign.hint'))), stamp, auto);
    ctx.lineWidth = 7; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = '#1f3f9c';
    let len = 0, id = -1, x = 0, y = 0, over = false;
    const at = (e: PointerEvent): [number, number] => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 640, ((e.clientY - r.top) / r.height) * 200]; };
    const to = (a: number, b: number): void => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(a, b); ctx.stroke(); len += Math.hypot(a - x, b - y); x = a; y = b; };
    const finish = (): void => {
      if (over) return;
      over = true;
      auto.remove();
      el.classList.add('signed');
      window.setTimeout(() => { stamp.classList.add('on'); sfx.punch(); vibrate(40); }, 260);
      window.setTimeout(() => { el.classList.add('off'); sfx.paper(); }, 1250);
      window.setTimeout(() => { el.remove(); done(); }, 1550);
    };
    c.addEventListener('pointerdown', (e) => { if (over) return; id = e.pointerId; [x, y] = at(e); try { c.setPointerCapture(id); } catch { /* old browsers */ } el.classList.add('drawn'); });
    c.addEventListener('pointermove', (e) => { if (e.pointerId === id && !over) to(...at(e)); });
    const up = (e: PointerEvent): void => { if (e.pointerId !== id) return; id = -1; if (len > 260) finish(); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    const scribble = async (): Promise<void> => {
      if (over) return;
      auto.disabled = true;
      el.classList.add('drawn');
      x = 150; y = 120;
      for (let i = 1; i <= 34; i++) { const k = i / 34; to(150 + k * 330 + Math.sin(k * 26) * 22, 112 + Math.sin(k * 21) * 52 * (1 - k * 0.7)); if (i % 2) await new Promise((r) => setTimeout(r, 16)); }
      finish();
    };
    host.append(el);
    sfx.paper();
  });
}

export async function signPapers(host: HTMLElement): Promise<void> {
  const el = h('div', { class: 'st-desk' });
  host.append(el);
  for (let i = 1; i <= 3 && el.isConnected; i++) await paper(el, i, 3);
  el.remove();
}
