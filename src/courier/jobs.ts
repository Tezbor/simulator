// The work itself, the way the Fargo driver app does it: offers with a price, first to accept
// gets the job; express parcels shop → door, and a same-day route loaded at the sorting centre.
import * as THREE from 'three';
import { btn, clear, h, pick, randInt, svg } from '../shared/dom';
import { reached } from '../shared/count';
import { clock, dec, km, num, som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { ICON, toast } from '../shared/ui';
import { links, openLink } from '../shared/links';
import { whoOf } from '../talk/talk';
import { CAR_LADDER, carPlus } from '../life/data';
import { buildPerson, animatePerson, randomLook, type Person, type PersonLook } from '../engine/people';
import type { Address, Poi } from './city';
import { hasKeys } from '../engine/input';
import { parcelBox } from '../engine/box';
import { CURB_H } from './citymesh';
import { PAY, RELIABILITY, RULES, SHIFT, SIZE_RANK, runShare, type SizeClass } from './config';
import { badge, levelName, levelOf } from './levels';
import { goalRow, mileRow } from './garage';
import type { Game, Target } from './game';
import type { Action } from './hud';
import { driveDistance, planRoute } from './nav';
import { chapterOf } from './tales';
import { Doorstep, deal, lookOf, type Kind, type Role, type Tale } from './doorstep';
import { flatIn, Flats, flatText, type Flat } from './flats';
import { loading, timing } from './minigames';

export interface Parcel {
  to: Address | null;
  depo: Poi | null;
  name: string;
  female: boolean;
  /** who opens the door, and what comes of it (doorstep.ts) */
  role: Role;
  tale: Tale | null;
  /** it has been dropped, or thrown about */
  hurt: boolean;
  /** he has been here already and was asked to come later */
  again: boolean;
  note: number;
  kind: Kind;
  cod: number;
  code: string;
  home: boolean;
  /** where in a block of flats, when he is brought it upstairs (flats.ts) */
  flat: Flat | null;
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

export interface Job {
  offer: Offer;
  phase: 'toPickup' | 'walkPickup' | 'carry' | 'toDrop' | 'walkDrop' | 'walkBack';
  idx: number;
  deadline: number;
  greeted: boolean;
}

const NOTES = 6;
/** those that make sense on the fourth floor */
const FLAT_NOTES = [1, 5, 6, 7, 8];
const round500 = (n: number) => Math.round(n / 500) * 500;
/** seconds until the next order rings after one, two, three … he did not want */
const OFFER_GAP = [6, 12, 25, 45, 70];
/** hours the bell can be switched off for; 0: until he wants it again */
const CALM = [1, 2, 0];
const FOREVER = 9e15;
const delay = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
export const mmss = (sec: number) => { const s = Math.max(0, Math.round(sec)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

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
  /** how many in a row he did not want: after each it stays quiet for longer */
  private no = 0;
  /** he asked for one himself, though the bell is off */
  private wanted = false;
  /** The player has switched the bell off: no orders ring and nobody at Fargo phones. The first shift is there to learn it. */
  get calm(): boolean { return save().settings.calm > Date.now() && save().courier.tutorialDone; }
  private routeDone = false;
  private listed: Offer[] = [];
  private door: { x: number; z: number } | null = null;
  private doorRing: THREE.Mesh;
  private doorBeam: THREE.Mesh;
  npc: Person | null = null;
  /** somebody else who stands at the door */
  private more: Person | null = null;

  flow = false;
  private step: Doorstep;
  private flats: Flats;
  /** what comes of it later: he pays after all, or somebody took it from the doorstep */
  private after: { t: number; f: () => void }[] = [];
  private tut = 0;
  private moved = 0;
  private phoneClose: (() => void) | null = null;

  constructor(private g: Game) {
    this.step = new Doorstep(g, this);
    this.flats = new Flats(g, this, this.step);
    const m = new THREE.MeshBasicMaterial({ color: 0x1fae4b, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
    this.doorRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 24).rotateX(-Math.PI / 2), m);
    this.doorBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 16, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x1fae4b, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.doorRing.visible = this.doorBeam.visible = false;
    this.doorRing.renderOrder = this.doorBeam.renderOrder = 4;
    g.world.scene.add(this.doorRing, this.doorBeam);
  }

  // ---- offers ----------------------------------------------------------------------------------

  /** chapters given to a parcel of the round that is being put together */
  private dealt = new Set<string>();
  private parcel(to: Address | null, depo: Poi | null, payEach: number, n: number): Parcel {
    const first = !save().courier.tutorialDone, high = to && !depo && !first ? flatIn(to) : null, who = deal(!!depo || first, !!high, (id) => !!this.job?.offer.parcels.some((q) => q.tale === id) || !!this.offer?.parcels.some((q) => q.tale === id) || this.listed.some((x) => x.parcels.some((q) => q.tale === id)) || this.dealt.has(id)), home = !!depo || !!who.tale || Math.random() < 0.88;
    if (chapterOf(who.tale)) this.dealt.add(who.tale!);
    return {
      flat: who.tale || !home ? null : high,
      to, depo, name: who.name, female: who.female, role: who.role, tale: who.tale, hurt: false, again: false, note: high ? pick(FLAT_NOTES) : randInt(0, NOTES - 1), kind: depo ? 'plain' : who.kind, cod: randInt(4, 38) * 5_000 + pick([0, 1_000, 2_000, 3_000]),
      code: String(randInt(1000, 9999)), home, n, pay: payEach * n, state: 'todo',
    };
  }

  /** A few of many, by chance. */
  private some<T>(list: T[], n: number): T[] {
    const a = list.slice();
    for (let i = 0; i < Math.min(n, a.length); i++) { const k = randInt(i, a.length - 1); [a[i], a[k]] = [a[k], a[i]]; }
    return a.slice(0, n);
  }

  private fits = false;

  /** The stars of the customers, on average; five while nobody has given any. */
  get rating(): number { const c = save().courier; return c.rated ? c.stars / c.rated : 5; }

  /** What the orders pay besides the tariff: less for whom nobody trusts, more for whoever comes in a better car or is liked at the doors. */
  private relK(): number {
    const s = save().courier, q = this.rating;
    return (s.reliability < RELIABILITY.threshold ? 0.85 : 1) * (1 + carPlus(s.car)) * (s.rated < 5 ? 1 : q >= 4.8 ? 1.1 : q >= 4.5 ? 1.05 : q < 3.5 ? 0.95 : 1);
  }

  private makeExpress(): Offer | null {
    this.dealt.clear();
    const g = this.g;
    const px = g.car.x, pz = g.car.z;
    // near by the streets, not by the ruler: one-way streets make long ways round
    const shops = g.city.poisOf('shop').map((p) => ({ p, d: Math.hypot(p.x - px, p.z - pz) })).filter((s) => s.d > 60).sort((a, b) => a.d - b.d).slice(0, 6)
      .map((s) => ({ p: s.p, d: planRoute(g.city, px, pz, g.car.heading, { x: s.p.x, z: s.p.z, front: s.p.front }).total })).sort((a, b) => a.d - b.d);
    if (!shops.length) return null;
    // the nearest, or the one after it if that is hardly farther
    const from = shops[shops[1] && shops[1].d < shops[0].d * 1.3 + 60 && Math.random() < 0.5 ? 1 : 0].p;
    if (!save().courier.tutorialDone) { const f = this.makeFirst(shops[0].p); if (f) return f; }
    const homes = this.some(g.city.addressable().filter((b) => { const d = Math.hypot(b.front.cx - from.x, b.front.cz - from.z); return d > PAY.expressNear[0] && d < PAY.expressNear[1]; }), 12)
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
    if (SIZE_RANK[size] > SIZE_RANK[g.spec.size] && (!this.fits || Math.random() < 0.85)) size = g.spec.size;
    this.fits = SIZE_RANK[size] <= SIZE_RANK[g.spec.size];
    const n = Math.round(randInt(...PAY.bundle[size]) * g.load), each = round500((PAY.expressBase + (PAY.expressPerKm * metres) / 1000) * this.relK());
    const toPickup = driveDistance(g.city, px, pz, { x: from.x, z: from.z, front: from.front });
    // driving at city speed plus the two stops, with some slack
    const allow = Math.round((((metres + toPickup) / 7 + 90) * 1.6) / 10) * 10;
    return {
      type: 'express', from, parcels: [this.parcel(depo ? null : to, depo, each, n)], price: each * n, km: metres / 1000, size,
      locked: SIZE_RANK[size] > SIZE_RANK[g.spec.size], allow, step: 0, t: 20, stepT: PAY.expressStepSec, code: '',
    };
  }

  /** The first order of his life: a house round the corner. */
  private makeFirst(from: Poi): Offer | null {
    const g = this.g, x = g.car.x, z = g.car.z;
    const to = g.city.addressable().map((b) => ({ b, r: Math.hypot(b.front.cx - x, b.front.cz - z) })).filter((q) => q.r > 70 && q.r < 260).sort((a, b) => a.r - b.r).slice(0, 14)
      .map((q) => ({ b: q.b, d: planRoute(g.city, x, z, g.car.heading, { x: q.b.front.cx, z: q.b.front.cz, front: q.b.front }).total })).filter((q) => q.d > 110).sort((a, b) => a.d - b.d)[0];
    if (!to) return null;
    const n = 5, each = round500(PAY.expressBase * 1.5);
    return { type: 'express', from, parcels: [{ ...this.parcel(to.b, null, each, n), home: true }], price: each * n, km: to.d / 1000, size: 'S', locked: false, allow: 420, step: 99, t: 90, stepT: 1e9, code: '' };
  }

  private makeRoute(): Offer | null {
    this.dealt.clear();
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
      locked: false, allow: Math.round(((metres + toHub) / 5.5 + n * 60 + 90) / 10) * 10, step: 0, t: 30, stepT: 99, code,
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
      g.works.side ? h('p', { class: 'offer-flex' }, t('wk.flex', som(o.price))) : null,
      h('div', { class: 'offer-way' }, h('i', { class: 'dot a' }), h('span', null, tr(o.from.name)), h('i', { class: 'dot b' }), h('span', null, toName)),
      h('div', { class: 'offer-meta' }, t('c.offer.meta', km(away), km(o.km * 1000))),
      h('div', { class: 'offer-money' }, this.priceEl, this.eachEl, this.upEl),
      o.locked ? h('p', { class: 'offer-locked' }, t('c.offer.locked', o.size)) : null,
      h('div', { class: 'offer-actions' }, save().courier.tutorialDone ? btn(svg(ICON.calm), () => void this.askCalm(), 'btn offer-calm', { 'aria-label': t('c.calm.title') }) : null, btn(t(o.locked ? 'ui.close' : 'c.offer.decline'), () => this.decline(), 'btn'), accept),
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
    this.unwanted();
  }
  /** Not this one: the next takes longer to ring, and longer still after that. */
  private unwanted(): void {
    this.nextT = OFFER_GAP[Math.min(this.no++, OFFER_GAP.length - 1)] * (this.g.works.side ? 2.5 : 1) * (0.9 + Math.random() * 0.2);
    if (this.no === 2 && !this.calm && this.g.cool('bell', 600)) toast(t('c.calm.tip'), 'info', 5200);
  }

  // ---- peace and quiet -----------------------------------------------------------------------------

  /** For how long the bell stays off. */
  private async askCalm(): Promise<void> {
    sfx.tap();
    const n = await this.g.choose(t('c.calm.title'), t('c.calm.text'), [...CALM.map((h) => ({ label: h ? t('c.calm.h', h) : t('c.calm.off'), cls: 'btn' })), { label: t('ui.cancel'), cls: 'btn btn-ghost' }]);
    if (n < CALM.length) this.setCalm(CALM[n]);
  }
  /** So many hours of the player's own day, 0: until he wants them again. `null`: the bell is on. */
  private setCalm(hours: number | null): void {
    save().settings.calm = hours === null ? 0 : hours ? Date.now() + hours * 3_600_000 : FOREVER;
    persist();
    if (hours === null) { sfx.ok(); this.no = 0; this.nextT = 3; toast(t('c.calm.on'), 'good', 2800); } else { sfx.whoosh(); if (this.offer) this.closeCard(); toast(t('c.calm.done'), 'good', 5200); }
    this.g.hud.setCalm(this.calm);
  }
  /** "58 minutes", or that it stays so. */
  private calmLeft(): string { const m = Math.ceil((save().settings.calm - Date.now()) / 60_000); return m > 1440 ? t('c.calm.ever') : t('c.calm.left', m > 60 ? t('c.calm.hm', Math.floor(m / 60), m % 60) : t('c.calm.m', m)); }
  /** One order, please. Below everything else there is to do. */
  asks(out: Action[]): void {
    const g = this.g;
    if (!this.calm || this.job || this.offer || this.wanted || this.flow || this.rest || g.works.on || g.mode !== 'drive' || g.services.busy() || g.street.busy) return;
    out.push({ id: 'find', label: t('c.calm.find'), cls: 'btn-dark', run: () => { sfx.nav(); this.wanted = true; this.nextT = 0.8; } });
  }

  accept(o: Offer): void {
    const g = this.g;
    if (this.job || o.locked) return;
    reached('courier', 3);
    sfx.ok();
    this.no = 0;
    this.closeCard();
    this.phoneClose?.();
    this.listed = this.listed.filter((x) => x !== o);
    if (o.type === 'route') this.routeDone = true;
    // the very first parcel is in the car already: nothing but a short way to somebody who is glad to get it
    const ready = !save().courier.tutorialDone && o.type === 'express';
    this.job = { offer: o, phase: ready ? 'toDrop' : 'toPickup', idx: 0, deadline: g.time + o.allow, greeted: false };
    if (ready) reached('courier', 4);
    this.detour = null;
    this.sync();
    toast(t(o.type === 'route' ? 'c.job.goHub' : ready ? 'c.job.inCar' : 'c.job.goShop'), 'good', ready ? 5200 : 3200);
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

  private reached(tg: Target): void {
    this.setDetour(null);
    if (tg.pin) { sfx.ok(); toast(t('c.map.there', tg.label), 'good', 3200); }
  }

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

  /** Somebody stands there. */
  stand(look: PersonLook, x: number, z: number, heading: number): Person {
    const p = buildPerson(look);
    p.group.position.set(x, this.g.city.heightAt(x, z, CURB_H), z);
    p.group.rotation.y = heading;
    this.g.world.scene.add(p.group);
    return (this.more = p);
  }

  /** That one has gone in again. */
  unstand(): void { if (this.more) this.g.world.scene.remove(this.more.group); this.more = null; }

  /** Left lying in front of the door, for a while. */
  leaveBox(): void {
    const g = this.g, m = parcelBox(0.4, 0.28, 0.3), a = (this.npc?.group.rotation.y ?? 0) + Math.PI / 2, x = this.home.x + Math.sin(a) * 0.62, z = this.home.z + Math.cos(a) * 0.62;
    m.position.set(x, g.city.heightAt(x, z, CURB_H) + 0.14, z); m.rotation.y = a + 0.3;
    g.world.scene.add(m);
    this.left.push(m);
  }
  private left: THREE.Mesh[] = [];

  private spawnNpc(x: number, z: number, look: PersonLook, faceX: number, faceZ: number): void {
    this.removeNpc();
    this.npc = this.stand(look, x, z, Math.atan2(faceX - x, faceZ - z));
    this.more = null;
    this.home = { x, z };
  }
  /** where the one who gets the parcel stands, before he runs after it */
  home = { x: 0, z: 0 };

  private removeNpc(): void {
    if (this.npc) this.g.world.scene.remove(this.npc.group);
    this.npc = null;
    this.unstand();
    for (const m of this.left.splice(0)) this.g.world.scene.remove(m);
  }

  private get npcPos(): { x: number; z: number; p: Person | null } { const q = this.npc?.group.position; return { x: q?.x ?? this.home.x, z: q?.z ?? this.home.z, p: this.npc }; }

  /** Only written, over the head of whoever stands at the door. */
  words(text: string, cls = ''): void { const at = this.npcPos; this.g.hud.bubble(at.x, 2.25, at.z, text, 3400, cls); }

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
      this.host = pick(['sh.1', 'sh.2', 'sh.3']);
      this.spawnNpc(p.doorX, p.doorZ, lookOf(whoOf(this.host) as Role), p.front.cx, p.front.cz);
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
      this.host = pick(['sh.4', 'sh.5']);
      this.spawnNpc(p.depo.doorX, p.depo.doorZ, lookOf(whoOf(this.host) as Role), p.depo.front.cx, p.depo.front.cz);
      g.foot.enter();
      g.foot.carry(true);
      g.hud.setHint(t('c.hint.door'));
      return;
    }
    const b = p.to!, old = save().courier.delivered >= 25;
    const lines = h('div', { class: 'stop-card' },
      h('div', { class: 'stop-name' }, p.name, h('span', { class: 'chip' }, t(p.kind === 'cod' ? 'c.stop.cod' : p.kind === 'code' ? 'c.stop.code' : 'c.stop.plain'))),
      h('div', { class: 'stop-addr' }, g.city.address(b), p.flat ? h('small', null, flatText(p.flat)) : null),
      p.n > 1 ? h('div', { class: 'stop-many' }, t('c.stop.many', p.n, p.name)) : null,
      h('div', { class: 'stop-note' }, h('small', null, t('c.stop.note')), h('p', null, t('c.note.' + p.note))),
      p.kind === 'cod' ? h('div', { class: 'stop-cod' }, t('c.stop.collect'), ' ', h('b', null, som(p.cod))) : null,
    );
    // whoever has done it a few times wants to get to the door, not to read
    if (old) toast((p.flat ? t('c.fl.goal', p.flat.floor, p.flat.no) + ' · ' : '') + p.name + ' · ' + (p.kind === 'cod' ? t('c.stop.collect') + ' ' + som(p.cod) : t('c.note.' + p.note)), 'info', 4200);
    else {
      const r = await g.choose(t('c.stop.title', j.idx + 1, j.offer.parcels.length), lines, [
        { label: t('c.stop.ack'), cls: 'btn btn-go' },
        { label: t('c.stop.call'), cls: 'btn' },
      ]);
      if (r === 1) await this.callRecipient(p, false);
    }
    this.flow = false;
    if (!this.job) return;
    j.phase = 'walkDrop';
    g.setTarget(null);
    this.setDoor(b.doorX - b.front.ix * 1.4, b.doorZ - b.front.iz * 1.4);
    // at home, but inside until the courier knocks
    if (p.home) { this.spawnNpc(b.doorX, b.doorZ, lookOf(p.role, chapterOf(p.tale) ? p.name : undefined), b.front.cx, b.front.cz); this.npc!.group.visible = false; }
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
    reached('courier', 4);
    j.phase = 'toDrop';
    j.idx = 0;
    this.sync();
  }

  /** To somebody who lives higher up: he is brought it, or comes down for it. */
  private async toFlat(up: boolean): Promise<void> {
    const g = this.g, j = this.job, p = j?.offer.parcels[j.idx];
    if (!j || !p?.flat || this.flow) return;
    this.flow = true;
    g.hud.setHint(null);
    sfx.tap();
    try { await g.street.sniff(); await this.flats.go(j, p, up); } finally { this.flow = false; }
  }

  private async atDoor(): Promise<void> {
    const g = this.g;
    const j = this.job;
    if (!j || this.flow) return;
    this.flow = true;
    g.hud.setHint(null);
    try {
      if (j.phase === 'walkPickup') {
        g.mouth.say(this.host, this.npcPos, '', true);
        if (this.npc) this.npc.pose = 'give';
        // the first few by hand, later the people in the shop have it ready
        if (save().courier.delivered < 12 || Math.random() < 0.2) { if ((await timing(g, t('c.scan.title'), t('c.scan.hint'), t('c.scan.btn'), 'scan')) < 0.5) toast(t('c.scan.again'), 'info'); } else { await g.wait(0.7); sfx.scan(); }
        if (this.npc) this.npc.pose = 'idle';
        g.foot.carry(true);
        reached('courier', 4);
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

  /** the line of whoever serves in a shop, at a counter, or next door */
  private host = 'sh.1';

  private async handover(j: Job, p: Parcel): Promise<void> {
    const g = this.g;
    await g.street.sniff();
    if (p.depo) {
      g.mouth.say(this.host, this.npcPos, '', true);
      await timing(g, t('c.scan.title'), t('c.depo.hint'), t('c.scan.btn'), 'scan');
      g.foot.carry(false);
      this.finishParcel(j, p, 'depo', false, g.time > j.deadline);
      return;
    }
    if (!p.home) {
      sfx.knock();
      await g.wait(0.9);
      const r = await g.choose(t('c.nohome.title'), t('c.nohome.text'), [
        { label: t('c.stop.call'), cls: 'btn btn-go' },
        { label: t('c.nohome.fail'), cls: 'btn' },
      ]);
      const out = r === 0 ? await this.callRecipient(p, true) : 'none';
      if (out === 'depo') { this.toPoint(j, p); return; }
      if (out === 'none') { this.refused(j, p); return; }
      const b = p.to!;
      this.host = pick(['sh.6', 'sh.7']);
      p.role = whoOf(this.host) as Role; p.female = p.role === 'dx'; p.tale = null; p.kind = 'plain'; p.home = true;
      this.spawnNpc(b.doorX + b.front.dx * 2.2, b.doorZ + b.front.dz * 2.2, lookOf(p.role), g.foot.x, g.foot.z);
      sfx.door();
      g.mouth.say(this.host, this.npcPos, '', true);
      await g.wait(3);
    }
    await this.step.serve(j, p);
  }

  // ---- what can come of a visit ------------------------------------------------------------------------------

  /** To the nearest Depo+; on a route after all the other stops. */
  toPoint(j: Job, p: Parcel): void {
    p.depo = this.g.city.nearestPoi('depo', p.to!.front.cx, p.to!.front.cz);
    p.pay = Math.round(p.pay * PAY.depoFallbackShare);
    j.offer.parcels.splice(j.idx, 1); j.offer.parcels.push(p); j.idx--;
    this.afterStop(j, false);
  }

  /** Back to the warehouse with it. */
  refused(j: Job, p: Parcel, paid = true): void {
    const g = this.g;
    if (paid) g.pay(PAY.failedAttempt, 'jobs');
    g.st.failed++;
    p.state = 'failed';
    if (paid) toast(t('c.nohome.logged'), 'info', 3000);
    this.afterStop(j, true);
  }

  /** The address was wrong: the right one is not far, and the way there is paid for. */
  move(j: Job, p: Parcel): void {
    const g = this.g, was = p.to!, near = g.city.addressable().filter((b) => { const d = Math.hypot(b.front.cx - was.front.cx, b.front.cz - was.front.cz); return d > 80 && d < 270; });
    p.to = near.length ? pick(near) : was;
    p.tale = null; p.role = 'dq'; p.female = true;
    p.pay = round500(p.pay * 1.15);
    j.deadline += 170;
    j.phase = 'carry';
    this.clearDoor();
    toast(t('c.d.ada.new', g.city.address(p.to)), 'info', 5200);
    g.hud.setHint(t('c.hint.back'));
  }

  /** Something that shows only later. */
  soonAfter(sec: number, f: () => void): void { this.after.push({ t: sec, f }); }

  /** He has the parcel and not the money: most people pay, some never do. */
  owe(p: Parcel, pays: boolean): void {
    const g = this.g, lost = Math.min(50_000, p.cod);
    this.soonAfter(35 + Math.random() * 50, () => {
      if (pays) { sfx.cash(); g.pay(20_000, 'tips', true); toast(t('c.d.pul.paid', p.name, som(20_000)), 'money', 4400); } else { g.pay(-lost, 'other', true); toast(t('c.d.pul.lost', p.name, som(lost)), 'bad', 4400); }
    });
  }

  /** The stars a customer gives, seen a moment later. Old ones count for less and less. */
  star(p: Parcel, k: number): void {
    const c = save().courier, n = Math.max(1, Math.min(5, Math.round(k)));
    c.stars += n; c.rated++;
    if (c.rated > 80) { c.stars *= 60 / c.rated; c.rated = 60; }
    this.soonAfter(2.4, () => toast('★'.repeat(n) + '☆'.repeat(5 - n) + '  ' + p.name + ': ' + t(n === 5 ? pick(['c.d.r5a', 'c.d.r5b', 'c.d.r5c']) : 'c.d.r' + n), n > 3 ? 'good' : n < 3 ? 'bad' : 'info', 3400));
  }

  // ---- a parcel through the air (throwing.ts) ------------------------------------------------------------------

  get role(): Role { return this.job?.offer.parcels[this.job.idx]?.role ?? 'dy'; }

  /** Where the one stands who could catch it, or his door; null when nobody is there to catch anything. */
  catcher(): { x: number; z: number } | null {
    const j = this.job, p = j?.offer.parcels[j.idx];
    if (!j || !p || j.phase !== 'walkDrop' || this.flow || !this.door || p.depo || !p.home) return null;
    return this.npc?.group.visible ? this.npcPos : this.door;
  }

  /** Out he comes, and holds up his hands. */
  comeOut(): { x: number; z: number } | null {
    const n = this.npc, d = this.door, f = this.g.foot;
    if (!n || !d || !this.catcher()) return null;
    if (!n.group.visible) { sfx.door(); n.group.visible = true; }
    n.group.position.set(d.x, this.g.city.heightAt(d.x, d.z, CURB_H), d.z);
    n.group.rotation.y = Math.atan2(f.x - d.x, f.z - d.z);
    this.home = { x: d.x, z: d.z };
    return this.home;
  }

  /** The one at the door says his version of a line. */
  answer(line: string, sec: number, cls = ''): void { this.g.later(sec, () => { if (this.npc) this.g.mouth.say(`${line}.${this.role}`, this.npcPos, cls, true); }); }

  /** It has arrived by air, in one piece or not. */
  thrown(stars: number, tip: number): void {
    const g = this.g, j = this.job, p = j?.offer.parcels[j.idx];
    if (!j || !p || j.phase !== 'walkDrop') return;
    this.star(p, stars);
    this.finishParcel(j, p, 'ok', false, g.time > j.deadline, tip);
    g.prog.check();
  }
  /** What is in his hands has had a blow. */
  shaken(): void { const j = this.job, p = j?.offer.parcels[j.idx]; if (p) p.hurt = true; }

  /** "Throw it over the fence!": a few steps back, and he can. */
  throwIt(): void {
    const g = this.g, f = g.foot, n = this.npc, d = this.door;
    if (!n || !d) return;
    const a = n.group.rotation.y, x = d.x + Math.sin(a) * 4.6, z = d.z + Math.cos(a) * 4.6;
    g.curtain(0.9);
    g.later(0.42, () => { f.put(x, z, a + Math.PI); });
    g.later(0.95, () => g.throwing.begin());
  }

  finishParcel(j: Job, p: Parcel, state: 'ok' | 'depo', greeted: boolean, late: boolean, tip = 0): void {
    const g = this.g;
    const s = save().courier;
    p.state = state;
    let amount = p.pay;
    if (s.sticker) amount = Math.round(amount * (1 + PAY.stickerBonus));
    g.pay(amount, 'jobs');
    if (tip > 0) window.setTimeout(() => { g.pay(tip, 'tips', true); sfx.coin(); toast(t('c.tip', som(tip)), 'money'); }, 900);
    // punctual again: that is worth more every time
    const run = (g.st.run = late ? 0 : g.st.run + 1), extra = round500(p.pay * runShare(run));
    if (extra) g.later(1.7, () => { g.pay(extra, 'bonus', true); sfx.coin(); toast(t('c.run', run, Math.round(runShare(run) * 100), som(extra)), 'money', 3400); });
    this.grow(p.n);
    g.works.delivered();
    if (s.sticker) s.life.sticker += p.n;
    if (!late) g.st.onTime += p.n;
    g.reliability(late ? RELIABILITY.late : RELIABILITY.onTime);
    g.prog.bump('delivered', p.n);
    if (!late) g.prog.bump('onTime', p.n);
    j.greeted = j.greeted || greeted;
    g.prog.miles();
    this.afterStop(j, true);
  }

  /** So many more parcels to his name: cars and levels go by them. */
  grow(n: number): void {
    const g = this.g, s = save().courier, was = s.delivered;
    g.st.delivered += n;
    s.delivered += n;
    reached('courier', s.delivered >= 100 ? 8 : 5);
    const car = CAR_LADDER.find((c) => c.at > was && c.at <= s.delivered && !s.cars.includes(c.id));
    if (car) g.later(4.2, () => { sfx.fanfare(); toast(t('c.newCar', car.name), 'good', 5200); });
    const lv = levelOf(s.delivered);
    if (lv > levelOf(was)) g.later(car ? 6.4 : 3.6, () => { sfx.fanfare(); g.banner(badge(lv), t('lv.new', levelName(lv))); });
  }
  /** The next order comes in so many seconds. */
  wake(sec: number): void { this.nextT = sec; }
  /** The offer that rings just now is somebody else's. */
  closeOffer(): void { if (this.offer) { this.closeCard(); this.nextT = 8; } }

  /** The one he is talking to at a door, or who is about to open it, and which way that one looks. */
  get guest(): { x: number; z: number; h: number } | null {
    const p = this.npc;
    if (!this.flow || !p || this.g.mode !== 'foot') return null;
    this.seen.x = this.home.x; this.seen.z = this.home.z; this.seen.h = p.group.rotation.y;
    return this.seen;
  }
  private seen = { x: 0, z: 0, h: 0 };

  afterStop(j: Job, leaveNpc: boolean): void {
    const g = this.g;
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
    if (n) { g.pay(sum, 'jobs', true); g.st.delivered += n; s.delivered += n; g.prog.bump('delivered', n); g.prog.miles(); }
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
    this.clearDoor();
    this.removeNpc();
    g.foot.carry(false);
    g.brawl.unbox();
    this.nextT = 1 + Math.random();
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
    if (this.more) animatePerson(this.more, dt, 0);
    if (g.mode !== 'drive' && g.mode !== 'foot') return;
    if (!this.flow) for (let i = this.after.length - 1; i >= 0; i--) { const q = this.after[i]; q.t -= dt; if (q.t <= 0) { this.after.splice(i, 1); q.f(); } }
    // the green light shows the way to the door, not two people talking
    if (this.door) this.doorRing.visible = this.doorBeam.visible = !this.guest && !g.throwing.busy;
    if (this.doorRing.visible) { const k = 0.9 + Math.sin(g.time * 5) * 0.1; this.doorRing.scale.set(k, 1, k); }

    // a detour is over once the car stands there
    const away = this.detour;
    if (away && g.mode === 'drive' && g.car.kmh < (away.pin ? (away.front ? 12 : 24) : 2) && Math.hypot(g.car.x - away.x, g.car.z - away.z) < away.r) this.reached(away);
    else if (away?.pin && g.mode === 'foot' && Math.hypot(g.foot.x - away.x, g.foot.z - away.z) < Math.min(away.r, 9)) this.reached(away);

    // far from the car with the parcel in his arms: he means to go there on foot
    if (g.mode === 'foot' && this.job?.phase === 'carry' && !this.flow && Math.hypot(g.foot.x - g.car.x, g.foot.z - g.car.z) > 24) { this.job.phase = 'toDrop'; this.removeNpc(); this.sync(); toast(t('c.hint.walkTo'), 'info', 3000); }

    const o = this.offer;
    if (o && this.card) {
      o.t -= dt;
      const total = o.type === 'route' ? 30 : o.step === 99 ? 90 : 20;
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
    } else if (!this.job && !g.services.busy() && !this.rest && !g.works.hold && (!this.calm || this.wanted) && !g.street.busy && !g.calls.on && !g.taken.on && g.mode === 'drive') {
      this.nextT -= dt;
      if (this.nextT <= 0) {
        const first = !save().courier.tutorialDone;
        // the day's route is offered once, early; otherwise express work keeps coming
        const wantRoute = !this.routeDone && !first && !g.works.side && g.clock < SHIFT.startMin + 200 && Math.random() < 0.45;
        const made = wantRoute ? this.makeRoute() : this.makeExpress();
        if (made) { if (first) made.locked = false; this.wanted = false; this.ring(made); if (this.tut === 0) this.tut = 1; } else this.nextT = 3;
      }
    }

    // first shift: one line of help at a time
    if (!save().courier.tutorialDone && g.mode === 'drive' && !g.works.on) {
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
    if (!this.no) toast(t('c.offer.lost'), 'info', 2600);
    this.closeCard();
    this.unwanted();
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
      if (j.phase === 'walkDrop' && !g.foot.loaded) return;
      const f = j.phase === 'walkDrop' ? j.offer.parcels[j.idx]?.flat : null;
      if (f) {
        out.push({ id: 'doorup', label: t('c.act.podyezd', f.floor), run: () => void this.toFlat(true) }, { id: 'doorcall', label: t('c.act.domofon'), run: () => void this.toFlat(false) });
        return;
      }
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
    if (j && impact > RULES.crashReport && j.phase === 'toDrop') { this.shaken(); this.g.reliability(-2); toast(t('c.job.shaken'), 'bad', 3000); }
  }

  onShiftStart(): void {
    this.job = null;
    this.detour = null;
    this.routeDone = false;
    this.listed = [];
    this.nextT = save().courier.tutorialDone ? 5 : 2.5;
    this.no = 0; this.wanted = false;
    this.g.hud.setCalm(this.calm);
    this.tut = save().courier.tutorialDone ? 9 : 0;
    this.moved = 0;
    this.after.length = 0;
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

  openPhone(tab?: 'offers' | 'job' | 'money' | 'places' | 'biz' | 'tasks'): void {
    const g = this.g;
    if (g.blocking || (g.mode !== 'drive' && g.mode !== 'foot')) return;
    sfx.tap();
    let cur = tab ?? (g.works.on ? 'tasks' : this.job ? 'job' : 'offers');
    const body = h('div', { class: 'ph-body' });
    const tabs = h('div', { class: 'ph-tabs' });
    const names: [typeof cur, string][] = [['tasks', t('c.ph.tasks')], ['offers', t('c.ph.offers')], ['job', t('c.ph.job')], ['money', t('c.ph.money')], ['places', t('c.ph.places')], ...(g.lead ? [] : [['biz', t('c.ph.biz')] as [typeof cur, string]])];
    tabs.classList.toggle('five', names.length > 4); tabs.classList.toggle('six', names.length > 5);
    const draw = () => {
      clear(tabs);
      for (const [id, label] of names) tabs.appendChild(btn(label, () => { cur = id; sfx.tap(); draw(); }, 'ph-tab' + (cur === id ? ' on' : '')));
      clear(body);
      if (cur === 'offers') this.tabOffers(body);
      else if (cur === 'job') this.tabJob(body, () => s.close());
      else if (cur === 'money') this.tabMoney(body);
      else if (cur === 'tasks') g.works.tab(body, () => s.close());
      else if (cur === 'biz') g.biz.tab(body, () => s.close());
      else this.tabPlaces(body, () => s.close());
    };
    const s = g.modal([h('div', { class: 'ph-head' }, h('b', null, 'Fargo'), h('span', null, t('c.ph.app')), h('span', { class: 'grow' }), save().courier.rated ? h('span', { class: 'ph-star' }, '★ ' + dec(this.rating)) : null, h('span', { class: 'ph-rel' }, t('c.ph.rel', Math.round(save().courier.reliability)))), tabs, body],
      { cls: 'phone', dismissable: true, title: clock(g.clock), onClose: () => { this.phoneClose = null; } });
    this.phoneClose = () => s.close();
    draw();
  }

  private tabOffers(body: HTMLElement): void {
    const g = this.g;
    if (save().courier.reliability < RELIABILITY.threshold) body.appendChild(h('p', { class: 'ph-warn' }, t('c.ph.lowRel')));
    if (save().courier.tutorialDone) body.appendChild(this.bell(() => { clear(body); this.tabOffers(body); }));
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

  /** The bell in the phone: on, or off and for how long. */
  private bell(again: () => void): HTMLElement {
    const off = this.calm, set = (n: number | null) => (): void => { this.setCalm(n); again(); };
    return h('div', { class: 'ph-bell' + (off ? ' off' : '') }, svg(off ? ICON.calm : ICON.bell), h('div', { class: 'grow' }, h('b', null, t(off ? 'c.calm.isOff' : 'c.calm.isOn')), h('small', null, off ? this.calmLeft() : t('c.calm.text'))),
      h('div', { class: 'ph-bells' }, off ? btn(t('c.calm.turnOn'), set(null), 'btn btn-go') : CALM.map((n) => btn(n ? t('c.calm.h', n) : t('c.calm.off'), set(n), 'btn'))));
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
      row(t('c.m.jobs'), s.jobs), row(t('c.m.tips'), s.tips), s.miles ? row(t('c.m.miles'), s.miles) : '', s.bonus > 0 ? row(t('c.m.bonus'), s.bonus) : '', s.biz ? row(t('c.m.biz'), Math.abs(s.biz), Math.sign(s.biz)) : '', row(t('c.m.food'), s.food, -1), row(t('c.m.repair'), s.repair, -1), row(t('c.m.fines'), s.fines, -1),
      h('div', { class: 'ph-row' }, h('span', null, t('c.m.delivered')), h('b', null, String(s.delivered))),
      h('div', { class: 'ph-row' }, h('span', null, t('c.m.family')), h('b', null, som(s.family))),
      h('div', { class: 'ph-row' }, h('span', null, t('c.m.rank')), h('b', null, levelName(levelOf(c.delivered)))),
      h('div', { class: 'ph-goals' }, h('b', null, t('c.goal.title')), ...g.prog.goals().map(goalRow)),
      btn(t('c.cta.courier'), () => openLink(links.courier()), 'btn btn-primary btn-block'),
    );
  }

  private tabPlaces(body: HTMLElement, close: () => void): void {
    const g = this.g;
    const px = g.foot.active ? g.foot.x : g.car.x;
    const pz = g.foot.active ? g.foot.z : g.car.z;
    const items: [Poi | null, string][] = [
      [g.city.nearestPoi('choyxona', px, pz), t('c.pl.food')],
      [g.city.nearestPoi('market', px, pz), t('c.pl.market')],
      [g.city.nearestPoi('cafe', px, pz), t('c.pl.cafe')],
      [g.city.nearestPoi('hall', px, pz), t('c.pl.hall')],
      [g.city.nearestPoi('usta', px, pz), t('c.pl.usta')],
      [g.city.nearestPoi('wash', px, pz), t('c.pl.wash')],
      [g.city.nearestPoi('wc', px, pz), t('c.pl.wc')],
      [g.city.home, t('c.pl.home')],
      [g.city.hub, t('c.pl.hub')],
      [g.city.nearestPoi('depo', px, pz), t('c.pl.depo')],
    ];
    body.appendChild(btn(t('c.map.open'), () => { close(); this.g.map.open(); }, 'btn btn-go btn-block'));
    if (this.detour) body.appendChild(btn(t('c.pl.cancel'), () => { this.setDetour(null); close(); }, 'btn btn-block'));
    for (const [p, why] of items) {
      if (!p) continue;
      const d = driveDistance(g.city, px, pz, { x: p.x, z: p.z, front: p.front });
      body.appendChild(h('button', { type: 'button', class: 'ph-place', onclick: () => { sfx.ok(); this.setDetour({ x: p.x, z: p.z, front: p.front, label: tr(p.name), r: p.r + 2, aside: ['choyxona', 'usta', 'wash', 'wc', 'market', 'cafe'].includes(p.type) }); close(); } },
        h('div', null, h('b', null, tr(p.name)), h('small', null, why)), h('span', null, km(d))));
    }
    g.sky?.tab(body, close);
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
