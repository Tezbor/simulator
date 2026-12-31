// Routes over the real streets and the turn prompts the courier's phone shows. The route is planned
// again a few times a second from wherever the car is: no "off route" bookkeeping needed.
import { turnAngle, type City, type Exit, type Frontage, type Pose, type Segment } from './city';

export type Turn = 'left' | 'right' | 'keepLeft' | 'keepRight' | 'straight' | 'uturn' | 'arrive';

export interface Route {
  pts: { x: number; z: number }[];
  total: number;
  turn: Turn;
  turnDist: number;
  /** street after the turn, or the street of the destination */
  street: string;
  /** on arrival: which side the destination is on */
  side: 'left' | 'right';
}

export interface NavTarget { x: number; z: number; front?: Frontage | null; /** with a trailer nobody turns round in the road if there is another way */ long?: boolean }

const COST = { straight: 0, left: 14, right: 8, uturn: 120 };
const exitsCache = new WeakMap<City, Exit[][]>();

/** State 2·id is the street a→b, 2·id+1 is b→a. */
function exitsOf(city: City, st: number): Exit[] {
  let c = exitsCache.get(city);
  if (!c) { c = []; exitsCache.set(city, c); }
  return (c[st] ??= city.exits(city.segs[st >> 1], st & 1 ? -1 : 1));
}

const pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };

function trace(city: City, seg: Segment, from: number, to: number, out: { x: number; z: number }[]): void {
  const add = (s: number) => { city.pose(seg, s, pose); out.push({ x: pose.x, z: pose.z }); };
  add(from);
  if (to >= from) { for (let i = 0; i < seg.cum.length; i++) if (seg.cum[i] > from && seg.cum[i] < to) add(seg.cum[i]); }
  else for (let i = seg.cum.length - 1; i >= 0; i--) if (seg.cum[i] < from && seg.cum[i] > to) add(seg.cum[i]);
  add(to);
}

