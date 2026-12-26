// Depo+ shop owner: a corner shop to walk around in. Customers come for parcels and for bread,
// snacks and nappies; couriers bring parcels and take away the ones to be sent.
import * as THREE from 'three';
import '../styles/controls.css';
import '../styles/market.css';
import { btn, clear, h, pick, randInt, svg } from '../shared/dom';
import { reached } from '../shared/count';
import { clock, dec, num, som, t } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx, unlockAudio } from '../shared/audio';
import { ICON, countUp, sheet, soundButton, toast } from '../shared/ui';
import { setupButton } from '../shared/setup';
import { Input } from '../engine/input';
import { pickQuality } from '../engine/world';
import { COURIER_FARGO_LOOK, animatePerson, buildPerson, lookTo, randomLook, speak, type Person, type PersonLook } from '../engine/people';
import { preload } from '../engine/preload';
import { closeMonth } from '../life/life';
import type { HomeId } from '../life/data';
import { ROOMS, type SetId } from '../life/rooms';
import { Stage } from '../life/stage';
import { byMonths, openLife, showMonth } from '../life/ui';
import { SET_OF, visit } from '../life/visit';
import { DEPTH, FEES3D, GOODS, ON_RACK, RACK_WEIGHT, SERVICE, TRADE, goodName, starsOf } from './marketData';
import { SHELVES, STANDS, blocked, buildShop, slotPos, wayBetween, type Pt, type ShopScene } from './marketScene';
import { customerHeard, ownerHeard, customerSays, ownerSays, type OwnerLine, type ShopLine, type Voice } from './marketVoice';
import type { Nav } from './ui';

type Kind = 'pickup' | 'send' | 'buy' | 'courier' | 'auto';
interface Parcel { code: string; shelf: number; slot: number; out: boolean; cod: number; wanted: boolean; mesh: THREE.Mesh; at: 'counter' | 'held' | 'shelf' }
interface Visitor {
  p: Person; kind: Kind; voice: Voice; path: Pt[]; then: (() => void) | null; ready: boolean; leaving: boolean;
  parcel: Parcel | null; cart: number[]; list: number[]; patience: number; warned: boolean; face: number; size: number; brought: number;
}
interface Bubble { el: HTMLElement; who: Person; left: number }
interface Action { id: string; label: string; run: () => void }

/** The story takes over what comes after a day in the shop. */
export interface ShopLead { look: PersonLook; dayOver: (profit: number) => void; leave: () => void }

const DAY_SEC = 210;
const COUNTER: Pt = { x: -2.2, z: -0.2 }, TILL: Pt = { x: -2.2, z: -1.95 }, DROP: Pt = { x: -3.9, z: -0.2 }, STACK: Pt = { x: -3.9, z: -1.95 };
/** the second till, where the assistant works */
const TILL2: Pt = { x: -3.05, z: -0.2 }, HER: Pt = { x: -3.05, z: -1.95 };
const DOOR: Pt = { x: 3, z: 3.4 };
/** 08:00 to 22:00 */
const OPEN = 480, HOURS = 840;
/** how busy the hours are: lunch and the evening after work */
const rush = (k: number): number => 0.62 + 0.42 * Math.exp(-(((k - 0.36) / 0.11) ** 2)) + 0.85 * Math.exp(-(((k - 0.78) / 0.15) ** 2));
const LETTER = ['A', 'B', 'C'];
const SLOTS = 6;
/** a do'ppi and a chopon: the owner of the shop */
const OWNER_LOOK: PersonLook = { shirt: 0xf2f2ee, pants: 0x23262b, skin: 0xd6a47a, hair: 0x17120f, hat: 'doppi', outfit: 'chopon', pattern: 0, beard: 'moustache', shoes: 0x1b1c1f, real: { years: 46 } };
const HELPER_LOOK: PersonLook = { shirt: 0xff6501, pants: 0x23262b, skin: 0xe0b48c, hair: 0x1c1512, female: true, outfit: 'tshirt', sleeves: 'long', vest: 0xff6501, hairStyle: 'long', shoes: 0xe9e7e0, real: { wear: 'staff', cut: 'ponytail', years: 24 } };

/** Mostly Uzbek dress: do'ppi and chopon, atlas and headscarves. */
function customerLook(ru: boolean): PersonLook {
  const rnd = Math.random;
  const l = randomLook(rnd, { age: rnd() < 0.3 ? 'elder' : 'adult' });
  if (ru) {
    if (l.hat === 'doppi' || l.hat === 'scarf' || l.hat === 'hijab') l.hat = 'none';
    if (l.outfit === 'chopon' || l.outfit === 'atlas') { l.outfit = 'shirt'; l.pattern = undefined; }
    l.hair = pick([0x8a6a45, 0x5a4030, 0xb08a58]);
    return l;
  }
  if (rnd() < 0.25) return l;
  if (l.female) {
    l.outfit = rnd() < 0.65 ? 'atlas' : 'dress';
    l.pattern = randInt(0, 2);
    if (rnd() < 0.7) { l.hat = rnd() < 0.75 ? 'scarf' : 'hijab'; l.hatColor = pick([0xf2ede4, 0xd8c7a8, 0xe7b9c2, 0xc8303a, 0x2f6f73]); l.hairStyle = 'bun'; }
  } else {
    l.hat = 'doppi';
    if (rnd() < 0.45) { l.outfit = 'chopon'; l.pattern = randInt(0, 1); } else if (l.outfit !== 'suit') { l.outfit = 'shirt'; l.shirt = pick([0xf2f2ee, 0xbcd3ea, 0xd8c9a8]); l.pattern = undefined; }
  }
  return l;
}

