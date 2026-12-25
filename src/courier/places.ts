// Where the courier stops for something other than a parcel: fuel (with the methane queue),
// the mechanic, the teahouse and home.
import { btn, h, pick, randInt } from '../shared/dom';
import { dist, num, som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { TRAFFIC_COLORS, buildCar, type CarMesh } from '../engine/cars';
import { buildPerson, type Person } from '../engine/people';
import type { Poi, Station } from './city';
import { FAMILY_GOAL, FUEL, LOW_FUEL, PRICES, QUEUE, RESCUE, SHIFT, type Grade } from './config';
import type { Game } from './game';
import type { Action } from './hud';
import { lunch } from './lunch';

interface QCar {
  mesh: CarMesh;
  slot: number;
  x: number;
  z: number;
  gone: number;
}

interface Queue {
  st: Station;
  grade: Grade;
  cars: QCar[];
  slot: number;
  t: number;
  phase: 'wait' | 'out' | 'fill' | 'leave';
  eventAt: number;
  fillT: number;
  units: number;
  cost: number;
  from: number;
  me: Person | null;
  leaveD: number;
}

const round1k = (n: number) => Math.round(n / 1000) * 1000;

export class Places {
  private q: Queue | null = null;
  private busy = false;
  /** the shift that has already had its lunch */
  private fed: object | null = null;

  constructor(private g: Game) {}

  // ---- what can be done right here ---------------------------------------------------------------

  actions(out: Action[]): void {
    const g = this.g;
    if (g.mode !== 'drive' || this.busy) return;
    // low on fuel: one press and the navigator leads to the nearest right station
    if (g.fuel < LOW_FUEL && !g.jobs.detour) {
      const p = this.station();
      const d = p ? Math.hypot(p.x - g.car.x, p.z - g.car.z) : 0;
      if (p && d > p.r + 2) out.push({ id: 'gofuel' + Math.round(d / 100), label: t('c.act.gofuel.' + g.spec.fuel, dist(d)), run: () => this.leadToFuel() });
    }
    if (g.car.kmh > 6) return;
    for (const p of g.city.pois) {
      if (Math.abs(p.x - g.car.x) > 30 || Math.abs(p.z - g.car.z) > 30) continue;
      if (!g.nearPoi(p, p.station ? 2 : 0)) continue;
      switch (p.type) {
        case 'methane': out.push({ id: 'q' + p.id, label: t('c.act.queue'), run: () => this.fuelAt(p) }); break;
        case 'petrol': out.push({ id: 'f' + p.id, label: t('c.act.fuel'), run: () => this.fuelAt(p) }); break;
        case 'charger': out.push({ id: 'e' + p.id, label: t('c.act.charge'), run: () => this.fuelAt(p) }); break;
        case 'usta': out.push({ id: 'u' + p.id, label: t('c.act.repair'), run: () => void this.usta() }); break;
        case 'choyxona': out.push({ id: 'c' + p.id, label: t('c.act.eat'), run: () => void this.choyxona(p) }); break;
        // not at the very start of the shift, when the car is still parked at home
        case 'home': if (!g.lead && (g.st.km > 0.12 || g.clock > SHIFT.startMin + 30)) out.push({ id: 'h' + p.id, label: t('c.act.home'), run: () => void this.home() }); break;
        default: break;
      }
    }
  }

  // ---- fuel --------------------------------------------------------------------------------------

  private station(): Poi | null {
    const g = this.g;
    return g.city.nearestPoi(g.spec.fuel === 'electric' ? 'charger' : g.spec.fuel, g.car.x, g.car.z);
  }

  private leadToFuel(): void {
    const p = this.station();
    if (!p) return;
    sfx.ok();
    this.g.jobs.setDetour({ x: p.x, z: p.z, front: p.front, label: tr(p.name), r: p.r });
  }

  private fuelAt(p: Poi): void {
    const g = this.g;
    const need = g.spec.fuel === 'methane' ? 'methane' : g.spec.fuel === 'petrol' ? 'petrol' : 'charger';
    if (p.type !== need) { toast(t('c.fuel.wrong.' + g.spec.fuel), 'info', 4200); this.leadToFuel(); return; }
    if (g.fuel > 0.93) { toast(t('c.fuel.full'), 'info'); return; }
    g.car.v = 0;
    if (p.type === 'methane') this.joinQueue(p.station!, 'methane');
    else if (p.type === 'petrol') void this.petrol(p.station!);
    else void this.charge();
  }

  private async petrol(st: Station): Promise<void> {
    const g = this.g;
    this.busy = true;
    const need = (1 - g.fuel) * FUEL.ai92.tank;
    const opt = (k: 'ai92' | 'ai95', name: string, cls: string) => ({ label: `${name} · ${num(FUEL[k].price)} · ${som(round1k(need * FUEL[k].price))}`, cls });
    const r = await g.choose(t('c.fuel.title'), t('c.fuel.pick', Math.round(need)), [opt('ai92', 'AI-92', 'btn btn-go'), opt('ai95', 'AI-95', 'btn'), { label: t('ui.cancel'), cls: 'btn btn-ghost' }]);
    this.busy = false;
    if (r === 0 || r === 1) this.joinQueue(st, r === 0 ? 'ai92' : 'ai95');
  }

  private async charge(): Promise<void> {
    const g = this.g, f = FUEL.electric;
    this.busy = true;
    const units = (1 - g.fuel) * f.tank, cost = round1k(units * f.price);
    const r = await g.choose(t('c.charge.title'), t('c.charge.text', Math.round(units), som(cost)), [{ label: t('c.act.charge'), cls: 'btn btn-go' }, { label: t('ui.cancel'), cls: 'btn btn-ghost' }]);
    if (r === 0) {
      await this.fillSheet(units, cost, f.unit, 3200);
      g.fuel = 1;
      g.pay(-cost, 'fuel');
      g.addTime(28);
      g.emptyReset();
    }
    this.busy = false;
  }

  /** The counter on the pump running up. */
  private fillSheet(units: number, cost: number, unit: string, ms: number): Promise<void> {
    return new Promise((resolve) => {
      const a = h('b', null, '0,0');
      const b = h('b', null, '0');
      const bar = h('i');
      const s = this.g.modal([h('div', { class: 'pump' }, h('div', { class: 'pump-row' }, a, h('small', null, unit)), h('div', { class: 'pump-row' }, b, h('small', null, t('c.som'))), h('div', { class: 'bar' }, bar))], { title: t('c.fuel.filling'), cls: 'phone-sheet' });
      const t0 = performance.now();
      sfx.fuel();
      const iv = window.setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / ms);
        a.textContent = (units * k).toFixed(1).replace('.', ',');
        b.textContent = num(cost * k);
        bar.style.width = k * 100 + '%';
        if (Math.random() < 0.2) sfx.fuel();
        if (k >= 1) { window.clearInterval(iv); sfx.ok(); window.setTimeout(() => { s.close(); resolve(); }, 450); }
      }, 60);
    });
  }

  private joinQueue(st: Station, grade: Grade): void {
    const g = this.g;
    const n = Math.min(g.yards.take(st), grade === 'methane' ? QUEUE.ahead.methane : QUEUE.ahead.petrol);
    const cars: QCar[] = [];
    for (let i = 0; i < n; i++) cars.push(this.queueCar(st, i));
    this.q = { st, grade, cars, slot: n, t: QUEUE.secPerCar * 0.6, phase: 'wait', eventAt: grade === 'methane' && n > 1 && Math.random() < 0.4 ? randInt(1, n - 1) : -1, fillT: 0, units: 0, cost: 0, from: 0, me: null, leaveD: 0 };
    this.busy = true;
    g.setMode('scene');
    g.car.v = 0;
    g.camScene = () => this.queueCam();
    g.hud.setAlert(t('c.queue.ahead', n), 'info');
    sfx.ok();
  }

  private queueCar(st: Station, slot: number): QCar {
    const sedan = Math.random() < 0.7;
    const mesh = buildCar(sedan ? { body: 'sedan', len: 4.4, wid: 1.72, hgt: 1.5, wheelR: 0.31 } : { body: 'van', len: 3.5, wid: 1.4, hgt: 1.9, wheelR: 0.27 }, { color: pick(TRAFFIC_COLORS), taxi: sedan && Math.random() < 0.25 });
    const p = st.queue[Math.min(slot, st.queue.length - 1)];
    mesh.group.position.set(p.x, 0, p.z);
    mesh.group.rotation.y = st.heading;
    this.g.world.scene.add(mesh.group);
    return { mesh, slot, x: p.x, z: p.z, gone: 0 };
  }

  private queueCam(): void {
    const g = this.g;
    const q = this.q;
    if (!q) return;
    const st = q.st;
    const fr = st.front;
    // from above the street, looking along the line of cars
    const mid = st.queue[Math.min(3, q.slot)];
    const cx = mid.x - fr.ix * 15 - fr.dx * 9, cz = mid.z - fr.iz * 15 - fr.dz * 9;
    const cam = g.world.camera;
    cam.position.x += (cx - cam.position.x) * 0.05;
    cam.position.y += (11 - cam.position.y) * 0.05;
    cam.position.z += (cz - cam.position.z) * 0.05;
    cam.lookAt(mid.x + fr.dx * 4, 0.8, mid.z + fr.dz * 4);
  }

  update(dt: number): void {
    const q = this.q;
    if (!q) return;
    const g = this.g;
    const st = q.st;
    // every car rolls up to its slot
    for (let i = q.cars.length - 1; i >= 0; i--) {
      const c = q.cars[i];
      if (c.gone > 0) {
        c.gone += dt;
        const d = c.gone * c.gone * 3.2;
        c.mesh.group.position.set(c.x + st.front.dx * d, 0, c.z + st.front.dz * d);
        if (c.gone > 3.2) { g.world.scene.remove(c.mesh.group); q.cars.splice(i, 1); }
        continue;
      }
      const p = st.queue[c.slot];
      c.x += (p.x - c.x) * Math.min(1, dt * 2.2);
      c.z += (p.z - c.z) * Math.min(1, dt * 2.2);
      c.mesh.group.position.set(c.x, 0, c.z);
    }
    const car = g.car;
    if (q.phase !== 'leave') {
      const p = st.queue[Math.min(q.slot, st.queue.length - 1)];
      car.x += (p.x - car.x) * Math.min(1, dt * 2.2);
      car.z += (p.z - car.z) * Math.min(1, dt * 2.2);
      let dh = st.heading - car.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      car.heading += dh * Math.min(1, dt * 3);
      car.y = 0;
      car.v = 0;
      car.apply(g.carMesh, dt);
    }

    if (q.phase === 'wait') {
      q.t -= dt;
      if (q.t <= 0) {
        q.t = QUEUE.secPerCar;
        const front = q.cars.find((c) => c.slot === 0 && c.gone === 0);
        if (front) { front.gone = 0.01; sfx.whoosh(); }
        for (const c of q.cars) if (c.gone === 0) c.slot--;
        q.slot--;
        g.addTime(2);
        if (q.slot <= 0) { q.slot = 0; q.phase = 'out'; g.hud.setAlert(null); void this.atPump(); return; }
        g.hud.setAlert(t('c.queue.ahead', q.slot), 'info');
        if (q.slot === q.eventAt) void this.queueEvent();
      }
    } else if (q.phase === 'fill') {
      q.fillT += dt;
      const k = Math.min(1, q.fillT / 3);
      g.fuel = q.from + (1 - q.from) * k;
      g.hud.setAlert(t('c.queue.filling', (q.units * k).toFixed(1).replace('.', ','), num(q.cost * k), q.grade === 'methane' ? t('c.queue.methane') : q.grade === 'ai92' ? 'AI-92' : 'AI-95', q.grade === 'methane' ? 'm³' : 'l'), 'info');
      if (Math.random() < dt * 3) sfx.fuel();
      g.refreshHud();
      if (k >= 1) {
        g.pay(-q.cost, 'fuel');
        g.octane = q.grade === 'ai95' ? 1.06 : 1;
        g.emptyReset();
        if (q.me) { g.world.scene.remove(q.me.group); q.me = null; sfx.door(); }
        q.phase = 'leave';
        g.hud.setAlert(null);
      }
    } else if (q.phase === 'leave') {
      q.leaveD += dt * 5;
      car.x += st.front.dx * dt * 5;
      car.z += st.front.dz * dt * 5;
      car.apply(g.carMesh, dt);
      if (q.leaveD > 8) this.endQueue();
    }
  }

  private async queueEvent(): Promise<void> {
    const g = this.g;
    if (Math.random() < 0.5) {
      const r = await g.choose(t('c.qe.cut.title'), t('c.qe.cut.text'), [
        { label: t('c.qe.cut.polite'), cls: 'btn btn-go' },
        { label: t('c.qe.cut.let'), cls: 'btn' },
        { label: t('c.qe.cut.horn'), cls: 'btn' },
      ]);
      const q = this.q;
      if (!q) return;
      if (r === 0) { g.kind(); toast(t('c.qe.cut.politeDone'), 'good', 3200); }
      else if (r === 1) {
        for (const c of q.cars) if (c.gone === 0 && c.slot >= q.slot) c.slot++;
        const nc = this.queueCar(q.st, q.slot);
        q.cars.push(nc);
        q.slot++;
        g.kind();
        g.hud.setAlert(t('c.queue.ahead', q.slot), 'info');
        toast(t('c.qe.cut.letDone'), 'info', 3200);
      } else { sfx.horn(); g.reliability(-1); toast(t('c.qe.cut.hornDone'), 'bad', 3200); }
    } else {
      const r = await g.choose(t('c.qe.somsa.title'), t('c.qe.somsa.text', som(PRICES.somsa)), [
        { label: t('c.qe.somsa.yes'), cls: 'btn btn-go' },
        { label: t('c.qe.somsa.no'), cls: 'btn' },
      ]);
      if (r === 0) { g.pay(-PRICES.somsa, 'food'); g.rest(25); toast(t('c.eat.done'), 'good'); }
    }
  }

  private async atPump(): Promise<void> {
    const g = this.g;
    const q = this.q!;
    if (q.grade === 'methane') await g.choose(t('c.queue.rule.title'), t('c.queue.rule.text'), [{ label: t('c.queue.rule.ok'), cls: 'btn btn-go' }]);
    if (!this.q) return;
    sfx.door();
    const me = buildPerson(g.me);
    const fr = q.st.front;
    me.group.position.set(g.car.x - fr.ix * 2.4 - fr.dx * 1.5, 0, g.car.z - fr.iz * 2.4 - fr.dz * 1.5);
    me.group.rotation.y = Math.atan2(fr.ix, fr.iz);
    me.pose = 'phone';
    g.world.scene.add(me.group);
    q.me = me;
    q.from = g.fuel;
    q.units = (1 - g.fuel) * FUEL[q.grade].tank;
    q.cost = round1k(q.units * FUEL[q.grade].price);
    q.fillT = 0;
    q.phase = 'fill';
  }

  private endQueue(): void {
    const g = this.g;
    const q = this.q;
    if (!q) return;
    for (const c of q.cars) g.world.scene.remove(c.mesh.group);
    if (q.me) g.world.scene.remove(q.me.group);
    this.q = null;
    g.yards.release();
    this.busy = false;
    g.camScene = null;
    g.camYaw = g.car.heading;
    g.hud.setAlert(null);
    if (g.mode === 'scene') g.setMode('drive');
  }

  // ---- mechanic, teahouse, home ------------------------------------------------------------------

  private async usta(): Promise<void> {
    const g = this.g;
    this.busy = true;
    if (g.damage < 3) { await g.choose(t('c.usta.title'), t('c.usta.fine'), [{ label: t('ui.ok') }]); this.busy = false; return; }
    const cost = round1k(g.damage * PRICES.repairPerPoint);
    const r = await g.choose(t('c.usta.title'), t('c.usta.text', Math.round(g.damage), som(cost)), [{ label: t('c.usta.fix'), cls: 'btn btn-go' }, { label: t('c.later'), cls: 'btn' }]);
    if (r === 0) {
      g.pay(-cost, 'repair');
      g.addTime(15 + g.damage * 0.5);
      g.damage = 0;
      save().courier.damage = 0;
      g.wear();
      sfx.ok();
      toast(t('c.usta.done'), 'good');
      g.refreshHud();
    }
    this.busy = false;
  }

  private async choyxona(p: Poi): Promise<void> {
    const g = this.g;
    this.busy = true;
    // at noon there is more to it than a snack
    if (g.clock > 11.4 * 60 && g.clock < 15.2 * 60 && this.fed !== g.st) {
      const w = await g.choose(tr(p.name), t('c.lu.text'), [{ label: t('c.lu.in'), cls: 'btn btn-go' }, { label: t('c.lu.quick'), cls: 'btn' }, { label: t('c.later'), cls: 'btn btn-ghost' }]);
      if (w === 0) { this.fed = g.st; try { await lunch(g); } finally { this.busy = false; } return; }
      if (w === 2) { this.busy = false; return; }
    }
    const r = await g.choose(tr(p.name), t('c.eat.text'), [
      { label: t('c.eat.osh', som(PRICES.osh)), cls: 'btn btn-go' },
      { label: t('c.eat.somsa', som(PRICES.somsa)), cls: 'btn' },
      { label: t('c.eat.tea', som(PRICES.tea)), cls: 'btn' },
      { label: t('c.later'), cls: 'btn btn-ghost' },
    ]);
    if (r < 3) {
      const [cost, energy, min] = r === 0 ? [PRICES.osh, 65, 30] : r === 1 ? [PRICES.somsa, 25, 10] : [PRICES.tea, 10, 5];
      g.pay(-cost, 'food');
      g.rest(energy);
      g.addTime(min);
      g.energy = Math.min(100, g.energy + min * 0.06);
      toast(t('c.eat.done'), 'good');
      g.refreshHud();
    }
    this.busy = false;
  }

  private async home(): Promise<void> {
    const g = this.g;
    const s = save().courier;
    this.busy = true;
    const done = () => { this.busy = false; };
    const send = (n: number) => btn(som(n), () => {
      if (s.money < n) { sfx.bad(); toast(t('c.home.poor'), 'bad'); return; }
      g.pay(-n, 'family', true);
      s.family += n;
      sfx.cash();
      toast(t('c.home.sent', som(n)), 'good', 3000);
      g.kind();
      meter.style.width = Math.min(100, (g.st.family / FAMILY_GOAL) * 100) + '%';
      total.textContent = som(s.family);
      persist();
    }, 'btn');
    const meter = h('i', { style: { width: Math.min(100, (g.st.family / FAMILY_GOAL) * 100) + '%' } });
    const total = h('b', null, som(s.family));
    const sh = g.modal([
      h('p', { class: 'sheet-text' }, t('c.home.text')),
      h('div', { class: 'home-fam' }, h('span', null, t('c.home.total')), total),
      h('div', { class: 'bar' }, meter),
      h('small', { class: 'muted' }, t('c.home.goal', som(FAMILY_GOAL))),
      h('div', { class: 'pick-row' }, send(50_000), send(100_000), send(200_000)),
      h('div', { class: 'sheet-actions' },
        btn(t('c.home.in'), () => { sh.close(); void g.visit(s.home.home).then(() => { g.addTime(20); g.rest(24); }); }, 'btn'),
        btn(t('c.home.rest'), () => { g.addTime(30); g.rest(28); toast(t('c.home.rested'), 'good'); sh.close(); }, 'btn'),
        btn(t('c.home.end'), () => { sh.close(); window.setTimeout(() => g.endShift(), 200); }, 'btn btn-primary')),
    ], { title: t('c.home.title'), dismissable: true, onClose: done });
  }

  // ---- when it goes wrong ------------------------------------------------------------------------

  async outOfFuel(): Promise<void> {
    const g = this.g;
    if (this.busy) return;
    this.busy = true;
    sfx.bad();
    await g.choose(t('c.empty.title'), t('c.empty.text', som(RESCUE.price)), [{ label: t('c.empty.tow'), cls: 'btn btn-primary' }]);
    g.pay(-Math.min(RESCUE.price, Math.max(0, save().courier.money)), 'fuel');
    g.addTime(10);
    g.fuel = RESCUE.fuel;
    g.emptyReset();
    this.leadToFuel();
    this.busy = false;
  }

  async dozeOff(): Promise<void> {
    const g = this.g;
    if (g.mode !== 'drive') return;
    if (g.car.kmh > 30) { g.flash('hit'); g.gameOver('asleep'); return; }
    this.busy = true;
    g.car.v = 0;
    await g.choose(t('c.doze.title'), t('c.doze.text'), [{ label: t('ui.ok'), cls: 'btn btn-primary' }]);
    g.addTime(60);
    g.energy = 32;
    this.busy = false;
  }

  dispose(): void {
    this.endQueue();
  }
}
