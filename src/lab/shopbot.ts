// Development only: plays the walk-in Depo+ shop like a person would, by the hints on the screen.
//   const b = (await import('/src/lab/shopbot.ts')).shopBot(__mk); then b.tick(1 / 30) before every step
import { STANDS, blocked, type Pt } from '../depo/marketScene';

const C = 0.2;
const cell = (v: number) => Math.round(v / C);
function route(a: Pt, b: Pt): Pt[] {
  const key = (x: number, z: number) => x + ',' + z;
  const sx = cell(a.x), sz = cell(a.z), gx = cell(b.x), gz = cell(b.z);
  const from = new Map<string, string | null>([[key(sx, sz), null]]);
  const q: [number, number][] = [[sx, sz]];
  let best: [number, number] = [sx, sz], bd = Infinity;
  for (let i = 0; i < q.length; i++) {
    const [x, z] = q[i];
    const d = Math.hypot(x - gx, z - gz);
    if (d < bd) { bd = d; best = [x, z]; }
    if (!d) break;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const k = key(x + dx, z + dz);
      if (from.has(k) || blocked((x + dx) * C, (z + dz) * C) || blocked((x + dx) * C, z * C) || blocked(x * C, (z + dz) * C)) continue;
      from.set(k, key(x, z));
      q.push([x + dx, z + dz]);
    }
  }
  const out: Pt[] = [];
  for (let k: string | null = key(...best); k; k = from.get(k)!) { const [x, z] = k.split(',').map(Number); out.push({ x: x * C, z: z * C }); }
  return out.reverse();
}

export function shopBot(m: any) {
  let path: Pt[] = [], think = 0, wait = 0, t = 0;
  const log: string[] = [];
  const click = (b: HTMLElement | undefined | null) => { if (b) { log.push(Math.round(t) + ' ' + b.textContent); b.click(); } return !!b; };
  return {
    log,
    tick(dt: number, slow = 0.35): void {
      t += dt;
      const mv = m.input.move;
      m.input.update = () => {};
      mv.x = mv.y = 0;
      wait -= dt;
      if (wait > 0) return;
      const sheet = document.querySelector('.sheet-wrap:not(.out)');
      if (sheet) {
        const bs = [...sheet.querySelectorAll<HTMLButtonElement>('.mk-find .btn, .mk-opts .btn')];
        const head = m.queue[0];
        let b = bs.find((x) => head?.parcel && x.textContent!.startsWith(head.parcel.code)) ?? bs[0];
        if (!m.over && head?.cart.length && sheet.querySelector('.mk-q')) {
          const n = (s: string | null | undefined) => Number((s ?? '').replace(/\D/g, ''));
          const sums = [...sheet.querySelectorAll('.mk-sum b')].map((x) => n(x.textContent));
          b = bs.find((x) => n(x.textContent) === sums[1] - sums[0]) ?? b;
        }
        if (!m.over) click(b);
        wait = slow;
        return;
      }
      const head = m.queue[0]?.ready ? m.queue[0] : null;
      let g = m.goal().at as Pt | null;
      let want = /^(open|put|give|find|acc|till|rec|pick)/;
      const busy = head || m.held || m.onCounter().length || m.visitors.some((v: any) => v.kind === 'courier' && v.ready);
      if (m.open && !busy) {
        const low = STANDS.map((_, i) => [m.missing(i), i]).sort((a, b) => b[0] - a[0])[0];
        g = low[0] > 3 ? STANDS[low[1]] : { x: -2.2, z: -1.95 };
        want = /^fill/;
      }
      if (!(head?.kind === 'pickup' && head.parcel.at === 'shelf')) want = new RegExp(want.source.replace('find|', ''));
      else if (!m.held) want = /^find/;
      if (m.held && head?.parcel === m.held) want = /^give/;
      const i = m.actions.findIndex((a: any) => want.test(a.id) && !(a.id.startsWith('put') && m.onShelf(Number(a.id[3])).length > 5));
      if (i >= 0 && !(g && want.source.includes('find') && Math.hypot(g.x - m.pos.x, g.z - m.pos.z) > 0.5 && !m.actions[i].id.startsWith('give'))) {
        if (click(m.actEl.children[i])) { wait = slow; think = 0; path = []; return; }
      }
      think -= dt;
      if (!path.length || think <= 0) { think = 0.6; path = g ? route(m.pos, g).slice(1) : []; }
      while (path.length && Math.hypot(path[0].x - m.pos.x, path[0].z - m.pos.z) < 0.13) path.shift();
      if (path.length) { const dx = path[0].x - m.pos.x, dz = path[0].z - m.pos.z, l = Math.hypot(dx, dz) || 1; mv.x = dx / l; mv.y = -dz / l; }
    },
  };
}