export class Market {
  el: HTMLElement;
  shop: ShopScene;
  me: Person;
  pos: Pt = { x: 3, z: 6.6 };
  visitors: Visitor[] = [];
  queue: Visitor[] = [];
  parcels: Parcel[] = [];
  held: Parcel | null = null;
  /** units of each product on its rack */
  stock = GOODS.map(() => DEPTH);
  open = false;
  over = false;
  time = 0;
  codCash = 0;
  /** takings, the profit in them, fees, and people; `sales` is money through both tills */
  st = { sales: 0, goods: 0, fees: 0, parcels: 0, loss: 0, served: 0, left: 0, crowd: 0 };
  helper: Person;
  sheetOpen = false;
  /** a home that is looked at in place of the shop */
  private room: Stage | null = null;
  private actions: Action[] = [];
  private bubbles: Bubble[] = [];
  private input: Input;
  private raf = 0;
  private last = 0;
  private actT = 0;
  private spawnT = 2;
  private courierT = 1;
  private couriers = 0;
  private autoT = 1.5;
  private autos: Visitor[] = [];
  private autoServe = 0;
  private crowd = 0;
  private posts = 0;
  private burst = 0;
  private burstT = 0;
  private few = pickQuality() === 'low';
  private stepT = 0;
  private busyT = 0;
  private timers: number[] = [];
  private host = h('div', { class: 'mk-view' });
  private bubbleHost = h('div', { class: 'mk-bubbles' });
  private moneyEl = h('b');
  private profitEl = h('span', { class: 'mk-profit' });
  private clockEl = h('b');
  private starEl = h('span', { class: 'mk-stars' });
  private hintEl = h('div', { class: 'mk-hint', 'aria-live': 'polite' });
  private actEl = h('div', { class: 'mk-actions' });

