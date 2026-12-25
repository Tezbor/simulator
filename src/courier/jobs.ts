// The work itself, the way the Fargo driver app does it: offers with a price, first to accept
// gets the job; express parcels shop → door, and a same-day route loaded at the sorting centre.
import * as THREE from 'three';
import { btn, clear, h, pick, randInt } from '../shared/dom';
import { clock, km, num, som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { customer, type CustomerLine, heardFrom } from './voice';
import { links, openLink } from '../shared/links';
import { carPlus } from '../life/data';
import { buildPerson, animatePerson, randomLook, type Person } from '../engine/people';
import type { Address, Poi } from './city';
import { hasKeys } from '../engine/input';
import { CURB_H } from './citymesh';
import { PAY, RANKS, RELIABILITY, SHIFT, SIZE_RANK, rankFor, type SizeClass } from './config';
import { goalRow } from './garage';
import type { Game, Target } from './game';
import type { Action } from './hud';
import { driveDistance, planRoute } from './nav';
import { changeOptions, codeOptions, loading, pickOne, timing } from './minigames';

type PKind = 'plain' | 'cod' | 'code';

interface Parcel {
  to: Address | null;
  depo: Poi | null;
  name: string;
  female: boolean;
  note: number;
  kind: PKind;
  cod: number;
  code: string;
  mood: 'nice' | 'plain' | 'rude';
  home: boolean;
  /** how many parcels go to this address, and what they pay together */
  n: number;
  pay: number;
  state: 'todo' | 'ok' | 'depo' | 'failed';
}

interface Offer {
  type: 'express' | 'route';
  from: Poi;
  parcels: Parcel[];
  price: number;
  km: number;
  size: SizeClass;
  locked: boolean;
  /** seconds the job may take */
  allow: number;
  step: number;
  t: number;
  stepT: number;
  code: string;
}

interface Job {
  offer: Offer;
  phase: 'toPickup' | 'walkPickup' | 'carry' | 'toDrop' | 'walkDrop' | 'walkBack';
  idx: number;
  deadline: number;
  greeted: boolean;
}

const NAMES: [string, boolean][] = [
  ['Aziz', false], ['Dilnoza', true], ['Jasur', false], ['Malika', true], ['Sardor', false], ['Nigora', true], ['Bobur', false], ['Shahlo', true],
  ['Otabek', false], ['Gulnora', true], ['Rustam', false], ['Zilola', true], ['Farrux', false], ['Madina', true], ['Sherzod', false], ['Nodira', true],
  ['Ulug‘bek', false], ['Feruza', true], ['Akmal', false], ['Sevara', true],
];
const NOTES = 6;
const round500 = (n: number) => Math.round(n / 500) * 500;
const delay = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const mmss = (sec: number) => { const s = Math.max(0, Math.round(sec)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

export class Jobs {
  job: Job | null = null;
  offer: Offer | null = null;
  detour: Target | null = null;
  private card: HTMLElement | null = null;
  private priceEl: HTMLElement | null = null;
  private barEl: HTMLElement | null = null;
  private upEl: HTMLElement | null = null;
  private eachEl: HTMLElement | null = null;
  private nextT = 6;
  /** no offers for now */
  rest = false;
  private routeDone = false;
  private listed: Offer[] = [];
  private door: { x: number; z: number } | null = null;
  private doorRing: THREE.Mesh;
  private doorBeam: THREE.Mesh;
  private npc: Person | null = null;
  private npcPos = { x: 0, z: 0 };
  flow = false;
  /** the parcel has gone ahead through the air: only the signature is missing */
  private tossed = false;
  private tut = 0;
  private moved = 0;
  private phoneClose: (() => void) | null = null;

  constructor(private g: Game) {
    const m = new THREE.MeshBasicMaterial({ color: 0x1fae4b, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
    this.doorRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 24).rotateX(-Math.PI / 2), m);
    this.doorBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 16, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x1fae4b, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.doorRing.visible = this.doorBeam.visible = false;
    this.doorRing.renderOrder = this.doorBeam.renderOrder = 4;
    g.world.scene.add(this.doorRing, this.doorBeam);
  }

  // ---- offers ----------------------------------------------------------------------------------

  private parcel(to: Address | null, depo: Poi | null, payEach: number, n: number): Parcel {
    const [name, female] = pick(NAMES);
    const r = Math.random();
    const kind: PKind = depo ? 'plain' : r < 0.5 ? 'plain' : r < 0.75 ? 'cod' : 'code';
    const m = Math.random();
    return {
      to, depo, name, female, note: randInt(0, NOTES - 1), kind, cod: randInt(4, 38) * 5_000 + pick([0, 1_000, 2_000, 3_000]),
      code: String(randInt(1000, 9999)), mood: m < 0.17 ? 'rude' : m < 0.6 ? 'nice' : 'plain', home: depo ? true : Math.random() < 0.86, n, pay: payEach * n, state: 'todo',
    };
  }

  /** A few of many, by chance. */
  private some<T>(list: T[], n: number): T[] {
    const a = list.slice();
    for (let i = 0; i < Math.min(n, a.length); i++) { const k = randInt(i, a.length - 1); [a[i], a[k]] = [a[k], a[i]]; }
    return a.slice(0, n);
  }

  private fits = false;

  /** What the orders pay besides the tariff: less for whom nobody trusts, more for whoever comes in a better car. */
  private relK(): number {
    const s = save().courier;
    return (s.reliability < RELIABILITY.threshold ? 0.7 : 1) * (1 + carPlus(s.car));
  }

  private makeExpress(): Offer | null {
    const g = this.g;
    const px = g.car.x, pz = g.car.z;
    // near by the streets, not by the ruler: one-way streets make long ways round
    const shops = g.city.poisOf('shop').map((p) => ({ p, d: Math.hypot(p.x - px, p.z - pz) })).filter((s) => s.d > 60).sort((a, b) => a.d - b.d).slice(0, 6)
      .map((s) => ({ p: s.p, d: planRoute(g.city, px, pz, g.car.heading, { x: s.p.x, z: s.p.z, front: s.p.front }).total })).sort((a, b) => a.d - b.d);
    if (!shops.length) return null;
    const from = shops[Math.floor(Math.random() * Math.min(2, shops.length))].p;
    const homes = this.some(g.city.addressable().filter((b) => { const d = Math.hypot(b.front.cx - from.x, b.front.cz - from.z); return d > 130 && d < 560; }), 12)
      .map((b) => ({ b, d: driveDistance(g.city, from.x, from.z, { x: b.front.cx, z: b.front.cz, front: b.front }) })).sort((a, b) => a.d - b.d);
    if (!homes.length) return null;
    const fit = homes.filter((q) => q.d > PAY.expressWay[0] && q.d < PAY.expressWay[1]), to = (fit.length ? pick(fit) : homes[0]).b;
    const toDepo = Math.random() < 0.2;
    const depo = toDepo ? g.city.nearestPoi('depo', to.front.cx, to.front.cz) : null;
    const end = depo ? { x: depo.x, z: depo.z, front: depo.front } : { x: to.front.cx, z: to.front.cz, front: to.front };
    const metres = driveDistance(g.city, from.x, from.z, end);
    const r = Math.random();
    let size: SizeClass = r < 0.7 ? 'S' : r < 0.92 ? 'M' : 'L';
    // what does not fit into the car is a taste of a bigger one: seldom, never first and never twice running
    if (SIZE_RANK[size] > SIZE_RANK[g.spec.size] && (!this.fits || Math.random() < 0.6)) size = g.spec.size;
    this.fits = SIZE_RANK[size] <= SIZE_RANK[g.spec.size];
    const n = Math.round(randInt(...PAY.bundle[size]) * g.load), each = round500((PAY.expressBase + (PAY.expressPerKm * metres) / 1000) * this.relK());
    const toPickup = driveDistance(g.city, px, pz, { x: from.x, z: from.z, front: from.front });
    // driving at city speed plus the two stops, with some slack
    const allow = Math.round((((metres + toPickup) / 7.5 + 75) * 1.5) / 10) * 10;
    return {
      type: 'express', from, parcels: [this.parcel(depo ? null : to, depo, each, n)], price: each * n, km: metres / 1000, size,
      locked: SIZE_RANK[size] > SIZE_RANK[g.spec.size], allow, step: 0, t: 20, stepT: PAY.expressStepSec, code: '',
    };
  }

  private makeRoute(): Offer | null {
    const g = this.g;
    const n = Math.max(3, Math.round(PAY.routeStops[g.spec.size] / Math.sqrt(g.load)));
    const hub = g.city.hub;
    // one neighbourhood not far from the hub; from door to door always the nearest next
    const all = g.city.addressable().filter((b) => Math.hypot(b.front.cx - hub.x, b.front.cz - hub.z) < PAY.routeWithin);
    if (all.length < n) return null;
    const way = (x: number, z: number, b: Address): number => driveDistance(g.city, x, z, { x: b.front.cx, z: b.front.cz, front: b.front });
    const starts = this.some(all.filter((b) => Math.hypot(b.front.cx - hub.x, b.front.cz - hub.z) > 220), 8).map((b) => ({ b, d: way(hub.x, hub.z, b) })).sort((a, b) => a.d - b.d);
    if (!starts.length) return null;
    const order: Address[] = [starts[Math.floor(Math.random() * Math.min(4, starts.length))].b];
    while (order.length < n) {
      const l = order[order.length - 1].front;
      const near = all.filter((b) => order.every((q) => Math.hypot(q.front.cx - b.front.cx, q.front.cz - b.front.cz) > 45)).sort((a, b) => Math.hypot(a.front.cx - l.cx, a.front.cz - l.cz) - Math.hypot(b.front.cx - l.cx, b.front.cz - l.cz)).slice(0, 7);
      if (!near.length) return null;
      order.push(near.map((b) => ({ b, d: way(l.cx, l.cz, b) })).sort((a, b) => a.d - b.d)[0].b);
    }
    const each = round500(PAY.routePerParcel * this.relK());
    let metres = 0;
    let lx = hub.x, lz = hub.z;
    for (const b of order) { metres += driveDistance(g.city, lx, lz, { x: b.front.cx, z: b.front.cz, front: b.front }); lx = b.front.cx; lz = b.front.cz; }
    const code = String.fromCharCode(65 + randInt(0, 5)) + randInt(10, 99);
    // the drive to the hub and round the addresses, loading, and a walk to every door
    const toHub = driveDistance(g.city, g.car.x, g.car.z, { x: hub.x, z: hub.z, front: hub.front });
    const parcels = order.map((b) => this.parcel(b, null, each, Math.round(randInt(PAY.routeBundle[0], PAY.routeBundle[1]) * g.load)));
    return {
      type: 'route', from: hub, parcels, price: parcels.reduce((a, p) => a + p.pay, 0), km: metres / 1000, size: g.spec.size,
      locked: false, allow: Math.round(((metres + toHub) / 6.5 + n * 45 + 80) / 10) * 10, step: 0, t: 30, stepT: 99, code,
    };
  }

  private ring(o: Offer): void {
    const g = this.g;
    this.closeCard();
    this.offer = o;
    sfx.offer();
    const p0 = o.parcels[0];
    const toName = o.type === 'route' ? t('c.offer.stops', o.parcels.length) + ' · ' + g.city.districtAt(p0.to!.front.cx, p0.to!.front.cz)
      : p0.depo ? tr(p0.depo.name) : g.city.address(p0.to!);
    const away = driveDistance(g.city, g.car.x, g.car.z, { x: o.from.x, z: o.from.z, front: o.from.front });
    const many = o.parcels.reduce((a, p) => a + p.n, 0);
    this.priceEl = h('b', { class: 'offer-price' }, som(o.price));
    this.eachEl = h('span', { class: 'offer-each' }, t('c.offer.sum', many, num(Math.round(o.price / many))));
    this.upEl = h('span', { class: 'offer-up' });
    this.barEl = h('i');
    const accept = btn(t('c.offer.accept'), () => this.accept(o), 'btn btn-go btn-lg grow');
    if (o.locked) accept.disabled = true;
    this.card = h('div', { class: 'offer-card' + (o.type === 'route' ? ' by-round' : '') },
      h('div', { class: 'offer-bar' }, this.barEl),
      h('div', { class: 'offer-head' },
        h('span', { class: 'chip ' + (o.type === 'route' ? 'chip-blue' : 'chip-go') }, t(o.type === 'route' ? 'c.offer.route' : 'c.offer.express')),
        h('span', { class: 'chip' }, t('c.offer.size', o.size)),
        h('span', { class: 'grow' }),
        h('span', { class: 'offer-till' }, t('c.offer.till', mmss(o.allow)))),
      h('div', { class: 'offer-way' }, h('i', { class: 'dot a' }), h('span', null, tr(o.from.name)), h('i', { class: 'dot b' }), h('span', null, toName)),
      h('div', { class: 'offer-meta' }, t('c.offer.meta', km(away), km(o.km * 1000))),
      h('div', { class: 'offer-money' }, this.priceEl, this.eachEl, this.upEl),
      o.locked ? h('p', { class: 'offer-locked' }, t('c.offer.locked', o.size)) : null,
      h('div', { class: 'offer-actions' }, btn(t(o.locked ? 'ui.close' : 'c.offer.decline'), () => this.decline(), 'btn'), accept),
    );
    g.el.appendChild(this.card);
    g.hud.setBadge(1);
  }

  private closeCard(): void {
    this.card?.remove();
    this.card = null;
    this.offer = null;
    this.g.hud.setBadge(0);
  }

  /** Something happens in the street: no offers now. */
  hush(): void { if (this.offer) this.closeCard(); this.nextT = Math.max(this.nextT, 5); }

  private decline(): void {
    sfx.tap();
    this.closeCard();
    this.nextT = 7 + Math.random() * 5;
  }

  accept(o: Offer): void {
    const g = this.g;
    if (this.job || o.locked) return;
    sfx.ok();
    this.closeCard();
    this.phoneClose?.();
    this.listed = this.listed.filter((x) => x !== o);
    if (o.type === 'route') this.routeDone = true;
    this.job = { offer: o, phase: 'toPickup', idx: 0, deadline: g.time + o.allow, greeted: false };
    this.detour = null;
    this.sync();
    toast(t(o.type === 'route' ? 'c.job.goHub' : 'c.job.goShop'), 'good', 3200);
    if (this.tut === 1) this.tut = 2;
  }

  /** Give the job back: allowed, but it costs trust. */
  release(): void {
    if (!this.job) return;
    this.g.reliability(RELIABILITY.release);
    toast(t('c.job.released'), 'bad', 3200);
    this.endJob(false);
  }

  // ---- where the job sends the car ---------------------------------------------------------------

  private jobTarget(): Target | null {
    const j = this.job;
    if (!j) return null;
    if (j.phase === 'toPickup') {
      const p = j.offer.from;
      return { x: p.x, z: p.z, front: p.front, label: tr(p.name), r: p.r + 1 };
    }
    if (j.phase === 'toDrop') {
      const p = j.offer.parcels[j.idx];
      if (p.depo) return { x: p.depo.x, z: p.depo.z, front: p.depo.front, label: tr(p.depo.name), r: 10 };
      const b = p.to!;
      return { x: b.front.cx, z: b.front.cz, front: b.front, label: this.g.city.address(b), r: 10 };
    }
    return null;
  }

  sync(): void {
    this.g.setTarget(this.detour ?? this.jobTarget());
  }

  setDetour(tg: Target | null): void {
    if (tg?.aside) this.g.street.leave(); else if (!tg) this.g.street.back();
    this.detour = tg;
    this.sync();
  }

  private npcFemale = false;
  private npcPitch = 1;

  private setDoor(x: number, z: number): void {
    this.door = { x, z };
    const y = this.g.city.heightAt(x, z, CURB_H);
    this.doorRing.position.set(x, y + 0.06, z);
    this.doorBeam.position.set(x, y + 8, z);
    this.doorRing.visible = this.doorBeam.visible = true;
  }

  private clearDoor(): void {
    this.door = null;
    this.doorRing.visible = this.doorBeam.visible = false;
  }

  private spawnNpc(x: number, z: number, female: boolean, faceX: number, faceZ: number): void {
    this.removeNpc();
    const look = randomLook(Math.random);
    look.female = female;
    if (!female && look.hat === 'scarf') look.hat = 'none';
    if (female && (look.hat === 'doppi' || look.hat === 'cap')) look.hat = 'scarf';
    const p = buildPerson(look);
    p.group.position.set(x, this.g.city.heightAt(x, z, CURB_H), z);
    p.group.rotation.y = Math.atan2(faceX - x, faceZ - z);
    this.g.world.scene.add(p.group);
    this.npc = p;
    this.npcFemale = female;
    this.npcPitch = 0.94 + Math.random() * 0.13;
    this.npcPos.x = x; this.npcPos.z = z;
  }

  private removeNpc(): void {
    if (this.npc) this.g.world.scene.remove(this.npc.group);
    this.npc = null;
  }

  private say(text: string, cls = ''): void {
    this.g.hud.bubble(this.npcPos.x, 2.25, this.npcPos.z, text, 3000, cls);
  }

  /** A recorded line: the words over the head, and the voice. */
  private aloud(line: CustomerLine, cls = '', ms = 3000, behindDoor = false): void {
    if (!heardFrom(line, this.npcFemale)) this.g.hud.bubble(this.npcPos.x, 2.25, this.npcPos.z, t('c.vo.' + line), ms, cls);
    customer(line, this.npcFemale, this.npcPitch, behindDoor);
  }

  /** What the courier says: one of a few lines, in his own voice. */
  private me(...ids: string[]): void {
    const m = this.g.mouth;
    m.say(m.next(...ids), this.g.foot.at, 'b-me', true);
  }

  // ---- at the kerb and at the door ---------------------------------------------------------------

  private async parked(): Promise<void> {
    const g = this.g;
    const j = this.job;
    if (!j || this.flow) return;
    sfx.door();
    if (j.phase === 'toPickup') {
      if (j.offer.type === 'route') { await this.loadRoute(); return; }
      j.phase = 'walkPickup';
      g.setTarget(null);
      const p = j.offer.from;
      this.setDoor(p.doorX + p.front.ix * -1.4, p.doorZ + p.front.iz * -1.4);
      this.spawnNpc(p.doorX, p.doorZ, Math.random() < 0.4, p.front.cx, p.front.cz);
      g.foot.enter();
      g.hud.setHint(t('c.hint.door'));
      return;
    }
    if (j.phase !== 'toDrop') return;
    const p = j.offer.parcels[j.idx];
    this.flow = true;
    if (p.depo) {
      this.flow = false;
      j.phase = 'walkDrop';
      g.setTarget(null);
      this.setDoor(p.depo.doorX - p.depo.front.ix * 1.4, p.depo.doorZ - p.depo.front.iz * 1.4);
      this.spawnNpc(p.depo.doorX, p.depo.doorZ, Math.random() < 0.5, p.depo.front.cx, p.depo.front.cz);
      g.foot.enter();
      g.foot.carry(true);
      g.hud.setHint(t('c.hint.door'));
      return;
    }
    const b = p.to!;
    const lines = h('div', { class: 'stop-card' },
      h('div', { class: 'stop-name' }, p.name, h('span', { class: 'chip' }, t(p.kind === 'cod' ? 'c.stop.cod' : p.kind === 'code' ? 'c.stop.code' : 'c.stop.plain'))),
      h('div', { class: 'stop-addr' }, g.city.address(b)),
      p.n > 1 ? h('div', { class: 'stop-many' }, t('c.stop.many', p.n, p.name)) : null,
      h('div', { class: 'stop-note' }, h('small', null, t('c.stop.note')), h('p', null, t('c.note.' + p.note))),
      p.kind === 'cod' ? h('div', { class: 'stop-cod' }, t('c.stop.collect'), ' ', h('b', null, som(p.cod))) : null,
    );
    const r = await g.choose(t('c.stop.title', j.idx + 1, j.offer.parcels.length), lines, [
      { label: t('c.stop.ack'), cls: 'btn btn-go' },
      { label: t('c.stop.call'), cls: 'btn' },
    ]);
    if (r === 1) await this.callRecipient(p, false);
    this.flow = false;
    if (!this.job) return;
    j.phase = 'walkDrop';
    g.setTarget(null);
    this.setDoor(b.doorX - b.front.ix * 1.4, b.doorZ - b.front.iz * 1.4);
    // at home, but inside until the courier knocks
    if (p.home) { this.spawnNpc(b.doorX, b.doorZ, p.female, b.front.cx, b.front.cz); if (this.npc) this.npc.group.visible = false; }
    g.foot.enter();
    g.foot.carry(true);
    g.hud.setHint(t('c.hint.door'));
  }

  /** Calls go through the call centre: neither side sees the other's number. */
  private async callRecipient(p: Parcel, noAnswerAtDoor: boolean): Promise<'coming' | 'neighbour' | 'depo' | 'none'> {
    const g = this.g;
    sfx.ring();
    const s = g.modal([h('div', { class: 'call' }, h('div', { class: 'call-ava' }, p.name.slice(0, 1)), h('b', null, p.name), h('span', null, t('c.call.masked')), h('div', { class: 'call-dots' }, h('i'), h('i'), h('i')))], { title: t('c.call.title'), cls: 'phone-sheet' });
    await delay(1900);
    s.close();
    let out: 'coming' | 'neighbour' | 'depo' | 'none';
    if (!noAnswerAtDoor) out = 'coming';
    else { const r = Math.random(); out = r < 0.4 ? 'neighbour' : r < 0.8 ? 'depo' : 'none'; }
    await g.choose(p.name, t('c.call.' + out), [{ label: t('ui.ok'), cls: 'btn btn-go' }]);
    if (out === 'coming' && !p.home) { p.home = true; }
    return out;
  }

  private async loadRoute(): Promise<void> {
    const g = this.g;
    const j = this.job!;
    this.flow = true;
    g.setMode('scene');
    const mistakes = await loading(g, j.offer.code, j.offer.parcels.length);
    g.addTime(12);
    if (mistakes > 0) { g.reliability(-1); toast(t('c.load.mistake'), 'bad', 3000); } else toast(t('c.load.done', j.offer.parcels.reduce((a, p) => a + p.n, 0)), 'good', 3000);
    this.flow = false;
    g.setMode('drive');
    j.phase = 'toDrop';
    j.idx = 0;
    this.sync();
  }

  private async atDoor(): Promise<void> {
    const g = this.g;
    const j = this.job;
    if (!j || this.flow) return;
    this.flow = true;
    g.hud.setHint(null);
    try {
      if (j.phase === 'walkPickup') {
        this.aloud('shop');
        if (this.npc) this.npc.pose = 'give';
        const q = await timing(g, t('c.scan.title'), t('c.scan.hint'), t('c.scan.btn'), 'scan');
        if (q < 0.5) toast(t('c.scan.again'), 'info');
        if (this.npc) this.npc.pose = 'idle';
        g.foot.carry(true);
        j.phase = 'carry';
        this.clearDoor();
        toast(t('c.job.toCar'), 'good', 2800);
      } else if (j.phase === 'walkDrop') {
        await this.handover(j, j.offer.parcels[j.idx]);
      }
    } finally {
      this.flow = false;
    }
  }

  private async handover(j: Job, p: Parcel): Promise<void> {
    const g = this.g;
    const late = g.time > j.deadline;
    this.tossed = false;

    await g.street.sniff();
    if (p.depo) {
      this.aloud('depo');
      await timing(g, t('c.scan.title'), t('c.depo.hint'), t('c.scan.btn'), 'scan');
      g.foot.carry(false);
      this.finishParcel(j, p, 'depo', false, late);
      return;
    }

    if (!p.home) {
      const r = await g.choose(t('c.nohome.title'), t('c.nohome.text'), [
        { label: t('c.stop.call'), cls: 'btn btn-go' },
        { label: t('c.nohome.fail'), cls: 'btn' },
      ]);
      const out = r === 0 ? await this.callRecipient(p, true) : 'none';
      if (out === 'depo') {
        p.depo = g.city.nearestPoi('depo', p.to!.front.cx, p.to!.front.cz);
        p.pay = Math.round(p.pay * PAY.depoFallbackShare);
        // a route takes it to the point after the other stops
        if (j.offer.type === 'route') { j.offer.parcels.splice(j.idx, 1); j.offer.parcels.push(p); j.idx--; }
        this.afterStop(j, false);
        return;
      }
      if (out === 'none') {
        g.pay(PAY.failedAttempt, 'jobs');
        g.st.failed++;
        p.state = 'failed';
        toast(t('c.nohome.logged'), 'info', 3000);
        g.foot.carry(false);
        this.afterStop(j, true);
        return;
      }
      const b = p.to!;
      this.spawnNpc(b.doorX + b.front.dx * 2.2, b.doorZ + b.front.dz * 2.2, Math.random() < 0.5, g.foot.x, g.foot.z);
      this.aloud('neighbour');
      p.mood = 'plain';
      p.kind = 'plain';
    }

    const npc = this.npc;
    if (npc && !npc.group.visible) {
      sfx.knock();
      await g.wait(0.7);
      this.aloud('who', '', 1200, true);
      await g.wait(1.2);
      this.aloud('coming', '', 1700, true);
      await g.wait(1.8);
      sfx.door();
      npc.group.visible = true;
    }
    let greeted = false;
    if (p.mood === 'rude') {
      if (npc) npc.pose = 'angry';
      const k = randInt(0, 2);
      if (late) this.aloud('late', 'b-angry'); else if (k === 0) this.aloud('waiting', 'b-angry'); else this.aloud(k === 1 ? 'rude1' : 'rude2', 'b-angry');
      const r = await g.choose(p.name, t('c.rude.text'), [
        { label: t('c.say.sorry'), cls: 'btn btn-go' },
        { label: t('c.say.argue'), cls: 'btn' },
        { label: t('c.say.hit'), cls: 'btn btn-danger' },
      ]);
      if (r === 0) {
        this.me('dl.l1', 'dl.l2');
        await g.wait(0.9);
        this.aloud('ok');
        if (npc) npc.pose = 'idle';
        g.kind();
        greeted = true;
      } else if (r === 1) {
        this.me('dl.a1', 'dl.a2');
        await g.wait(0.9);
        this.aloud('complain', 'b-angry');
        g.reliability(RELIABILITY.rude);
        toast(t('c.rude.cost'), 'bad', 3000);
      } else {
        g.foot.pose('punch');
        sfx.punch();
        g.flash('hit');
        if (npc) npc.pose = 'fallen';
        this.aloud('hey', 'b-angry');
        await g.wait(1.1);
        g.foot.pose('idle');
        g.services.report('c.v.assault', 'assault');
        g.reliability(RELIABILITY.failed);
        g.st.failed++;
        p.state = 'failed';
        g.foot.carry(false);
        this.afterStop(j, true);
        return;
      }
    } else {
      if (npc) npc.pose = 'wave';
      this.aloud('hello');
      const r = await g.choose(p.name, t('c.greet.text'), [
        { label: t('c.say.salom'), cls: 'btn btn-go' },
        { label: t('c.say.silent'), cls: 'btn' },
      ]);
      if (npc) npc.pose = 'idle';
      if (r === 0) {
        greeted = true;
        this.me('dl.s1', 'dl.s2', 'dl.s3');
        g.kind();
        if (!p.female) {
          const r2 = await g.choose(p.name, t('c.shake.text'), [
            { label: t('c.say.shake'), cls: 'btn btn-go' },
            { label: t('c.say.skip'), cls: 'btn' },
          ]);
          if (r2 === 0) {
            g.foot.pose('shake');
            if (npc) npc.pose = 'shake';
            sfx.ok();
            await g.wait(1.2);
            g.foot.pose('carry');
            if (npc) npc.pose = 'idle';
            g.rest(3);
          }
        } else await g.wait(0.5);
      }
    }

    // the parcel changes hands
    let clean = true;
    if (p.kind === 'cod') {
      this.aloud('cash');
      await g.wait(1.4);
      const given = Math.ceil((p.cod + 1) / 50_000) * 50_000;
      const c = changeOptions(given - p.cod);
      clean = await pickOne(g, t('c.cod.title'), t('c.cod.text', som(p.cod), som(given)), c.opts, c.right);
      if (!clean) { g.reliability(-1); toast(t('c.cod.wrong'), 'bad', 2800); } else sfx.coin();
    } else if (p.kind === 'code') {
      this.aloud('code', '', 1900);
      await g.wait(2);
      this.say(t('c.npc.code', p.code.split('').join(' ')));
      await g.wait(2.3);
      const c = codeOptions(p.code);
      clean = await pickOne(g, t('c.code.title'), t('c.code.text'), c.opts, c.right);
      if (!clean) toast(t('c.code.wrong'), 'info', 2600);
    }
    g.foot.pose('give');
    if (npc) { npc.empty = true; npc.pose = 'give'; }
    await g.wait(0.8);
    g.foot.carry(false);
    g.foot.pose('idle');
    if (npc) npc.pose = 'carry';
    await g.wait(0.5);

    const q = await timing(g, t('c.photo.title'), t('c.photo.hint'), t('c.photo.btn'), 'photo');
    if (q < 0.3) toast(t('c.photo.blur'), 'info', 2600);

    // a happy customer sometimes says thank you with money, or with tea
    let tip = 0;
    if (p.mood !== 'rude' && q >= 0.3 && Math.random() < (greeted ? 0.6 : 0.2) + (late ? -0.2 : 0.1)) tip = round500(randInt(PAY.tip[0], PAY.tip[1]));
    this.finishParcel(j, p, 'ok', greeted, late, tip);
    if (p.mood === 'nice' && greeted && Math.random() < 0.4) {
      this.aloud('tea');
      const r = await g.choose(p.name, t('c.tea.text'), [
        { label: t('c.tea.yes'), cls: 'btn btn-go' },
        { label: t('c.tea.no'), cls: 'btn' },
      ]);
      if (r === 0) { g.rest(14); g.addTime(6); g.kind(); toast(t('c.tea.done'), 'good'); }
    } else if (greeted) this.aloud('thanks');
  }

  private finishParcel(j: Job, p: Parcel, state: 'ok' | 'depo', greeted: boolean, late: boolean, tip = 0): void {
    const g = this.g;
    const s = save().courier;
    p.state = state;
    let amount = p.pay;
    if (s.sticker) amount = Math.round(amount * (1 + PAY.stickerBonus));
    g.pay(amount, 'jobs');
    if (tip > 0) window.setTimeout(() => { g.pay(tip, 'tips', true); sfx.coin(); toast(t('c.tip', som(tip)), 'money'); }, 900);
    g.st.delivered += p.n;
    s.delivered += p.n;
    if (s.sticker) s.life.sticker += p.n;
    if (!late) g.st.onTime += p.n;
    g.reliability(late ? RELIABILITY.late : RELIABILITY.onTime);
    g.prog.bump('delivered', p.n);
    if (!late) g.prog.bump('onTime', p.n);
    j.greeted = j.greeted || greeted;
    this.afterStop(j, true);
  }

  /** The one he is talking to at a door, or who is about to open it, and which way that one looks. */
  get guest(): { x: number; z: number; h: number } | null {
    const p = this.npc;
    if (!this.flow || !p || this.g.mode !== 'foot') return null;
    this.host.x = this.npcPos.x; this.host.z = this.npcPos.z; this.host.h = p.group.rotation.y;
    return this.host;
  }
  private host = { x: 0, z: 0, h: 0 };

  /** Whoever waits for the parcel, for a courier who does not care for the last few metres. */
  catcher(): { x: number; z: number } | null {
    if (this.job?.phase !== 'walkDrop' || !this.door || this.tossed) return null;
    return this.npc?.group.visible ? this.npcPos : this.door;
  }

  /** It has arrived by air. */
  flown(): void {
    const g = this.g, npc = this.npc;
    this.tossed = true;
    sfx.door();
    if (npc) npc.group.visible = true;
    if (Math.random() < 0.6) {
      if (npc) npc.pose = 'cheer';
      this.say(t('c.fr.air1'));
      g.pay(5_000, 'tips', true);
      window.setTimeout(() => { sfx.coin(); toast(t('c.tip', som(5_000)), 'money'); }, 700);
    } else {
      if (npc) npc.pose = 'angry';
      this.say(t('c.fr.air2'), 'b-angry');
      g.reliability(-2);
    }
    g.hud.setHint(t('c.fr.airSign'));
  }

  private afterStop(j: Job, leaveNpc: boolean): void {
    const g = this.g;
    this.tossed = false;
    this.clearDoor();
    if (!leaveNpc) this.removeNpc();
    j.phase = 'walkBack';
    g.hud.setHint(t('c.hint.back'));
    persist();
  }

  /** The player sat back in the car: what is next? */
  onEnterCar(): void {
    const j = this.job;
    this.g.hud.setHint(null);
    if (!j) return;
    if (j.phase === 'carry') { j.phase = 'toDrop'; this.removeNpc(); this.sync(); return; }
    if (j.phase === 'walkPickup' || j.phase === 'walkDrop') {
      // came back without finishing: the stop is still there
      j.phase = j.phase === 'walkPickup' ? 'toPickup' : 'toDrop';
      this.tossed = false;
      this.clearDoor();
      this.removeNpc();
      this.g.foot.carry(false);
      this.sync();
      return;
    }
    if (j.phase !== 'walkBack') return;
    this.removeNpc();
    j.idx++;
    if (j.idx < j.offer.parcels.length) { j.phase = 'toDrop'; this.sync(); return; }
    this.endJob(true);
  }

  /** What was in the car is in good hands: a colleague takes the rest round. Returns what that is worth. */
  rescue(): number {
    const g = this.g, j = this.job, s = save().courier, had = !!j && j.phase !== 'toPickup' && j.phase !== 'walkPickup';
    const left = had ? j!.offer.parcels.filter((p) => p.state === 'todo') : [], n = left.reduce((a, p) => a + p.n, 0), sum = round500(left.reduce((a, p) => a + p.pay, 0) * PAY.rescued);
    for (const p of left) p.state = 'depo';
    if (n) { g.pay(sum, 'jobs', true); g.st.delivered += n; s.delivered += n; g.prog.bump('delivered', n); }
    this.flow = false;
    this.endJob(false);
    return sum;
  }
  /** Work again, and quickly: everybody is waiting. */
  soon(): void { this.nextT = Math.min(this.nextT, 6); }

  private endJob(done: boolean): void {
    const g = this.g;
    const j = this.job;
    this.job = null;
    this.tossed = false;
    this.clearDoor();
    this.removeNpc();
    g.foot.carry(false);
    g.brawl.unbox();
    this.nextT = 3 + Math.random() * 3;
    if (j && done) {
      const ok = j.offer.parcels.filter((p) => p.state === 'ok' || p.state === 'depo').length;
      if (j.offer.type === 'route') {
        if (g.time <= j.deadline && ok === j.offer.parcels.length) {
          const bonus = round500(j.offer.price * PAY.routeOnTimeBonus);
          g.pay(bonus, 'jobs', true);
          sfx.fanfare();
          toast(t('c.job.routeBonus', som(bonus)), 'money', 4200);
        } else toast(t('c.job.routeDone', ok, j.offer.parcels.length), 'good', 3600);
      } else if (ok) sfx.fanfare();
      const c = save().courier;
      if (!c.tutorialDone) { c.tutorialDone = true; this.tut = 9; }
      persist();
    }
    this.sync();
  }

  // ---- every frame, and what the buttons offer ---------------------------------------------------

  update(dt: number): void {
    const g = this.g;
    if (this.npc) animatePerson(this.npc, dt, 0);
    if (g.mode !== 'drive' && g.mode !== 'foot') return;
    // the green light shows the way to the door, not two people talking
    if (this.door) this.doorRing.visible = this.doorBeam.visible = !this.guest;
    if (this.doorRing.visible) { const k = 0.9 + Math.sin(g.time * 5) * 0.1; this.doorRing.scale.set(k, 1, k); }

    // a detour is over once the car stands there
    if (this.detour && g.mode === 'drive' && g.car.kmh < 2 && Math.hypot(g.car.x - this.detour.x, g.car.z - this.detour.z) < this.detour.r) this.setDetour(null);

    // far from the car with the parcel in his arms: he means to go there on foot
    if (g.mode === 'foot' && this.job?.phase === 'carry' && !this.flow && Math.hypot(g.foot.x - g.car.x, g.foot.z - g.car.z) > 24) { this.job.phase = 'toDrop'; this.removeNpc(); this.sync(); toast(t('c.hint.walkTo'), 'info', 3000); }

    const o = this.offer;
    if (o && this.card) {
      o.t -= dt;
      const total = o.type === 'route' ? 30 : 20;
      if (this.barEl) this.barEl.style.width = Math.max(0, (o.t / total) * 100) + '%';
      if (o.type === 'express' && !o.locked) {
        o.stepT -= dt;
        if (o.stepT <= 0 && o.step < PAY.expressSteps) {
          o.stepT = PAY.expressStepSec;
          if (Math.random() < PAY.expressTakenChance[o.step]) { this.lost(); return; }
          o.step++;
          const many = o.parcels[0].n, up = round500(randInt(PAY.expressStep[0], PAY.expressStep[1])) * many;
          o.price += up;
          o.parcels[0].pay = o.price;
          if (this.eachEl) this.eachEl.textContent = t('c.offer.sum', many, num(Math.round(o.price / many)));
          if (this.priceEl) this.priceEl.textContent = som(o.price);
          if (this.upEl) { this.upEl.textContent = t('c.offer.up', num(up)); this.upEl.classList.remove('pop'); void this.upEl.offsetWidth; this.upEl.classList.add('pop'); }
          sfx.raise();
        }
      }
      if (o.t <= 0) { if (o.type === 'express' && !o.locked) this.lost(); else this.decline(); }
    } else if (!this.job && !g.services.busy() && !this.rest && !g.street.busy && !g.calls.on && g.mode === 'drive') {
      this.nextT -= dt;
      if (this.nextT <= 0) {
        const first = !save().courier.tutorialDone;
        // the day's route is offered once, early; otherwise express work keeps coming
        const wantRoute = !this.routeDone && !first && g.clock < SHIFT.startMin + 200 && Math.random() < 0.45;
        const made = wantRoute ? this.makeRoute() : this.makeExpress();
        if (made) { if (first) made.locked = false; this.ring(made); if (this.tut === 0) this.tut = 1; } else this.nextT = 3;
      }
    }

    // first shift: one line of help at a time
    if (!save().courier.tutorialDone && g.mode === 'drive') {
      this.moved += Math.abs(g.car.v) * dt;
      const j = this.job;
      const hint = this.tut === 0 ? (this.moved < 12 ? t(hasKeys() ? 'c.tut.keys' : 'c.tut.drive') : t('c.tut.wait'))
        : this.tut === 1 ? t('c.tut.accept')
          : j && (j.phase === 'toPickup' || j.phase === 'toDrop') ? (g.atTarget() ? t('c.tut.park') : t('c.tut.follow')) : null;
      if (!g.services.busy()) g.hud.setHint(hint);
    }
  }

  private lost(): void {
    sfx.lost();
    toast(t('c.offer.lost'), 'info', 2600);
    this.closeCard();
    this.nextT = 6 + Math.random() * 5;
  }

  actions(out: Action[]): void {
    const g = this.g;
    const j = this.job;
    if (!j || this.flow) return;
    const on = j.phase === 'toPickup' || j.phase === 'toDrop';
    if (g.mode === 'drive' && !this.detour && on && g.atTarget()) {
      out.push({ id: 'park' + j.phase + j.idx, label: t(j.phase === 'toPickup' && j.offer.type === 'route' ? 'c.act.load' : 'c.act.parked'), run: () => void this.parked() });
    } else if (g.mode === 'foot' && this.door && Math.hypot(g.foot.x - this.door.x, g.foot.z - this.door.z) < 2.3) {
      // with empty hands there is nothing to hand over
      if (j.phase === 'walkDrop' && !g.foot.loaded && !this.tossed) return;
      out.push({ id: 'door' + j.phase, label: t(j.phase === 'walkPickup' ? 'c.act.take' : j.offer.parcels[j.idx]?.depo ? 'c.act.handDepo' : 'c.act.knock'), run: () => void this.atDoor() });
    } else if (g.mode === 'foot' && on && !this.detour) {
      // who likes to run may do the whole way on foot
      const tg = g.target, c = g.car, own = Math.hypot(g.foot.x - c.x, g.foot.z - c.z) < c.spec.len / 2 + 1.6;
      if (j.phase === 'toDrop' && !g.foot.loaded) { if (own && !g.brawl.lost) out.push({ id: 'takeout', label: t('c.act.takeOut'), run: () => { sfx.door(); g.foot.carry(true); g.hud.setHint(t('c.hint.walkTo')); } }); }
      else if (tg && !(j.phase === 'toPickup' && j.offer.type === 'route') && Math.hypot(g.foot.x - tg.x, g.foot.z - tg.z) < tg.r + 6) out.push({ id: 'here' + j.phase + j.idx, label: t('c.act.here'), run: () => void this.parked() });
    }
  }

  busy(): boolean {
    return this.flow;
  }
  /** On the way to a door with a parcel. */
  inHand(): boolean {
    const p = this.job?.phase;
    return p === 'carry' || p === 'toDrop' || p === 'walkDrop';
  }

  /** Time left on the job, for the turn prompt. */
  timeLeft(): string {
    const j = this.job;
    if (!j) return '';
    const left = j.deadline - this.g.time;
    return left < 0 ? t('c.job.late') : mmss(left);
  }

  /** Time that was not the courier's own does not count against the delivery. */
  give(sec: number): void { if (this.job) this.job.deadline += sec; }
  /** On the way with parcels, or at least to them. */
  get working(): boolean { return !!this.job; }

  onCrash(impact: number): void {
    const j = this.job;
    if (j && impact > 9 && (j.phase === 'toDrop')) { this.g.reliability(-2); toast(t('c.job.shaken'), 'bad', 3000); }
  }

  onShiftStart(): void {
    this.job = null;
    this.detour = null;
    this.routeDone = false;
    this.listed = [];
    this.nextT = save().courier.tutorialDone ? 5 : 9;
    this.tut = save().courier.tutorialDone ? 9 : 0;
    this.moved = 0;
    this.flow = false;
    this.clearDoor();
    this.removeNpc();
    this.closeCard();
  }

  onShiftEnd(): void {
    if (this.job?.phase === 'walkBack' && this.job.idx >= this.job.offer.parcels.length - 1) this.endJob(true);
    this.closeCard();
    this.phoneClose?.();
    this.clearDoor();
    this.removeNpc();
    this.job = null;
    this.detour = null;
    this.flow = false;
    this.g.hud.setHint(null);
  }

  // ---- the phone ---------------------------------------------------------------------------------

  openPhone(tab?: 'offers' | 'job' | 'money' | 'places'): void {
    const g = this.g;
    if (g.blocking || (g.mode !== 'drive' && g.mode !== 'foot')) return;
    sfx.tap();
    let cur = tab ?? (this.job ? 'job' : 'offers');
    const body = h('div', { class: 'ph-body' });
    const tabs = h('div', { class: 'ph-tabs' });
    const names: [typeof cur, string][] = [['offers', t('c.ph.offers')], ['job', t('c.ph.job')], ['money', t('c.ph.money')], ['places', t('c.ph.places')]];
    const draw = () => {
      clear(tabs);
      for (const [id, label] of names) tabs.appendChild(btn(label, () => { cur = id; sfx.tap(); draw(); }, 'ph-tab' + (cur === id ? ' on' : '')));
      clear(body);
      if (cur === 'offers') this.tabOffers(body);
      else if (cur === 'job') this.tabJob(body, () => s.close());
      else if (cur === 'money') this.tabMoney(body);
      else this.tabPlaces(body, () => s.close());
    };
    const s = g.modal([h('div', { class: 'ph-head' }, h('b', null, 'Fargo'), h('span', null, t('c.ph.app')), h('span', { class: 'grow' }), h('span', { class: 'ph-rel' }, t('c.ph.rel', Math.round(save().courier.reliability)))), tabs, body],
      { cls: 'phone', dismissable: true, title: clock(g.clock), onClose: () => { this.phoneClose = null; } });
    this.phoneClose = () => s.close();
    draw();
  }

  private tabOffers(body: HTMLElement): void {
    const g = this.g;
    if (save().courier.reliability < RELIABILITY.threshold) body.appendChild(h('p', { class: 'ph-warn' }, t('c.ph.lowRel')));
    if (this.job) { body.appendChild(h('p', { class: 'ph-empty' }, t('c.ph.busy'))); return; }
    if (!this.listed.length) {
      if (!this.routeDone) { const r = this.makeRoute(); if (r) this.listed.push(r); }
      for (let i = 0; i < 2; i++) { const e = this.makeExpress(); if (e) this.listed.push(e); }
    }
    for (const o of this.listed) {
      const p0 = o.parcels[0];
      const toName = o.type === 'route' ? t('c.offer.stops', o.parcels.length) + ' · ' + g.city.districtAt(p0.to!.front.cx, p0.to!.front.cz) : p0.depo ? tr(p0.depo.name) : g.city.address(p0.to!);
      const b = btn(t('c.offer.accept'), () => this.accept(o), 'btn btn-go');
      if (o.locked) b.disabled = true;
      body.appendChild(h('div', { class: 'ph-offer' },
        h('div', { class: 'offer-head' }, h('span', { class: 'chip ' + (o.type === 'route' ? 'chip-blue' : 'chip-go') }, t(o.type === 'route' ? 'c.offer.route' : 'c.offer.express')), h('span', { class: 'chip' }, t('c.offer.size', o.size)), h('span', { class: 'chip' }, t('c.car.parcels', o.parcels.reduce((a, p) => a + p.n, 0))), h('span', { class: 'grow' }), h('b', null, som(o.price))),
        h('div', { class: 'offer-way' }, h('i', { class: 'dot a' }), h('span', null, tr(o.from.name)), h('i', { class: 'dot b' }), h('span', null, toName)),
        h('div', { class: 'row-between' }, h('small', { class: 'muted' }, o.locked ? t('c.offer.locked', o.size) : km(o.km * 1000) + ' · ' + t('c.offer.till', mmss(o.allow))), b)));
    }
    body.appendChild(h('p', { class: 'ph-foot' }, t('c.ph.how')));
  }

  private tabJob(body: HTMLElement, close: () => void): void {
    const g = this.g;
    const j = this.job;
    if (!j) { body.appendChild(h('p', { class: 'ph-empty' }, t('c.ph.noJob'))); return; }
    const o = j.offer;
    body.appendChild(h('div', { class: 'ph-jobhead' }, h('span', { class: 'chip ' + (o.type === 'route' ? 'chip-blue' : 'chip-go') }, t(o.type === 'route' ? 'c.offer.route' : 'c.offer.express')), h('b', null, som(o.price)), h('span', { class: 'grow' }), h('span', { class: g.time > j.deadline ? 'late' : '' }, g.time > j.deadline ? t('c.job.late') : t('c.job.left', mmss(j.deadline - g.time)))));
    const list = h('ol', { class: 'ph-stops' });
    list.appendChild(h('li', { class: j.phase === 'toPickup' || j.phase === 'walkPickup' ? 'now' : 'done' }, h('b', null, tr(o.from.name)), h('small', null, t(o.type === 'route' ? 'c.ph.load' : 'c.ph.pick'))));
    o.parcels.forEach((p, i) => {
      const now = i === j.idx && j.phase !== 'toPickup' && j.phase !== 'walkPickup' && j.phase !== 'carry';
      list.appendChild(h('li', { class: p.state !== 'todo' ? (p.state === 'failed' ? 'fail' : 'done') : now ? 'now' : '' },
        h('b', null, p.depo ? tr(p.depo.name) : g.city.address(p.to!)),
        h('small', null, p.name + ' · ' + t('c.car.parcels', p.n) + ' · ' + t(p.kind === 'cod' ? 'c.stop.cod' : p.kind === 'code' ? 'c.stop.code' : 'c.stop.plain'))));
    });
    body.appendChild(list);
    body.appendChild(btn(t('c.ph.release'), async () => {
      close();
      const r = await g.choose(t('c.ph.release'), t('c.ph.releaseText'), [{ label: t('c.leave.stay'), cls: 'btn btn-primary' }, { label: t('c.ph.release'), cls: 'btn btn-danger' }]);
      if (r === 1) this.release();
    }, 'btn btn-ghost btn-block'));
  }

  private tabMoney(body: HTMLElement): void {
    const g = this.g;
    const s = g.st;
    const c = save().courier;
    const row = (label: string, v: number, sign = 1) => h('div', { class: 'ph-row' + (sign < 0 && v > 0 ? ' neg' : '') }, h('span', null, label), h('b', null, (sign < 0 && v > 0 ? '−' : '') + som(v)));
    body.append(
      h('div', { class: 'ph-big' }, h('small', null, t('c.ph.today')), h('b', null, som(g.net()))),
      row(t('c.m.jobs'), s.jobs), row(t('c.m.tips'), s.tips), s.bonus > 0 ? row(t('c.m.bonus'), s.bonus) : '', row(t('c.m.fuel'), s.fuel, -1), row(t('c.m.food'), s.food, -1), row(t('c.m.repair'), s.repair, -1), row(t('c.m.fines'), s.fines, -1),
      h('div', { class: 'ph-row' }, h('span', null, t('c.m.delivered')), h('b', null, String(s.delivered))),
      h('div', { class: 'ph-row' }, h('span', null, t('c.m.family')), h('b', null, som(s.family))),
      h('div', { class: 'ph-row' }, h('span', null, t('c.m.rank')), h('b', null, tr(RANKS[rankFor(c.delivered)].name))),
      h('div', { class: 'ph-goals' }, h('b', null, t('c.goal.title')), ...g.prog.goals().map(goalRow)),
      btn(t('c.cta.courier'), () => openLink(links.courier()), 'btn btn-primary btn-block'),
    );
  }

  private tabPlaces(body: HTMLElement, close: () => void): void {
    const g = this.g;
    const px = g.foot.active ? g.foot.x : g.car.x;
    const pz = g.foot.active ? g.foot.z : g.car.z;
    const fuelType = g.spec.fuel === 'methane' ? 'methane' : g.spec.fuel === 'petrol' ? 'petrol' : 'charger';
    const items: [Poi | null, string][] = [
      [g.city.nearestPoi(fuelType, px, pz), t('c.pl.fuel')],
      [g.city.nearestPoi('choyxona', px, pz), t('c.pl.food')],
      [g.city.nearestPoi('usta', px, pz), t('c.pl.usta')],
      [g.city.nearestPoi('wash', px, pz), t('c.pl.wash')],
      [g.city.nearestPoi('wc', px, pz), t('c.pl.wc')],
      [g.city.home, t('c.pl.home')],
      [g.city.hub, t('c.pl.hub')],
      [g.city.nearestPoi('depo', px, pz), t('c.pl.depo')],
    ];
    if (this.detour) body.appendChild(btn(t('c.pl.cancel'), () => { this.setDetour(null); close(); }, 'btn btn-block'));
    for (const [p, why] of items) {
      if (!p) continue;
      const d = driveDistance(g.city, px, pz, { x: p.x, z: p.z, front: p.front });
      body.appendChild(h('button', { type: 'button', class: 'ph-place', onclick: () => { sfx.ok(); this.setDetour({ x: p.x, z: p.z, front: p.front, label: tr(p.name), r: p.r + 2, aside: ['choyxona', 'usta', 'wash', 'wc'].includes(p.type) }); close(); } },
        h('div', null, h('b', null, tr(p.name)), h('small', null, why)), h('span', null, km(d))));
    }
  }

  dispose(): void {
    this.onShiftEnd();
    const sc = this.g.world.scene;
    sc.remove(this.doorRing, this.doorBeam);
    this.doorRing.geometry.dispose();
    (this.doorRing.material as THREE.Material).dispose();
    this.doorBeam.geometry.dispose();
    (this.doorBeam.material as THREE.Material).dispose();
  }
}