/** To the airport and back: the last stretch is no street of the map. */
function beyond(city: City, px: number, pz: number, heading: number, target: NavTarget, plan: () => Route): Route {
  // the road between the front road and the first street belongs to the airport too
  const a = city.airport, link = Math.abs(px - a.ex) < 9 && pz > a.ez - 2, out = pz > a.z - 8, there = target.z > a.z - 8;
  if (!there && !out && !(link && pz > a.ez + 3)) return plan();
  if (!there) {
    // off the forecourt or out of the yard, along the front road and up to the first street
    const r = streets(city, a.ex, a.ez, Math.PI, target), side = a.ex > px ? 1 : -1, way = [{ x: px, z: pz }];
    let left = Math.abs(a.ex - px), turn: Turn = side > 0 ? 'left' : 'right';
    if (pz > a.z + 11) { way.push({ x: px, z: a.z + 6 }); left = pz - a.z - 6; turn = side > 0 ? 'right' : 'left'; }
    if (pz > a.z - 1 && Math.abs(a.ex - px) > 7) way.push({ x: a.ex, z: a.z + 6 }); else if (pz <= a.z - 1) { left = 0; turn = r.turn; }
    way.push({ x: a.ex, z: a.ez });
    let len = 0;
    for (let i = 1; i < way.length; i++) len += Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z);
    return { ...r, pts: [...way, ...r.pts], total: r.total + len, turn, turnDist: left || len + r.turnDist };
  }
  const last = [{ x: target.x, z: a.z + 6 }, { x: target.x, z: target.z }], from = out ? [{ x: px, z: pz }] : link ? [{ x: px, z: pz }, { x: a.ex, z: a.z + 6 }] : [{ x: a.ex, z: a.ez }, { x: a.ex, z: a.z + 6 }];
  // on the forecourt already, or on the other side of the hall
  const more = out && pz > a.z + 13 ? [{ x: px, z: pz }, last[1]] : [...from, ...last];
  let len = 0;
  for (let i = 1; i < more.length; i++) len += Math.hypot(more[i].x - more[i - 1].x, more[i].z - more[i - 1].z);
  if (out || link) return { pts: more, total: len, turn: len < 60 ? 'arrive' : 'straight', turnDist: len, street: '', side: 'right' };
  // to the street that leads there, not to the one that happens to be nearest on the map
  const r = streets(city, px, pz, heading, { x: a.ex, z: a.ez, long: target.long, front: city.poisOf('airport')[0]?.front });
  r.pts.pop();
  r.pts.push(...more);
  r.total += len;
  if (r.turn === 'arrive') { r.turn = 'straight'; r.turnDist = r.total; }
  return r;
}
export function planRoute(city: City, px: number, pz: number, heading: number, target: NavTarget): Route { return beyond(city, px, pz, heading, target, () => streets(city, px, pz, heading, target)); }
function streets(city: City, px: number, pz: number, heading: number, target: NavTarget): Route {
  const S = city.segs.length * 2;
  const dist = new Float64Array(S).fill(Infinity);
  const prev = new Int32Array(S).fill(-1);
  const done = new Uint8Array(S);
  const loc = city.locate(px, pz);
  const tn = target.front ? { seg: target.front.seg, s: target.front.s } : city.nearestSeg(target.x, target.z);

  // ---- where the route may begin: `dist` is the way driven up to the END of each street ----
  const startS = new Float64Array(S).fill(-1);
  const begin = (seg: Segment, s: number, extra: number) => {
    for (const dir of [1, -1]) {
      if (city.lanes(seg, dir) === 0) continue;
      const k = seg.id * 2 + (dir > 0 ? 0 : 1);
      city.pose(seg, s, pose);
      const facing = (Math.sin(heading) * pose.tx + Math.cos(heading) * pose.tz) * dir;
      const d = (dir > 0 ? seg.len - s : s) + extra + (facing < -0.25 && (seg.r > 0 || target.long) ? (target.long ? 700 : 70) : 0);
      if (d < dist[k]) { dist[k] = d; startS[k] = s; }
    }
  };
  if (loc.node) {
    for (const m of loc.node.arms) {
      const s = m.end ? m.seg.len : 0;
      if (city.lanes(m.seg, m.end ? -1 : 1) === 0) continue;
      const k = m.seg.id * 2 + m.end;
      const h = city.headingAt(m.seg, m.end) + (m.end ? Math.PI : 0);
      const d = m.seg.len + Math.abs(turnAngle(heading, h)) * 25;
      if (d < dist[k]) { dist[k] = d; startS[k] = s; }
    }
  }
  if (!loc.node || dist.every((d) => d === Infinity)) {
    const n = loc.seg ? { seg: loc.seg, s: loc.s ?? 0, d: 0 } : city.nearestSeg(px, pz);
    begin(n.seg, n.s, n.d);
  }

  // ---- shortest way over streets ----
  const goals = [1, -1].filter((d) => city.lanes(tn.seg, d) > 0).map((d) => ({ k: tn.seg.id * 2 + (d > 0 ? 0 : 1), d, wrong: target.front && target.front.dir !== d ? (tn.seg.road.lanes > 1 ? 90 : 12) : 0 }));
  let bestCost = Infinity, bestK = -1, bestPrev = -2;
  // already on the right street, with the place still ahead
  for (const g of goals) {
    if (startS[g.k] < 0) continue;
    const ahead = (tn.s - startS[g.k]) * g.d;
    const c = dist[g.k] - (g.d > 0 ? tn.seg.len - tn.s : tn.s) + g.wrong;
    if (ahead > -4 && c < bestCost) { bestCost = c; bestK = g.k; bestPrev = -1; }
  }
  const heap: [number, number][] = [];
  const push = (d: number, k: number) => {
    let i = heap.push([d, k]) - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = (): [number, number] => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  for (let k = 0; k < S; k++) if (dist[k] < Infinity) push(dist[k], k);
  while (heap.length) {
    const [d, u] = pop();
    if (done[u] || d > bestCost) continue;
    done[u] = 1;
    for (const e of exitsOf(city, u)) {
      const k = e.seg.id * 2 + (e.dir > 0 ? 0 : 1);
      const w = d + (target.long ? (e.kind === 'uturn' ? 900 : COST[e.kind]) + (e.seg.road.cls > 1 ? e.seg.len * 0.5 : 0) : COST[e.kind]) + 12;
      const g = goals.find((q) => q.k === k);
      if (g) {
        const c = w + (g.d > 0 ? tn.s : tn.seg.len - tn.s) + g.wrong;
        if (c < bestCost) { bestCost = c; bestK = k; bestPrev = u; }
      }
      if (w + e.seg.len < dist[k] && e.seg.open) { dist[k] = w + e.seg.len; prev[k] = u; push(dist[k], k); }
    }
  }

  // ---- the line to draw, and the next thing to tell the driver ----
  const chain: number[] = [];
  if (bestK >= 0) { chain.push(bestK); for (let k = bestPrev; k >= 0 && chain.length < 200; k = prev[k]) { chain.push(k); if (prev[k] < 0) break; } }
  chain.reverse();
  const pts: { x: number; z: number }[] = [{ x: px, z: pz }];
  const len = () => { let t = 0; for (let i = 1; i < pts.length; i++) t += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return t; };
  let turn: Turn = 'arrive', turnDist = -1, street = tn.seg.road.name;
  chain.forEach((k, i) => {
    const seg = city.segs[k >> 1], fwd = !(k & 1);
    const from = i === 0 && startS[k] >= 0 ? startS[k] : fwd ? 0 : seg.len;
    const to = i === chain.length - 1 ? tn.s : fwd ? seg.len : 0;
    trace(city, seg, from, to, pts);
    if (turnDist >= 0 || i === chain.length - 1) return;
    const nx = chain[i + 1];
    const all = exitsOf(city, k), e = all.find((q) => q.seg.id === nx >> 1 && (q.dir < 0) === !!(nx & 1));
    if (e && e.kind !== 'straight') { turn = e.kind; turnDist = len(); street = e.seg.road.name; }
    else if (e) {
      // a fork: two streets that both go more or less straight on
      const o = all.find((q) => q !== e && q.kind === 'straight');
      if (o) { turn = e.angle > o.angle ? 'keepLeft' : 'keepRight'; turnDist = len(); street = e.seg.road.name; }
    }
  });
  pts.push({ x: target.x, z: target.z });
  const total = len();
  if (chain.length) {
    const k = chain[0], seg = city.segs[k >> 1];
    city.pose(seg, Math.max(0, startS[k]), pose);
    const facing = (Math.sin(heading) * pose.tx + Math.cos(heading) * pose.tz) * (k & 1 ? -1 : 1);
    if (facing < -0.4 && !loc.node && total > 14) { turn = 'uturn'; turnDist = 0; }
  }
  if (turnDist < 0) turnDist = total;

  // Which side the destination is on when we arrive.
  let side: 'left' | 'right' = 'right';
  if (bestK >= 0) {
    city.pose(tn.seg, tn.s, pose);
    const lat = (-(target.x - pose.x) * pose.tz + (target.z - pose.z) * pose.tx) * (bestK & 1 ? -1 : 1);
    side = lat >= 0 ? 'right' : 'left';
  }
  return { pts, total, turn, turnDist, street, side };
}

/** On foot: the shortest way along any street, one-way or not, with the same turn prompts. */
export function walkRoute(city: City, px: number, pz: number, heading: number, target: NavTarget): Route { return beyond(city, px, pz, heading, target, () => paths(city, px, pz, heading, target)); }
function paths(city: City, px: number, pz: number, heading: number, target: NavTarget): Route {
  const from = city.nearestSeg(px, pz, false), to = target.front ? { seg: target.front.seg, s: target.front.s } : city.nearestSeg(target.x, target.z, false);
  const n = city.nodes.length, far = new Float64Array(n).fill(Infinity), via: ({ seg: Segment; end: 0 | 1 } | null)[] = new Array(n).fill(null), over = new Uint8Array(n);
  far[from.seg.a.id] = from.s; far[from.seg.b.id] = from.seg.len - from.s;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!over[i] && far[i] < Infinity && (u < 0 || far[i] < far[u])) u = i;
    if (u < 0) break;
    over[u] = 1;
    for (const m of city.nodes[u].arms) {
      const v = (m.end ? m.seg.a : m.seg.b).id;
      if (far[u] + m.seg.len < far[v]) { far[v] = far[u] + m.seg.len; via[v] = { seg: m.seg, end: m.end }; }
    }
  }
  const a = to.seg.a.id, b = to.seg.b.id, viaA = far[a] + to.s, viaB = far[b] + to.seg.len - to.s, straight = from.seg === to.seg ? Math.abs(to.s - from.s) : Infinity;
  const pts = [{ x: px, z: pz }], legs: { seg: Segment; from: number; to: number }[] = [];
  if (straight <= Math.min(viaA, viaB)) legs.push({ seg: from.seg, from: from.s, to: to.s });
  else {
    let v = viaA <= viaB ? a : b;
    legs.push({ seg: to.seg, from: viaA <= viaB ? 0 : to.seg.len, to: to.s });
    for (let i = 0; i < 200; i++) {
      const q = via[v];
      if (!q) break;
      legs.push({ seg: q.seg, from: q.end ? q.seg.len : 0, to: q.end ? 0 : q.seg.len });
      v = (q.end ? q.seg.b : q.seg.a).id;
    }
    legs.push({ seg: from.seg, from: from.s, to: v === from.seg.a.id ? 0 : from.seg.len });
    legs.reverse();
  }
  // right next to it nobody walks to the middle of the road first
  if (Math.hypot(target.x - px, target.z - pz) > 26) for (const l of legs) trace(city, l.seg, l.from, l.to, pts);
  pts.push({ x: target.x, z: target.z });
  let total = 0, turn: Turn = 'arrive', turnDist = -1, street = to.seg.road.name, gone = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  const way = (l: (typeof legs)[number], s: number): number => { city.pose(l.seg, s, pose); return Math.atan2(pose.tx, pose.tz) + (l.to < l.from ? Math.PI : 0); };
  for (let i = 0; i < legs.length - 1; i++) {
    gone += Math.abs(legs[i].to - legs[i].from);
    const d = turnAngle(way(legs[i], legs[i].to), way(legs[i + 1], legs[i + 1].from));
    if (Math.abs(d) > 0.62) { turn = d > 0 ? 'left' : 'right'; turnDist = gone; street = legs[i + 1].seg.road.name; break; }
  }
  if (turnDist < 0) turnDist = total;
  const dx = target.x - px, dz = target.z - pz;
  return { pts, total, turn, turnDist, street, side: dx * Math.cos(heading) - dz * Math.sin(heading) > 0 ? 'left' : 'right' };
}

/** Driving distance between two kerb points, for pricing offers. */
export function driveDistance(city: City, ax: number, az: number, b: NavTarget): number {
  return planRoute(city, ax, az, 0, b).total;
}