  constructor(stage: HTMLElement, private nav: Nav, private lead: ShopLead | null = null) {
    const d = save().depo.market;
    this.shop = buildShop(this.host);
    this.me = buildPerson(this.wearing = lead?.look ?? OWNER_LOOK);
    this.helper = buildPerson(HELPER_LOOK);
    this.helper.group.position.set(HER.x, 0, HER.z);
    this.shop.scene.add(this.me.group, this.helper.group);
    this.el = h('div', { class: 'mk' }, this.host, this.bubbleHost,
      h('div', { class: 'mk-top' },
        btn(svg(ICON.back), () => { sfx.tap(); if (this.lead) this.lead.leave(); else this.nav.role(); }, 'dp-round', { 'aria-label': t('ui.back') }),
        h('div', { class: 'mk-pill' }, this.moneyEl, this.profitEl),
        h('div', { class: 'mk-pill' }, this.clockEl, this.starEl),
        soundButton(),
        this.lead ? null : setupButton({ part: 'depo', changed: () => this.hud(), open: (c, o) => { this.sheetOpen = true; return sheet(c, { ...o, host: this.el, onClose: () => { this.sheetOpen = !!this.el.querySelector('.sheet-wrap:not(.out)'); o.onClose?.(); } }); } })),
      this.hintEl, this.actEl);
    stage.appendChild(this.el);
    this.input = new Input(this.el, { onKey: (k) => { if ((k === 'e' || k === 'enter') && !this.sheetOpen) this.actions[0]?.run(); } });
    this.input.setMode('foot');
    this.stock.forEach((n, i) => this.shop.setStock(i, n));
    this.hud();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const real = (now - (this.last || now)) / 1000, dt = Math.min(0.05, real);
      this.last = now;
      this.shop.pace.tick(real);
      this.step(dt);
      this.render();
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ---- parcels -----------------------------------------------------------------------------------

  private newParcel(out: boolean): Parcel {
    let code = '';
    do code = String(randInt(1000, 9999)); while (this.parcels.some((q) => q.code === code));
    const p: Parcel = { code, shelf: -1, slot: -1, out, cod: !out && Math.random() < 0.35 ? randInt(6, 40) * 10_000 : 0, wanted: false, mesh: this.shop.parcelMesh(out), at: 'counter' };
    this.parcels.push(p);
    return p;
  }

  private drop(p: Parcel): void {
    this.shop.scene.remove(p.mesh);
    this.parcels.splice(this.parcels.indexOf(p), 1);
    if (this.held === p) this.held = null;
  }

  private hold(p: Parcel): void {
    p.at = 'held';
    p.shelf = p.slot = -1;
    p.mesh.visible = false;
    this.held = p;
    sfx.scan();
    this.layCounter();
  }

  private onCounter(): Parcel[] { return this.parcels.filter((p) => p.at === 'counter'); }

  private layCounter(): void {
    this.onCounter().forEach((p, i) => { p.mesh.position.set(-4.25 + (i % 3) * 0.42, 1.09 + Math.floor(i / 3) * 0.27, -1.1); p.mesh.visible = true; });
  }

  private onShelf(i: number): Parcel[] { return this.parcels.filter((p) => p.at === 'shelf' && p.shelf === i); }

  private put(i: number): void {
    const p = this.held!;
    const used = new Set(this.onShelf(i).map((q) => q.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    if (slot >= SLOTS) { sfx.bad(); toast(t('mk.t.full'), 'bad'); return; }
    p.at = 'shelf'; p.shelf = i; p.slot = slot;
    const q = slotPos(i, slot);
    p.mesh.position.set(q.x, q.y, q.z);
    p.mesh.visible = true;
    this.held = null;
    sfx.ok();
  }

  private find(i: number): void {
    this.sheetOpen = true;
    const s = sheet([h('div', { class: 'mk-find' }, this.onShelf(i).map((p) => btn([h('b', null, p.code), p.out ? h('small', null, t('mk.out')) : p.cod ? h('small', null, t('mk.cod', som(p.cod))) : null], () => { this.hold(p); s.close(); }, 'btn')))],
      { title: t('mk.find.title', LETTER[i]), dismissable: true, onClose: () => { this.sheetOpen = false; } });
  }

  // ---- people ------------------------------------------------------------------------------------

  private spawn(kind: Kind): Visitor {
    const ru = kind !== 'courier' && Math.random() < 0.1;
    const look = kind === 'courier' ? COURIER_FARGO_LOOK : customerLook(ru);
    const p = buildPerson(look);
    p.group.position.set(Math.random() < 0.5 ? -7.5 : 7.5, 0, 6.6);
    this.shop.scene.add(p.group);
    const v: Visitor = { p, kind, voice: { female: !!look.female, ru, pitch: 0.96 + Math.random() * 0.08 }, path: [], then: null, ready: false, leaving: false, parcel: null, cart: [], list: [], patience: 55, warned: false, face: Math.PI, size: 0, brought: 0 };
    this.visitors.push(v);
    return v;
  }

  private walk(v: Visitor, to: Pt, then: () => void): void {
    const g = v.p.group.position;
    v.path = wayBetween({ x: g.x, z: g.z }, to);
    v.then = then;
    v.ready = false;
  }

  private bubble(who: Person, text: string, sec = 3.2, cls = ''): void {
    for (const b of this.bubbles) if (b.who === who) b.left = 0;
    const el = h('div', { class: 'mk-bubble ' + cls }, text);
    this.bubbleHost.appendChild(el);
    this.bubbles.push({ el, who, left: sec });
  }

  private say(v: Visitor, line: ShopLine, extra = '', sec = 3.4): void {
    // a code has to be read; the rest is only heard on a phone
    if (extra || line === 'wrong' || !customerHeard(line, v.voice)) this.bubble(v.p, t('mk.v.' + line) + extra, sec, line === 'wrong' || line === 'slow' ? 'bad' : '');
    speak(v.p, 1.8);
    lookTo(v.p, this.pos.x, 1.6, this.pos.z, 4);
    customerSays(line, v.voice);
  }

  private owner(line: OwnerLine): void {
    if (!ownerHeard(line)) this.bubble(this.me, t('mk.v.' + line), 2, 'me');
    speak(this.me, 1.2);
    ownerSays(line);
  }

  /** Good and bad service: it decides how many people come. */
  private service(d: number): void {
    const m = save().depo.market;
    m.service = Math.max(SERVICE.min, Math.min(SERVICE.max, m.service + d));
  }

  private later(sec: number, fn: () => void): void {
    this.timers.push(window.setTimeout(() => { if (this.el.isConnected) fn(); }, sec * 1000));
  }

  private join(v: Visitor): void {
    this.queue.push(v);
    v.patience = 55;
    v.warned = false;
    this.lineUp();
  }

  private lineUp(): void {
    this.queue.forEach((v, i) => this.walk(v, { x: COUNTER.x, z: COUNTER.z + i * 0.85 }, () => {
      v.face = Math.PI;
      if (this.queue[0] !== v || v.ready) return;
      v.ready = true;
      if (v.kind === 'pickup') this.say(v, 'pickup', ' ' + v.parcel!.code, 60);
      else this.say(v, v.kind === 'send' ? 'send' : 'buy', '', 6);
      if (v.kind === 'send') v.p.pose = 'give';
    }));
  }

  private leave(v: Visitor): void {
    const i = this.queue.indexOf(v);
    if (i >= 0) { this.queue.splice(i, 1); this.lineUp(); }
    v.leaving = true;
    v.ready = false;
    this.walk(v, { x: v.p.group.position.x > 0 ? 7.5 : -7.5, z: 6.6 }, () => this.gone(v));
  }

  private gone(v: Visitor): void {
    this.shop.scene.remove(v.p.group);
    this.visitors.splice(this.visitors.indexOf(v), 1);
  }

  /** Walks past the racks, takes what is there and comes to the till. */
  private shopRound(v: Visitor): void {
    const next = v.list.shift();
    if (next === undefined) {
      if (v.kind === 'auto') { v.p.pose = 'carry'; this.autos.push(v); this.autoLine(); } else if (v.cart.length) { v.kind = 'buy'; v.p.pose = 'carry'; this.join(v); } else this.leave(v);
      return;
    }
    const rack = GOODS[next].rack;
    // not everybody stands on the same tile
    const s = STANDS[rack], off = (Math.random() - 0.5) * 0.9, at: Pt = rack === 2 || rack === 3 ? { x: s.x + off, z: s.z } : { x: s.x, z: s.z + off };
    this.walk(v, at, () => {
      v.face = s.face;
      const n = Math.min(this.stock[next], v.kind === 'auto' ? 1 : randInt(1, 3));
      if (n > 0) { this.stock[next] -= n; this.shop.setStock(next, this.stock[next]); for (let k = 0; k < n; k++) v.cart.push(next); sfx.paper(); } else if (v.kind !== 'auto') { this.say(v, 'soldout'); this.service(SERVICE.soldout); }
      v.path = [at];
      v.then = () => this.shopRound(v);
      v.size = 0.9; // a moment at the rack
    });
  }

  private shopping(v: Visitor): void {
    const w = RACK_WEIGHT.flatMap((n, i) => Array<number>(n).fill(i));
    v.list = [];
    for (let k = v.kind === 'auto' ? randInt(1, 2) : randInt(2, 5); k > 0; k--) { const g = pick(ON_RACK[pick(w)]); if (!v.list.includes(g)) v.list.push(g); }
    v.list.sort((a, b) => STANDS[GOODS[b].rack].x - STANDS[GOODS[a].rack].x || GOODS[a].rack - GOODS[b].rack);
    this.shopRound(v);
  }

  /** The line at the second till, and the assistant who serves it. */
  private autoLine(): void {
    this.autos.forEach((v, i) => this.walk(v, { x: TILL2.x, z: TILL2.z + i * 0.85 }, () => { v.face = Math.PI; if (this.autos[0] === v) v.ready = true; }));
  }

  private helperWork(dt: number): void {
    const v = this.autos[0], p = this.helper, g = p.group;
    this.turn(g, 0, dt);
    if (v?.ready) {
      if (!this.autoServe) { this.autoServe = 1.7 + Math.random() * 1.4; p.pose = 'give'; lookTo(p, v.p.group.position.x, 1.6, v.p.group.position.z, 3); if (Math.random() < 0.5) speak(p, 1.4); }
      this.autoServe -= dt;
      if (this.autoServe <= 0) { this.autoServe = 0; p.pose = 'idle'; this.autos.shift(); this.leave(v); this.autoLine(); }
    } else p.pose = 'idle';
    animatePerson(p, dt, 0);
  }

  /** Everybody the team serves, all day long: the shop earns while its owner carries a box. */
  private trade(dt: number): void {
    const k = this.time / DAY_SEC;
    if (k >= 1) return;
    const m = save().depo.market, full = 0.72 + 0.28 * (this.stock.reduce((a, b) => a + b, 0) / (GOODS.length * DEPTH));
    const flow = (rush(k) * m.service * full * dt) / DAY_SEC;
    this.crowd += TRADE.customers * flow;
    this.posts += TRADE.parcels * flow;
    let sale = 0, fee = 0;
    while (this.crowd >= 1) {
      this.crowd--;
      sale += Math.round((TRADE.basket * (0.25 + Math.random() * 1.5)) / 500) * 500;
      this.st.crowd++;
      // a few of them empty the racks as well
      if (Math.random() < 0.13) { const g = randInt(0, GOODS.length - 1); if (this.stock[g] > 0) this.shop.setStock(g, --this.stock[g]); }
    }
    while (this.posts >= 1) { this.posts--; fee += FEES3D.storage; this.st.parcels++; }
    if (sale || fee) {
      const gain = Math.round(sale * TRADE.margin);
      this.st.sales += sale; this.st.goods += gain; this.st.fees += fee;
      m.money += gain + fee;
      this.burst += gain + fee;
    }
    this.burstT -= dt;
    if (this.burstT <= 0 && this.burst) { this.burstT = 2.4; this.bubble(this.helper, '+' + num(this.burst), 1.5, 'sale'); this.burst = 0; sfx.till(); persist(); }
  }

  private arrivals(dt: number): void {
    if (!this.open || this.over || this.time > DAY_SEC) return;
    this.autoT -= dt;
    if (this.autoT <= 0 && this.visitors.filter((v) => v.kind === 'auto').length < (this.few ? 2 : 5)) { this.autoT = (this.few ? 5 : 2.2) + Math.random() * 3; this.shopping(this.spawn('auto')); }
    this.courierT -= dt;
    this.spawnT -= dt;
    const free = SHELVES.length * SLOTS - this.parcels.length;
    if (this.courierT <= 0 && !this.visitors.some((v) => v.kind === 'courier') && free >= 4) {
      this.courierT = 62;
      this.couriers++;
      const v = this.spawn('courier');
      v.brought = randInt(3, 4);
      v.p.pose = 'carry';
      this.walk(v, DROP, () => { v.face = Math.PI; v.ready = true; this.bubble(v.p, t('mk.v.bring'), 60); ownerSays('bring', 1.04); });
    }
    if (this.spawnT <= 0 && this.visitors.filter((v) => v.kind !== 'auto').length < 6) {
      this.spawnT = this.couriers === 1 && this.time < 25 ? 9 : 5 + Math.random() * 6;
      const stored = this.parcels.filter((p) => !p.out && !p.wanted && p.at !== 'counter');
      const r = Math.random();
      if (stored.length && r < 0.5) {
        const v = this.spawn('pickup');
        v.parcel = pick(stored);
        v.parcel.wanted = true;
        this.join(v);
      } else if (r > 0.86 && free > 4) {
        const v = this.spawn('send');
        v.size = pick([12_000, 18_000, 26_000]);
        v.p.pose = 'carry';
        this.join(v);
      } else this.shopping(this.spawn('buy'));
    }
  }

  // ---- serving -----------------------------------------------------------------------------------

  private money(n: number): void {
    save().depo.market.money += n;
    persist();
    this.hud();
  }

  private fee(): void {
    this.st.fees += FEES3D.storage;
    this.st.parcels++;
    this.money(FEES3D.storage);
    toast(t('mk.t.fee', som(FEES3D.storage)), 'money');
  }

  private served(v: Visitor): void {
    this.st.served++;
    reached('depo', 3);
    this.service(SERVICE.served + (v.patience > 34 ? SERVICE.quick : 0));
    this.later(1.5, () => this.say(v, 'thanks'));
  }

  private receive(v: Visitor): void {
    v.ready = false;
    for (let i = 0; i < v.brought; i++) this.newParcel(false);
    this.layCounter();
    this.shop.addParcels(this.onCounter().map((p) => p.mesh));
    v.p.pose = 'idle';
    sfx.scan();
    if (this.codCash) { toast(t('mk.t.codout', som(this.codCash)), 'info'); this.codCash = 0; }
    const out = this.parcels.filter((p) => p.out && p.at === 'shelf');
    for (const p of out) this.drop(p);
    if (out.length) { toast(t('mk.t.sent', out.length), 'good'); v.p.pose = 'carry'; }
    this.bubble(v.p, t('mk.v.take'), 2.4);
    ownerSays('take', 1.04);
    this.leave(v);
  }

  private give(v: Visitor): void {
    const p = this.held!;
    if (p !== v.parcel) {
      this.say(v, 'wrong');
      this.service(SERVICE.wrong);
      v.patience -= 12;
      sfx.bad();
      toast(t('mk.t.wrong', v.parcel!.code), 'bad');
      return;
    }
    this.drop(p);
    v.parcel = null;
    this.owner('here');
    this.fee();
    if (p.cod) { this.codCash += p.cod; sfx.cash(); toast(t('mk.t.cod', som(p.cod)), 'info', 3200); }
    v.p.pose = 'carry';
    this.served(v);
    if (Math.random() < 0.5 && this.time < DAY_SEC) {
      this.queue.shift();
      this.later(1.6, () => { this.say(v, 'more'); this.shopping(v); });
      v.ready = false;
      v.path = [{ x: -1.1, z: 0.4 }]; v.then = () => undefined;
      this.lineUp();
    } else this.leave(v);
  }

  private accept(v: Visitor): void {
    const p = this.newParcel(true);
    this.shop.addParcels([p.mesh]);
    this.hold(p);
    v.p.pose = 'idle';
    sfx.cash();
    this.fee();
    this.served(v);
    this.leave(v);
  }

  private till(v: Visitor): void {
    const total = v.cart.reduce((a, g) => a + GOODS[g].price, 0);
    const notes = [...new Set([total, Math.ceil(total / 10_000) * 10_000, Math.ceil(total / 50_000) * 50_000, Math.ceil(total / 100_000) * 100_000])];
    const given = pick(notes), change = given - total;
    this.sheetOpen = true;
    const done = (back: number) => {
      s.close();
      const cost = v.cart.reduce((a, g) => a + GOODS[g].cost, 0);
      // the supplier is paid as the goods are sold, so what stays is the shop's own
      this.st.sales += total;
      this.st.goods += total - cost;
      sfx.cash();
      this.money(total - cost);
      toast(t('mk.t.sale', som(total), som(total - cost)), 'money');
      if (back > change) { this.st.loss += back - change; this.money(change - back); toast(t('mk.t.toomuch', som(back - change)), 'bad'); } else if (back < change) { toast(t('mk.t.toolittle'), 'bad'); this.service(SERVICE.change); }
      if (change) this.owner('change');
      this.served(v);
      this.leave(v);
    };
    const opts = change ? [change, change + pick([5000, 10_000]), Math.max(1000, change - pick([1000, 2000, 5000]))].filter((x, i, a) => a.indexOf(x) === i).sort(() => Math.random() - 0.5) : [];
    const s = sheet([
      h('div', { class: 'mk-bill' }, [...new Set(v.cart)].map((g) => { const n = v.cart.filter((x) => x === g).length; return h('div', null, h('span', null, goodName(g) + (n > 1 ? ' × ' + n : '')), h('b', null, som(GOODS[g].price * n))); })),
      h('div', { class: 'mk-sum' }, h('span', null, t('mk.total')), h('b', null, som(total))),
      h('div', { class: 'mk-sum' }, h('span', null, t('mk.given')), h('b', null, som(given))),
      change ? h('p', { class: 'mk-q' }, t('mk.changeq')) : '',
      h('div', { class: 'mk-opts' }, change ? opts.map((x) => btn(som(x), () => done(x), 'btn')) : btn(t('mk.exact'), () => done(0), 'btn btn-primary')),
    ], { title: t('mk.till'), onClose: () => { this.sheetOpen = false; } });
  }

  private angry(v: Visitor): void {
    this.st.left++;
    this.service(SERVICE.left);
    toast(t('mk.t.left'), 'bad');
    for (const g of v.cart) this.shop.setStock(g, ++this.stock[g]);
    if (v.parcel) v.parcel.wanted = false;
    v.p.pose = 'idle';
    this.leave(v);
  }

  // ---- what can be done here ---------------------------------------------------------------------

  private near(p: Pt, r: number): boolean { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < r; }

  private listActions(): Action[] {
    const out: Action[] = [];
    if (this.over || this.sheetOpen) return out;
    if (!this.open) { if (this.near(DOOR, 1.6) || this.pos.z < 3.4) out.push({ id: 'open', label: t('mk.do.open'), run: () => this.openShop() }); return out; }
    const head = this.queue[0]?.ready ? this.queue[0] : null;
    const courier = this.visitors.find((v) => v.kind === 'courier' && v.ready);
    if (this.pos.z < -1.4 && this.pos.x < -0.2) {
      const shelf = this.pos.z < -2.35 ? SHELVES.findIndex((s) => Math.abs(s - this.pos.x) < 0.68) : -1;
      if (this.held) {
        if (shelf >= 0) out.push({ id: 'put' + shelf, label: t('mk.do.put', LETTER[shelf]), run: () => this.put(shelf) });
        else if (head?.kind === 'pickup' && !this.held.out && this.near(TILL, 1.5)) out.push({ id: 'give', label: t('mk.do.give'), run: () => this.give(head) });
      } else {
        const box = this.onCounter()[0];
        if (shelf >= 0 && this.onShelf(shelf).length) out.push({ id: 'find' + shelf, label: t('mk.do.find', LETTER[shelf]), run: () => this.find(shelf) });
        if (this.pos.z > -2.75) {
          if (head && head.kind !== 'pickup' && this.near(TILL, 1.4)) out.push(head.kind === 'send'
            ? { id: 'acc', label: t('mk.do.accept', som(head.size)), run: () => this.accept(head) }
            : { id: 'till', label: t('mk.do.till', som(head.cart.reduce((a, g) => a + GOODS[g].price, 0))), run: () => this.till(head) });
          if (courier && this.near(STACK, 1.5)) out.push({ id: 'rec', label: t('mk.do.receive'), run: () => this.receive(courier) });
          else if (box && this.near(STACK, 1.4)) out.push({ id: 'pick' + this.onCounter().length, label: t('mk.do.pick', this.onCounter().length), run: () => this.hold(box) });
        }
      }
    }
    if (!this.held) STANDS.forEach((s, i) => {
      if (!this.near(s, 0.75)) return;
      const n = this.missing(i);
      if (n) out.push({ id: 'fill' + i + '-' + n, label: t('mk.do.fill', n), run: () => this.fill(i) });
      out.push({ id: 'look' + i, label: t('mk.do.look'), run: () => this.look(i) });
    });
    return out;
  }

  private missing(rack: number): number { return ON_RACK[rack].reduce((a, g) => a + DEPTH - this.stock[g], 0); }

  /** Everything on one rack: names, prices, how many are left. */
  private look(rack: number): void {
    this.sheetOpen = true;
    sheet([h('div', { class: 'mk-bill mk-list' }, ON_RACK[rack].map((g) => h('div', { class: this.stock[g] ? '' : 'none' }, h('span', null, goodName(g)), h('small', null, '× ' + this.stock[g]), h('b', null, som(GOODS[g].price)))))],
      { title: t('mk.r.' + rack), dismissable: true, onClose: () => { this.sheetOpen = false; } });
  }

  /** Fresh goods from the store-room: full racks sell more. */
  private fill(rack: number): void {
    for (const g of ON_RACK[rack]) { this.stock[g] = DEPTH; this.shop.setStock(g, DEPTH); }
    this.service(0.006);
    sfx.paper();
    toast(t('mk.t.filled'), 'good');
  }

  private openShop(): void {
    this.open = true;
    unlockAudio();
    sfx.fanfare();
    this.owner('welcome');
    this.actT = 0;
  }

  /** The next thing worth doing, and where. */
  private goal(): { text: string; at: Pt | null } {
    if (!this.open) return { text: t('mk.h.enter'), at: DOOR };
    const head = this.queue[0]?.ready ? this.queue[0] : null;
    if (this.held) {
      if (head?.parcel === this.held) return { text: t('mk.h.give', this.held.code), at: TILL };
      const i = SHELVES.findIndex((_, k) => this.onShelf(k).length < SLOTS);
      return { text: t('mk.h.put'), at: { x: SHELVES[Math.max(0, i)], z: -2.7 } };
    }
    if (head) {
      if (head.kind !== 'pickup') return { text: t('mk.h.serve'), at: TILL };
      const p = head.parcel!;
      if (p.at === 'shelf') return { text: t('mk.h.find', p.code, LETTER[p.shelf]), at: { x: SHELVES[p.shelf], z: -2.7 } };
    }
    if (this.visitors.some((v) => v.kind === 'courier' && v.ready)) return { text: t('mk.h.courier'), at: STACK };
    if (this.onCounter().length) return { text: t('mk.h.boxes'), at: STACK };
    const low = STANDS.findIndex((_, i) => this.missing(i) >= 8);
    return { text: t(this.time > DAY_SEC ? 'mk.h.closing' : 'mk.h.wait'), at: low >= 0 ? STANDS[low] : null };
  }

  // ---- every frame -------------------------------------------------------------------------------

  private hud(): void {
    const profit = this.st.goods + this.st.fees - this.st.loss;
    this.moneyEl.textContent = som(save().depo.market.money);
    this.profitEl.textContent = t('mk.today') + ' ' + (profit < 0 ? '−' : '+') + som(Math.abs(profit));
    this.clockEl.textContent = clock(OPEN + Math.min(1, this.time / DAY_SEC) * HOURS);
    this.starEl.textContent = '★ ' + dec(starsOf(save().depo.market.service)) + ' · ' + t('mk.day', save().depo.market.day);
  }

  step(dt: number): void {
    this.input.update(dt);
    if (this.room) { this.room.update(dt); return; }
    if (this.over) return;
    const still = this.sheetOpen;
    const m = this.input.move;
    let sp = 0;
    if (!still && (m.x || m.y)) {
      sp = 3 * Math.min(1, Math.hypot(m.x, m.y));
      const nx = this.pos.x + m.x * 3 * dt, nz = this.pos.z - m.y * 3 * dt;
      if (!blocked(nx, this.pos.z)) this.pos.x = nx;
      if (!blocked(this.pos.x, nz)) this.pos.z = nz;
      this.me.group.rotation.y = Math.atan2(m.x, -m.y);
      this.stepT -= dt * sp;
      if (this.stepT <= 0) { this.stepT = 1.4; sfx.step(); }
    }
    this.me.group.position.set(this.pos.x, 0, this.pos.z);
    this.me.pose = this.held ? 'carry' : 'idle';
    animatePerson(this.me, dt, sp);
    this.helperWork(still ? 0 : dt);
    if (this.open && !still) {
      this.time += dt;
      this.arrivals(dt);
      this.trade(dt);
      this.shop.daylight(Math.min(1, this.time / DAY_SEC));
    }
    for (const v of [...this.visitors]) this.moveVisitor(v, still ? 0 : dt);
    for (const b of this.bubbles) if (!still) b.left -= dt;
    this.busyT -= dt;
    if (this.busyT <= 0) { this.busyT = 0.5; this.hud(); }
    this.actT -= dt;
    if (this.actT <= 0) {
      this.actT = 0.12;
      const a = this.listActions();
      if (a.map((x) => x.id).join() !== this.actions.map((x) => x.id).join()) {
        clear(this.actEl);
        a.slice(0, 2).forEach((x, i) => this.actEl.appendChild(btn(x.label, () => { x.run(); this.actT = 0; }, 'btn ' + (i ? '' : 'btn-primary'))));
      }
      this.actions = a;
      const g = this.goal();
      if (this.hintEl.textContent !== g.text) this.hintEl.textContent = g.text;
      this.shop.mark(g.at);
    }
    if (this.time > DAY_SEC && (!this.visitors.length || this.time > DAY_SEC + 45) && !still) this.endDay();
  }

  private moveVisitor(v: Visitor, dt: number): void {
    const g = v.p.group;
    let sp = 0;
    if (v.size > 0 && v.size < 5) { v.size -= dt; if (v.size < 0) v.size = 0; } else if (v.path.length && dt > 0) {
      const q = v.path[0], dx = q.x - g.position.x, dz = q.z - g.position.z, d = Math.hypot(dx, dz), st = 1.7 * dt;
      if (d <= st) { g.position.set(q.x, 0, q.z); v.path.shift(); } else { sp = 1.7; g.position.x += (dx / d) * st; g.position.z += (dz / d) * st; this.turn(g, Math.atan2(dx, dz), dt); }
      if (!v.path.length) { const f = v.then; v.then = null; f?.(); }
    } else this.turn(g, v.face, dt);
    animatePerson(v.p, dt, sp);
    if (v.ready && v === this.queue[0] && !v.leaving) {
      v.patience -= dt;
      if (v.patience < 16 && !v.warned) { v.warned = true; this.say(v, 'slow', v.parcel ? ' ' + v.parcel.code : '', 16); }
      if (v.patience <= 0) this.angry(v);
    }
  }

  private turn(g: THREE.Object3D, to: number, dt: number): void {
    let d = to - g.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    g.rotation.y += d * Math.min(1, dt * 9);
  }

  render(): void {
    if (this.room) { this.room.render(); return; }
    this.shop.view(this.pos);
    const w = this.host.clientWidth, hh = this.host.clientHeight, v = new THREE.Vector3();
    this.bubbles = this.bubbles.filter((b) => {
      if (b.left <= 0 || !b.who.group.parent) { b.el.remove(); return false; }
      v.set(b.who.group.position.x, 2.05, b.who.group.position.z).project(this.shop.camera);
      const bw = b.el.offsetWidth / 2 + 8;
      b.el.style.transform = `translate(${Math.max(bw, Math.min(w - bw, (v.x * 0.5 + 0.5) * w))}px, ${Math.max(150, (0.5 - v.y * 0.5) * hh)}px) translate(-50%, -100%)`;
      return true;
    });
  }

  private endDay(): void {
    this.over = true;
    this.input.setMode('none');
    clear(this.actEl);
    this.shop.mark(null);
    const d = save().depo.market, s = this.st, wages = TRADE.team * TRADE.wage, house = TRADE.rent + TRADE.bills;
    const gross = s.goods + s.fees - s.loss, profit = gross - wages - house;
    // money taken for the couriers was never the shop's own
    d.money = Math.max(0, d.money - wages - house);
    d.day++;
    reached('depo', d.day > 5 ? 5 : 4);
    d.best = Math.max(d.best, profit);
    persist();
    sfx.fanfare();
    const row = (a: string, b: string, cls = '') => h('div', { class: 'mk-sum ' + cls }, h('span', null, a), h('b', null, b));
    const total = h('b', null, som(0));
    const sh = sheet([
      row(t('mk.end.sales', num(s.crowd + s.served)), som(s.sales)), row(t('mk.end.cost'), '−' + som(s.sales - s.goods), 'sub'),
      row(t('mk.end.goods'), som(s.goods)), row(t('mk.end.fees', num(s.parcels)), som(s.fees)), s.loss ? row(t('mk.end.loss'), '−' + som(s.loss)) : '',
      row(t('mk.end.wages', TRADE.team), '−' + som(wages)), row(t('mk.end.rent'), '−' + som(house)),
      h('div', { class: 'mk-sum big' }, h('span', null, t('mk.end.profit')), total), h('p', { class: 'mk-q' }, t('mk.end.served', s.served, s.left), ' ★ ' + dec(starsOf(d.service))),
      h('div', { class: 'mk-opts' }, btn(t('life.toMonth'), () => { sh.close(); if (this.lead) this.lead.dayOver(profit); else void this.month(profit); }, 'btn btn-primary')),
    ], { title: t('mk.end'), host: this.el });
    countUp(total, 0, profit, (n) => (n < 0 ? '−' : '') + som(Math.abs(n)), 1300);
  }

  /** The day counts for the whole month: other shops, home and bank are settled, and there is time to spend. */
  private async month(profit: number): Promise<void> {
    const l = save().depo.home, purse = save().depo.market;
    const r = closeMonth(l, purse, profit);
    persist();
    await showMonth(r, purse.money, this.el);
    await openLife({ life: l, purse, shops: true, cars: l, look: (id) => this.visit(id), wait: byMonths(l.month), part: 'depo' }, this.el);
    this.nav.market();
  }

  /** The owner at home. */
  private async visit(id: HomeId): Promise<void> {
    await visit(this.openRoom(SET_OF[id]), id, this.wearing);
    this.closeRoom();
  }
  private wearing: PersonLook;
  /** Another room in place of the shop. */
  openRoom(id: SetId): Stage {
    this.room?.close();
    this.el.dataset.room = '1';
    this.input.setMode('none');
    return (this.room = new Stage({ renderer: this.shop.renderer, few: this.few, el: this.el, input: this.input }, ROOMS[id]));
  }
  closeRoom(): void {
    this.input.setMode('none');
    delete this.el.dataset.room;
    this.room?.close();
    this.room = null;
  }

  dispose(): void {
    this.room?.close();
    cancelAnimationFrame(this.raf);
    this.timers.forEach((x) => clearTimeout(x));
    this.input.dispose();
    this.shop.dispose();
    document.querySelectorAll('.sheet-wrap').forEach((e) => e.remove());
    this.el.remove();
  }
}

export function mountMarket(stage: HTMLElement, nav: Nav): () => void {
  let m: Market | null = null;
  const stop = preload(stage, { cars: ['cobalt', 'damas'], people: true, trees: true, tip: t('mk.tip') }, () => {
    m = new Market(stage, nav);
    if (import.meta.env.DEV) (window as unknown as { __mk: Market }).__mk = m;
  });
  return () => { stop(); m?.dispose(); };
}
