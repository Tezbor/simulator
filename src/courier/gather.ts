// What players do together right in the streets: meeting at a place, driving in convoy, a drift contest and a car show on the
// spot, the group's own place, and the way to a friend. Nobody leaves the town for it (the track and the arena: derby.ts).
import * as THREE from 'three';
import { COLOURS, MAY, WHEEL, type Down, type Heat, type Kind, spot } from '../../server/src/wire';
import { btn, clear, h } from '../shared/dom';
import { addTable, num, som, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { hornSound } from '../shared/carsound';
import { lend } from '../shared/club';
import { toast } from '../shared/ui';
import type { Action } from './hud';
import type { Game } from './game';
import type { Mate } from './mates';
import type { Online } from './online';
import { prizeFor } from './derby';

addTable({
  'ga.drift.ask': ['Drift?', 'Дрифт?', 'Drift?'], 'ga.drag.ask': ['Drag?', 'Драг?', 'Drag race?'], 'ga.show.ask': ['Avto-shou?', 'Автошоу?', 'Car show?'],
  'ga.drag.note': ['Drag: joyingizdan turib, 15 soniyada to‘g‘riga eng uzoq ketgan yutadi. Nitro mumkin!', 'Драг: с места, кто за 15 секунд уедет дальше по прямой. Нитро можно!', 'Drag race: from a standstill, whoever gets farthest straight ahead in 15 seconds wins. Nitro allowed!'],
  'ga.drift.note': ['Drift: 1 daqiqa shu shaharda yonlab haydang, ko‘p ochko yig‘gan yutadi.', 'Дрифт: минуту едете боком прямо в городе, побеждает набравший больше очков.', 'Drift: go sideways right in the city for a minute, the most points win.'],
  'ga.show.note': ['Avto-shou: mashinangizni ko‘rsating, hamma eng zo‘riga ovoz beradi.', 'Автошоу: покажите свою машину, все голосуют за лучшую.', 'Car show: show off your car, everybody votes for the best.'],
  'ga.drag.call': ['{0} drag poygaga chaqiryapti!', '{0} зовёт на драг-рейсинг!', '{0} is calling a drag race!'],
  'ga.drift.call': ['{0} drift musobaqasiga chaqiryapti!', '{0} зовёт на дрифт-соревнование!', '{0} is calling a drift contest!'], 'ga.show.call': ['{0} avto-shouga chaqiryapti!', '{0} зовёт на автошоу!', '{0} is calling a car show!'],
  'ga.mine': ['Hammani chaqirdik! Kamida bir kishi qo‘shilsa, boshlaymiz.', 'Всех позвали! Начнём, как только кто-нибудь присоединится.', 'Everybody has been called. We start as soon as somebody joins.'], 'ga.off': ['Hech kim qo‘shilmadi. Keyinroq yana chaqiring!', 'Никто не пришёл. Позовите ещё раз позже!', 'Nobody came. Try again later!'],
  'ga.ready': ['Tayyorlaning… {0}', 'Приготовьтесь… {0}', 'Get ready… {0}'], 'ga.drag': ['Drag', 'Драг', 'Drag race'], 'ga.m': ['{0} m', '{0} м', '{0} m'], 'ga.drift': ['Drift', 'Дрифт', 'Drift'], 'ga.show': ['Eng zo‘r mashina qaysi?', 'Чья машина лучше?', 'Whose car is the best?'],
  'ga.vote': ['Ovoz bering', 'Голосуйте', 'Vote'], 'ga.points': ['{0} ochko', 'очков: {0}', '{0} points'], 'ga.votes': ['{0} ovoz', 'голосов: {0}', '{0} votes'], 'ga.won': ['Siz yutdingiz!', 'Вы победили!', 'You have won!'], 'ga.at': ['{0}-o‘rin', '{0}-е место', 'Place {0}'], 'ga.win': ['G‘olib: {0}', 'Победитель: {0}', 'The winner: {0}'],
  'ga.meet': ['{0} shu yerga chaqiryapti', '{0} зовёт всех к себе', '{0} calls everybody together'], 'ga.meetG': ['Guruh: {0} chaqiryapti', 'Группа: {0} собирает всех', 'Group: {0} calls you together'], 'ga.meet.go': ['Uchrashuvga borish', 'Ехать на встречу', 'Drive to the meeting'], 'ga.meet.at': ['Uchrashuv: {0}', 'Встреча: {0}', 'Meeting: {0}'], 'ga.meet.done': ['Hammani shu yerga chaqirdik', 'Всех позвали сюда', 'Everybody has been called here'],
  'ga.to': ['{0} tomon', 'К игроку {0}', 'To {0}'], 'ga.join': ['{0} shahriga o‘tyapmiz…', 'Едем в город к игроку {0}…', 'Going to the city of {0}…'], 'ga.start': ['Smenani boshlang: do‘stingizning shahriga tushasiz', 'Начните смену: попадёте в город друга', 'Start the shift: you will be in your friend’s city'], 'ga.left': ['Do‘stingiz bu shahardan ketibdi', 'Ваш друг уже уехал из этого города', 'Your friend has left this city'],
  'ga.club': ['Guruhga qo‘shilish', 'К своей группе', 'Join your group'], 'ga.call': ['{0} guruhni chaqiryapti: {1}', '{0} зовёт группу: {1}', '{0} calls the group: {1}'], 'ga.come': ['{0} guruhni yig‘yapti', '{0} собирает группу', '{0} gathers the group'],
  'ga.ask': ['{0} do‘st bo‘lmoqchi. «Do‘stlar» sahifasini oching', '{0} хочет дружить. Откройте страницу «Друзья»', '{0} wants to be your friend. Open the page “Friends”'], 'ga.askG': ['{0} guruhingizga qo‘shilmoqchi', '{0} хочет вступить в вашу группу', '{0} wants to join your group'], 'ga.yes': ['{0} endi do‘stingiz!', '{0} теперь ваш друг!', '{0} is your friend now!'],
  'ga.in': ['Siz «{0}» guruhiga qabul qilindingiz!', 'Вас приняли в группу «{0}»!', 'You are in the group “{0}” now!'], 'ga.new': ['{0} guruhga qo‘shildi', '{0} теперь в группе', '{0} has joined the group'], 'ga.out': ['Siz «{0}» guruhidan chiqarildingiz', 'Вас исключили из группы «{0}»', 'You were sent away from the group “{0}”'], 'ga.role': ['«{0}» guruhida endi adminsiz!', 'Вы теперь админ группы «{0}»!', 'You are an admin of “{0}” now!'],
  'ga.con': ['Kartej', 'Кортеж', 'Convoy'], 'ga.con.new': ['Kartej! Birga hayday bering: qancha uzoq bo‘lsa, shuncha ko‘p pul', 'Кортеж! Держитесь вместе: чем дольше, тем больше денег', 'A convoy! Stay together: the longer, the more money'], 'ga.con.end': ['Kartej tugadi: {0} birga, sizga +{1}', 'Кортеж окончен: {0} вместе, вам +{1}', 'The convoy is over: {0} together, you get +{1}'],
  'ga.baseT': ['Guruh bazasi Toshkentda bo‘ladi', 'База группы бывает только в Ташкенте', 'A group’s base can only be in Tashkent'],
  'ga.base': ['{0} bazasi', 'База {0}', 'Base of {0}'],
});

const mmss = (s: number): string => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
/** A convoy: metres between one car and the next, km/h below which it does not count, so‘m for every half minute, car and minute already driven. */
const CONVOY = { near: 38, slow: 14, pay: 12_000, most: 8, wait: 7, long: 6 };
/** Six notes on the horn: what a group of the third level sounds like. */
export function tune(vol: number, pan = 0): void { [[1, 0.13], [1.26, 0.13], [1.5, 0.13], [2, 0.26], [1.5, 0.13], [2, 0.4]].reduce((at, [p, d]) => { window.setTimeout(() => hornSound(p * 0.8, d, vol, pan), at); return at + d * 1000 + 35; }, 0); }

export class Gather {
  /** the group's own place, how high it stands, and until when (performance.now) it earns double */
  private base: [number, number] | null = null;
  rank = -1;
  private hour = 0;
  private name = '';
  private flag: THREE.Group | null = null;
  /** somebody calls: where to, or into which city; until when it is offered */
  private pin: { x: number; z: number; label: string; till: number } | null = null;
  private way: { room: string; till: number } | null = null;
  /** the friend he is on his way to */
  private seek: { ref: string; name: string; t: number; x: number; z: number; till: number } | null = null;
  // ---- the convoy ----
  private con: { n: number; sec: number; got: number; next: number; lost: number } | null = null;
  private start = 0;
  private chip = h('div', { class: 'hud-con hidden' });
  // ---- the contest ----
  private box = h('div', { class: 'hud-game hidden' });
  private pts = 0;
  private combo = 0;
  private tellT = 0;
  private drawT = 0;
  private voted = 0;
  private paid: Heat | null = null;
  private meetT = 0;

  constructor(private g: Game, private o: Online) {
    g.hud.el.append(this.chip, this.box);
    lend({
      room: '',
      go: (p) => this.visit(p.room ?? '', p.r, p.name),
      call: (k) => this.call(k, true),
      meet: () => this.meet(true),
      base: () => { if (this.g.city.place.id !== 'toshkent') { toast(t('ga.baseT'), 'info', 4000); return null; } const p = this.me; return [Math.round(p.x), Math.round(p.z)]; },
      drive: (x, z, label) => this.drive(x, z, t('ga.base', label)),
    });
  }
  private get me(): { x: number; z: number } { return this.g.foot.active ? this.g.foot : this.g.car; }
  private get free(): boolean { const m = this.g.mode; return m === 'drive' || m === 'foot'; }

  // ---- calling the others --------------------------------------------------------------------------

  call(k: Kind, own = false): void {
    if (!this.o.line.up || this.g.mode === 'menu') { toast(t('cb.city'), 'info', 3000); return; }
    sfx.ok();
    this.o.line.send({ t: 'heat', ...(k === 'race' ? {} : { k }), ...(own ? { g: 1 } : {}) });
  }
  meet(own = false): void {
    if (!this.o.line.up || !this.free) { toast(t('cb.city'), 'info', 3000); return; }
    const now = performance.now();
    if (now < this.meetT) { sfx.bad(); toast(t('cb.no.soon'), 'info', 2600); return; }
    this.meetT = now + 61_000;
    this.o.line.send({ t: 'meet', x: Math.round(this.me.x), z: Math.round(this.me.z), ...(own ? { g: 1 } : {}) });
    sfx.ok();
    if (own) toast(t('ga.meet.done'), 'good', 3000);
  }
  private drive(x: number, z: number, label: string): void {
    const c = this.g.city;
    this.g.jobs.setDetour({ x, z, front: null, label, r: Math.max(14, c.nearestSeg(x, z).d + 9), pin: true });
  }
  /** To a friend: along the streets if he is in this city, or else into his. */
  visit(room: string, ref: string, name: string): void {
    const o = this.o;
    this.seek = { ref, name, t: 0, x: 1e9, z: 1e9, till: performance.now() + 20_000 };
    if (o.line.up && (o.here === room || o.mates.byRef(ref))) return;
    o.enter(room);
    toast(this.g.mode === 'menu' ? t('ga.start') : t('ga.join', name), 'info', 4200);
    if (this.g.mode === 'menu') this.seek.till = performance.now() + 600_000;
  }

  // ---- what the server says ------------------------------------------------------------------------

  heard(m: Down): void {
    const now = performance.now();
    if (m.t === 'own') { this.o.tag = m.g; this.base = this.g.city.place.id === 'toshkent' ? m.base : null; this.rank = m.rank; this.hour = m.hour ? now + m.hour : 0; this.name = m.name; this.raise(); }
    else if (m.t === 'tag') { if (m.id !== this.o.id) return; this.o.tag = m.g; if (m.g) this.raise(); else { this.base = null; this.rank = -1; this.hour = 0; this.raise(); } }
    else if (m.t === 'meet') {
      if (this.g.mode === 'menu') return;
      this.pin = { x: m.x, z: m.z, label: t('ga.meet.at', m.by), till: now + 45_000 };
      sfx.raise(); toast(t(m.g ? 'ga.meetG' : 'ga.meet', m.by), 'info', 5000);
    } else if (m.t === 'club') {
      if (m.k === 'call' || m.k === 'come') {
        // in the same city the contest itself is announced
        if (!m.room || (m.room === this.o.here && this.o.line.up)) return;
        this.way = { room: m.room, till: now + (m.k === 'call' ? 38_000 : 90_000) };
        sfx.raise(); toast(m.k === 'call' ? t('ga.call', m.name, t('cb.k.' + (m.what ?? 'race'))) : t('ga.come', m.name), 'info', 6500);
      } else if (m.k === 'say') { if (this.free) toast(`${m.name}: ${m.text ?? ''}`, 'info', 4200); }
      else { const k = m.k === 'ask' && m.text ? 'askG' : m.k === 'in' && m.text ? 'new' : m.k; if (k === 'yes' || k === 'in' || k === 'role') sfx.fanfare(); else sfx.nav(); toast(t('ga.' + k, m.name), k === 'out' ? 'bad' : 'good', 5200); }
    }
  }
  actions(out: Action[]): void {
    const now = performance.now();
    if (this.pin && now > this.pin.till) this.pin = null;
    if (this.way && now > this.way.till) this.way = null;
    const p = this.pin, w = this.way;
    if (w) out.splice(Math.min(out.length, 2), 0, { id: 'gaway', label: t('ga.club'), cls: 'btn-race', run: () => { this.way = null; sfx.ok(); this.o.enter(w.room); } });
    if (p) out.splice(Math.min(out.length, 2), 0, { id: 'gapin', label: t('ga.meet.go'), cls: 'btn-race', run: () => { this.pin = null; sfx.ok(); this.drive(p.x, p.z, p.label); } });
  }
  blips(out: { x: number; z: number; col: string }[]): void { if (this.base) out.push({ x: this.base[0], z: this.base[1], col: COLOURS[this.o.tag?.[1] ?? 0] }); }

  /** The flag at the group's own place. */
  private raise(): void {
    const g = this.g;
    if (this.flag) { g.world.scene.remove(this.flag); this.flag.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshLambertMaterial; m.map?.dispose(); m.dispose(); } }); this.flag = null; }
    if (!this.base) return;
    const [x, z] = this.base, tag = this.o.tag, f = new THREE.Group(), cv = document.createElement('canvas'), c = cv.getContext('2d')!;
    cv.width = 256; cv.height = 160;
    c.fillStyle = COLOURS[tag?.[1] ?? 0]; c.fillRect(0, 0, 256, 160); c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(0, 0, 256, 22); c.fillRect(0, 138, 256, 22);
    c.fillStyle = '#fff'; c.font = '900 84px Montserrat Variable, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(tag?.[0] ?? this.name.slice(0, 4), 128, 84, 236);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 9, 8), new THREE.MeshLambertMaterial({ color: 0xd8dde2 })), cloth = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.25, 10, 1), new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }));
    pole.position.y = 4.5; cloth.position.set(1.85, 7.7, 0); cloth.name = 'cloth';
    f.add(pole, cloth); f.position.set(x, g.city.heightAt(x, z, 0), z);
    g.world.scene.add(f);
    this.flag = f;
  }

  // ---- every picture -------------------------------------------------------------------------------

  update(dt: number): void {
    const g = this.g, now = performance.now();
    if (this.flag) { const c = this.flag.getObjectByName('cloth') as THREE.Mesh, p = c.geometry.getAttribute('position'); if (Math.hypot(this.flag.position.x - g.car.x, this.flag.position.z - g.car.z) < 160) { for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 1.8; p.setZ(i, Math.sin(now / 210 - x * 1.7) * 0.09 * x); } p.needsUpdate = true; } }
    if (this.seek) this.follow(dt, now);
    this.convoy(dt, now);
    this.contest(dt, now);
  }
  private follow(dt: number, now: number): void {
    const s = this.seek!, o = this.o;
    s.t -= dt;
    if (s.t > 0 || !o.line.up || !this.free) return;
    s.t = 3;
    const m = o.mates.byRef(s.ref);
    if (!m) { if (now > s.till) { this.seek = null; toast(t('ga.left'), 'info', 3600); } return; }
    if (m.far > 1e8) { s.till = Math.max(s.till, now + 5_000); return; }
    if (m.far < 30) { this.seek = null; if (this.g.jobs.detour?.pin) this.g.jobs.setDetour(null); sfx.fanfare(); toast(t('ga.to', m.name) + ' ✓', 'good', 2600); return; }
    // he may have chosen somewhere else to go in the meantime
    if (s.x < 1e8 && this.g.jobs.detour?.label !== t('ga.to', s.name)) { this.seek = null; return; }
    if (Math.hypot(m.x - s.x, m.z - s.z) > 25) { s.x = m.x; s.z = m.z; s.name = m.name; this.drive(m.x, m.z, t('ga.to', m.name)); }
    s.till = now + 20_000;
  }

  /** Cars that follow each other: everybody who can be reached from him, from one car to the next. */
  private linked(): number {
    // a thief and the one after him are no convoy
    if (this.g.taken.ride || this.g.taken.lost) return 1;
    const c = this.g.car, all = this.o.mates.near.filter((m) => m.far < CONVOY.near * CONVOY.most && m.where === WHEEL && m.car.on), seen: { x: number; z: number; vx: number; vz: number }[] = [{ x: c.x, z: c.z, vx: c.wx, vz: c.wz }], left = new Set<Mate>(all);
    for (let i = 0; i < seen.length && seen.length < CONVOY.most; i++) for (const m of left) {
      const a = seen[i], v = m.last!, sp = Math.hypot(v.vx, v.vz), as = Math.hypot(a.vx, a.vz);
      // the same way, more or less: whoever comes towards him is no convoy
      if (Math.hypot(m.car.x - a.x, m.car.z - a.z) > CONVOY.near || sp * 3.6 < CONVOY.slow * 0.6 || (a.vx * v.vx + a.vz * v.vz) / (sp * as || 1) < 0.3) continue;
      left.delete(m); seen.push({ x: m.car.x, z: m.car.z, vx: v.vx, vz: v.vz });
    }
    return seen.length;
  }
  private linkT = 0;
  private n = 1;
  private convoy(dt: number, now: number): void {
    const g = this.g, c = this.con;
    this.linkT -= dt;
    if (this.linkT <= 0) { this.linkT = 0.4; this.n = g.mode === 'drive' && !g.derby && this.o.line.up && g.car.kmh > CONVOY.slow ? this.linked() : 1; }
    if (!c) {
      this.start = this.n > 1 ? this.start + dt : 0;
      if (this.start > 5) { this.con = { n: this.n, sec: 5, got: 0, next: 30, lost: 0 }; this.start = 0; sfx.fanfare(); toast(t('ga.con.new'), 'good', 4600); this.drawT = 0; }
      return;
    }
    // a red light or a bend does not end it
    c.lost = this.n > 1 ? 0 : c.lost + dt;
    if (this.n > 1) { c.n = this.n; c.sec += dt; }
    if (c.sec >= c.next) {
      const sum = Math.round(CONVOY.pay * Math.min(c.n, CONVOY.most) * Math.min(CONVOY.long, 1 + c.sec / 60) * (this.hour > now ? 2 : 1) / 1000) * 1000;
      c.next += 30; c.got += sum;
      g.pay(sum, 'bonus', true); sfx.coin();
    }
    if (c.lost > (g.car.kmh < 5 ? CONVOY.wait * 5 : CONVOY.wait) || g.derby || g.mode === 'menu') {
      this.con = null;
      this.chip.classList.add('hidden');
      if (c.got) toast(t('ga.con.end', mmss(c.sec), som(c.got)), 'good', 5200);
      return;
    }
    const text = `${t('ga.con')} ${c.n} · ${mmss(c.sec)}${c.got ? ' · +' + num(c.got) : ''}${this.hour > now ? ' ×2' : ''}`;
    this.chip.classList.toggle('hidden', !this.free);
    if (this.chip.textContent !== text) this.chip.textContent = text;
  }

  /** where he stood when the drag race began */
  private from: [number, number] | null = null;
  /** The drift contest, the drag race and the car show. */
  private contest(dt: number, now: number): void {
    const o = this.o, r = o.heat, g = this.g, on = !!r && spot(r.k) && r.in.includes(o.id) && r.s !== 'call' && !g.derby;
    this.drawT -= dt;
    if (!on) { if (!this.box.classList.contains('hidden') && r?.s !== 'end') this.box.classList.add('hidden'); if (r?.s !== 'end') { this.pts = 0; this.voted = 0; this.paid = null; } if (r?.s !== 'end' || !spot(r.k) || !r.names?.[o.id]) return; }
    if (r!.k === 'drag') {
      if (r!.s === 'grid') { this.from = null; g.slow = Math.max(g.slow, 0.15); }
      else if (r!.s === 'run' && g.mode === 'drive') {
        this.from ??= [g.car.x, g.car.z];
        this.pts = Math.max(this.pts, Math.hypot(g.car.x - this.from[0], g.car.z - this.from[1]));
        this.tellT -= dt;
        if (this.tellT <= 0) { this.tellT = 0.5; o.line.send({ t: 'lap', d: Math.round(this.pts) }); }
      }
    }
    if (r!.s === 'run' && r!.k === 'drift' && g.mode === 'drive' && !g.blocking) {
      const c = g.car, v = Math.hypot(c.wx, c.wz), side = Math.abs(-c.wx * c.fz + c.wz * c.fx) / (v || 1);
      // the more sideways and the faster, and the longer without a break
      if (v > 6 && side > 0.22 && c.v > 0) { this.combo = Math.min(3, this.combo + dt * 0.55); this.pts += v * side * 14 * (1 + this.combo) * dt; } else this.combo = Math.max(0, this.combo - dt * 1.6);
      this.tellT -= dt;
      if (this.tellT <= 0) { this.tellT = 1; o.line.send({ t: 'lap', d: Math.round(this.pts) }); }
    }
    if (r!.s === 'end' && this.paid !== r) {
      this.paid = r;
      const at = r!.list.findIndex((l) => l[0] === o.id) + 1, prize = r!.list[at - 1]?.[2] ? prizeFor(at, r!.list.length) / 2 : 0;
      if (at === 1 && prize) sfx.fanfare(); else sfx.ok();
      if (prize) g.later(1.2, () => g.pay(prize, 'bonus'));
      window.setTimeout(() => this.box.classList.add('hidden'), 7000);
      this.drawT = 0;
    }
    if (this.drawT <= 0) { this.drawT = 0.3; this.paint(r!, now); }
  }
  private key = '';
  private paint(r: Heat, _now: number): void {
    const o = this.o, left = Math.max(0, Math.ceil(o.left / 1000)), drift = r.k === 'drift' || r.k === 'drag', key = JSON.stringify([r.s, r.list, left, Math.round(this.pts / (r.k === 'drag' ? 1 : 10)), this.voted]);
    this.box.classList.toggle('hidden', !this.free);
    if (key === this.key) return;
    this.key = key;
    const name = (id: number): string => r.names?.[id] ?? o.nameOf(id), many = (n: number): string => t(r.k === 'drag' ? 'ga.m' : drift ? 'ga.points' : 'ga.votes', num(n)), at = r.list.findIndex((l) => l[0] === o.id) + 1;
    clear(this.box);
    if (r.s === 'grid') { this.box.append(h('b', null, t('ga.ready', left)), h('small', null, t(`ga.${r.k}.note`))); return; }
    if (r.s === 'end') { this.box.append(h('b', null, at === 1 ? t('ga.won') : t('ga.win', name(r.list[0]?.[0] ?? 0))), ...r.list.slice(0, 3).map((l, i) => h('span', { class: l[0] === o.id ? 'me' : '' }, ['🥇', '🥈', '🥉'][i], ' ', name(l[0]), h('em', null, many(l[2])))), at > 3 ? h('small', null, t('ga.at', at)) : ''); return; }
    if (drift) { this.box.append(h('b', null, t('ga.' + r.k) + ' · ' + mmss(left)), h('strong', null, many(Math.round(this.pts))), ...r.list.slice(0, 3).map((l, i) => h('span', { class: l[0] === o.id ? 'me' : '' }, String(i + 1) + ' ', name(l[0]), h('em', null, num(l[2]))))); return; }
    this.box.append(h('b', null, t('ga.show') + ' · ' + left), ...r.in.filter((id) => id !== o.id).slice(0, 8).map((id) => { const m = o.mates.list.get(id); return btn([h('span', null, name(id), h('small', null, m?.spec.name ?? '')), this.voted === id ? h('b', null, '✓') : ''], () => { sfx.ok(); this.voted = id; o.line.send({ t: 'lap', d: id }); this.key = ''; this.drawT = 0; }, 'ga-vote' + (this.voted === id ? ' on' : '')); }));
  }

  /** His group's horn, from the third level on. */
  get musical(): boolean { return this.rank >= MAY.horn; }
  dispose(): void { lend(null); this.base = null; this.raise(); this.chip.remove(); this.box.remove(); }
}
