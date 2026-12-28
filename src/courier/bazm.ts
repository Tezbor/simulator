// The evening of a wedding, from inside: walk about in the hall, wish the couple luck, sit down with an aunt who marries
// everybody off, dance until somebody tucks money into the do‘ppi, take the microphone, and meet people who are famous
// in this game only.
import * as THREE from 'three';
import { mulberry32, pick } from '../shared/dom';
import { EMOTES, open, type Emote } from '../shared/emotes';
import { addTable, som, t, tr } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { Music, lengthOf, type SongId } from '../shared/song';
import { persist, save } from '../shared/store';
import { toast } from '../shared/ui';
import { Wheel } from '../shared/wheel';
import { holdIn, randomLook, type PersonLook, type Pose } from '../engine/people';
import { SEAT, type Actor } from '../life/actors';
import { BAZM, seatAt, wedded } from '../life/bazm';
import { LOOKS } from '../life/cast';
import { held } from '../life/held';
import type { Hot, Stage } from '../life/stage';
import { voice } from '../talk/talk';
import { PARTY, TOY } from './config';
import type { Game } from './game';
import { tug } from './minigames';
import { CROWD, Notes, Words, moveOf } from './party';
import { Hall } from './together';
import { guestsOf, meet, showStar, starOf, type Star } from './stars';

addTable({
  'c.bz.wish': ['Tabriklash', 'Поздравить', 'Congratulate them'],
  'c.bz.gift': ['To‘yona berish', 'Подарить деньги', 'Give a gift'],
  'c.bz.gift.no': ['Keyinroq', 'Потом', 'Later'],
  'c.bz.dance': ['Raqsga tushish', 'Танцевать', 'Dance'],
  'c.bz.sing': ['Kuylash', 'Спеть', 'Sing'],
  'c.bz.eat': ['Dasturxonga o‘tirish', 'Сесть за стол', 'Sit down to eat'],
  'c.bz.home': ['Uyga osh so‘rash', 'Попросить плов домой', 'Ask for plov to take home'],
  'c.bz.out': ['Chiqish', 'Выйти', 'Leave'],
  'c.bz.tuck': ['Do‘ppiga pul qistirishdi', 'Вам сунули деньги за танец', 'They tucked money into your do‘ppi'],
  'c.bz.full': ['Qorin to‘ydi. Lekin xola yana solyapti', 'Вы наелись. Но хола подкладывает ещё', 'You’re full. Auntie is already serving more'],
  'c.bz.bye': ['To‘ydan chiqdingiz. Oyoq og‘riydi, ko‘ngil xursand', 'Вы ушли со свадьбы. Ноги гудят, на душе праздник', 'You’ve left the wedding. Sore feet, happy heart'],
  'c.bz.knight': ['Ot', 'Конь', 'The knight'], 'c.bz.bishop': ['Fil', 'Слон', 'The bishop'], 'c.bz.rook': ['Ruh', 'Ладья', 'The rook'],
  'c.bz.left': ['Chap burchakka', 'В левый угол', 'Left corner'], 'c.bz.mid': ['O‘rtaga', 'По центру', 'Down the middle'], 'c.bz.right': ['O‘ng burchakka', 'В правый угол', 'Right corner'],
  'c.bz.arm': ['Qo‘l kurashi', 'Армрестлинг', 'Arm wrestling'], 'c.bz.arm.how': ['Tez-tez bosing!', 'Нажимайте быстро!', 'Tap as fast as you can!'], 'c.bz.arm.go': ['Bos!', 'Жми!', 'Push!'],
});

const PI = Math.PI;
/** Where each of the famous stands or sits, and what for. */
const PLACE: Record<string, { x: number; z: number; h: number; pose: Pose; at: [number, number]; lift?: number; hand?: Parameters<typeof held>[0] }> = {
  shaxmat: { x: -4.75, z: 2.0, h: 1.1, pose: 'fold', at: [-3.7, 2.4], hand: 'board' },
  futbol: { x: 11.0, z: 1.4, h: -PI / 2, pose: 'guard', at: [8.35, 1.5] },
  bloger: { x: 4.5, z: 1.55, h: -2.4, pose: 'film', at: [3.6, 2.3] },
  polvon: { x: -4.2, z: -4.9, h: 0.7, pose: 'hips', at: [-3.4, -4.1] },
  xonanda: { x: 3.3, z: -6.95, h: 0, pose: 'dance', at: [2.6, -4.95], lift: BAZM.up },
  sabohat: { x: 4.8, z: 5.0, h: -1.2, pose: 'hips', at: [3.8, 4.5] },
};

/** An evening in hall `hall`. Resolves when the guest has left, false when the shift was over before that. */
export async function bazm(g: Game, hall: number, back: 'drive' | 'foot'): Promise<boolean> {
  const few = g.quality === 'low', day = save().courier.shifts, rnd = mulberry32(77 + day * 13 + hall * 7);
  wedded(hall);
  const s = g.openStage('bazm'), day1 = g.party.seen;
  const guest = (female = rnd() < 0.5): PersonLook => randomLook(rnd, { female, age: rnd() < 0.22 ? 'elder' : 'adult' });
  const up = BAZM.up;
  // the young couple, the singer and the man at the keys
  const kuyov = s.add('kuyov', LOOKS.kuyov, -0.44, -7.64, 0, 'sit', up + SEAT), kelin = s.add('kelin', LOOKS.kelin, 0.44, -7.64, 0, 'sit', up + SEAT);
  kuyov.shot = [0.55, 1.95, -5.0, -0.36, 1.5, -7.64, 1.25]; kelin.shot = [-0.45, 1.95, -5.0, 0.36, 1.5, -7.64, 1.25];
  veil(kelin);
  s.add('', { ...LOOKS.pm1, shirt: 0x1d1f26, real: { years: 36, face: 9, wear: 'shirt', cut: 'side' } }, 4.76, -8.36, -0.5, 'stir', up);
  const stars = guestsOf(day, hall), host: Star | undefined = stars.find((q) => q.id === 'xonanda'), folk: Actor[] = [];
  const singer = s.add(host ? 'xonanda' : 'hofiz', host ? LOOKS.xonanda : LOOKS.hofiz, 3.3, -6.95, 0, 'dance', up);
  singer.p.move = 'sing';
  // at the tables
  const seats: [number, number][] = [[2, 2], [0, 1], [0, 3], [0, 4], [1, 5], [1, 3], [1, 2], [3, 3], [3, 4], [3, 5], [4, 3], [4, 2], [5, 4], [5, 3], [8, 1], [9, 5], [10, 1], [11, 4]];
  let xola!: Actor;
  for (const [n, i] of few ? seats.slice(0, 9) : seats) {
    const q = seatAt(n, i), a = s.add(n === 2 ? 'xola' : '', n === 2 ? LOOKS.xola : guest(), q.x, q.z, q.h, 'dine', SEAT);
    if (n === 2) xola = a; else holdIn(a.p, 'R', held('spoon'));
  }
  // round the floor
  const ring: Actor[] = [];
  const looks: [string, PersonLook][] = [['pm2', LOOKS.pm2], ['pf2', LOOKS.pf2], ['', guest(false)], ['', guest(true)], ['', guest(false)], ['', guest(true)]];
  looks.slice(0, few ? 4 : 6).forEach(([who, look], i, all) => {
    const a = 0.5 + (i / all.length) * PI * 2, x = Math.sin(a) * 2.35, z = -2.35 + Math.cos(a) * 1.75, d = s.add(who, look, x, z, Math.atan2(-x, -2.35 - z), 'dance');
    d.p.move = CROWD[(i + day) % 3]; ring.push(d);
  });
  // whoever serves, and whoever receives the presents
  const boy = s.add('xizmatchi', LOOKS.xizmatchi, -3.3, 6.2, 1.8, 'idle'), mezbon = s.add('mezbon', LOOKS.mezbon, 3.9, 5.75, -2.2, 'heart');
  for (const q of stars) {
    const p = PLACE[q.id];
    if (q.id === 'xonanda') { folk.push(singer); continue; }
    const a = s.add(q.id, LOOKS[q.id], p.x, p.z, p.h, p.pose, p.lift);
    if (p.hand) holdIn(a.p, 'R', held(p.hand));
    folk.push(a);
  }
  const me = s.add('me', g.me, 0, 7.4, PI);
  // everybody else in the city who is at this wedding
  const all = (g.hall = new Hall(g, s, me, hall, () => [...ring, boy]));
  const leave = (): void => { if (g.hall === all) g.hall = null; all.dispose(); };

  // ---- music, and everybody in time with it
  let music = new Music('tanovar', 'me', 0.3), song: { w: Words; who: Actor } | null = null, show = 0, noise = 2;
  const notes = new Notes(s.scene, 60);
  const play = (id: string, by = 'me'): Music => { song?.w.remove(); song = null; music.stop(); music = new Music(id, by, 0.34); return music; };
  s.kit.moving.push((_t, dt) => {
    const sec = music.tick(dt);
    for (const a of s.actors) if (a.pose === 'dance') a.p.beat = music.beat;
    music.set(g.blocking ? 0 : s.talk.on && !show ? 0.09 : 0.34);
    song?.w.at(sec, song.who.p, s.talk.on && song.who !== me);
    notes.update(dt);
    if ((noise -= dt) <= 0) { noise = 1.2 + Math.random() * 2; if (!show) sfx.plates(); }
  });
  /** the camera goes slowly to and fro before whoever has the floor */
  const turn = (who: Actor, r: number, high = 1.7): void => { let c = 0; s.eyes = (dt) => { c += dt; const a = 0.1 + 0.55 * Math.sin(c * 0.3), k = s.camera.aspect < 0.95 ? 1.12 : 1; s.zoom(1); s.camera.position.set(who.x + Math.sin(a) * r * k, high + who.lift, who.z + Math.cos(a) * r * k); s.camera.lookAt(who.x, 1.02 + who.lift, who.z); }; };
  const straight = (): void => { s.eyes = null; s.whole(); };
  /** They clap, and make room so that nobody stands before the camera: half a circle behind the dancer, two rows beside the platform. */
  const spots = ring.map((d) => ({ x: d.x, z: d.z }));
  const cheer = (on: '' | 'here' | 'floor' | 'stage'): void => {
    ring.forEach((d, i) => {
      d.p.move = on ? (i % 3 === 2 ? 'zor' : 'qarsak') : CROWD[(i + day) % 3];
      const m = on ? me : { x: 0, z: -2.35 }, a = 1.45 + (i / (ring.length - 1)) * (PI * 2 - 2.9), row = i >> 1, side = i % 2 ? 1 : -1;
      if (on === 'here') { d.face(m.x, m.z); return; }
      d.pose = 'idle';
      void d.walk(on === 'floor' ? { x: Math.sin(a) * 2.45, z: -2.35 + Math.cos(a) * 1.8 } : on ? { x: me.x + side * (2.3 + row * 0.8), z: -4.7 + row * 0.6 } : spots[i], 2.6)
        .then(() => { if (s.gone || d.walking) return; d.face(m.x, m.z); d.pose = 'dance'; });
    });
  };

  /** Up to a quarter of a minute in the middle, or until one has had enough. */
  const dance = async (e: Emote, there = true): Promise<void> => {
    if (there) await me.walk({ x: 0, z: -2.2 }, 2.2);
    if (s.gone) return;
    me.face(me.x * 0.8, 6); show = 1; play(e.id);
    me.p.move = moveOf(e); me.pose = 'dance'; cheer(there ? 'floor' : 'here'); turn(me, 3.6);
    s.kit.moving.push(rain);
    const enough = Promise.race([s.talk.choose([t('c.pt.stop')]), s.wait(e.kind === 'dance' ? 15 : 8)]);
    void s.wait(2.6).then(() => { if (show && !s.gone) void voice('wd.2', { p: s.cast.pf2?.p, volume: 0.9 }); });
    await enough;
    s.talk.hide();
    me.pose = 'idle'; show = 0; cheer('');
    straight();
  };
  const rain = (_t: number, dt: number): void => { if (show && me.pose === 'dance' && me.p.move === 'pul' && Math.random() < dt * 8) notes.throw(me.x, 1.8, me.z, me.heading); };
  const sing = async (id: SongId): Promise<void> => {
    await me.walk([{ x: 1.0, z: -5.1 }], 2.4);
    if (s.gone) return;
    // on the platform, in front of everybody
    me.x = 1.3; me.z = -6.2; me.lift = up; me.face(1.0, 0, true); show = 1;
    singer.p.move = 'qarsak';
    play(id); song = { w: new Words(g.el, id), who: me };
    me.p.move = 'sing'; me.pose = 'dance'; holdIn(me.p, 'R', held('mic')); cheer('stage'); turn(me, 3.3, 1.75);
    await Promise.race([s.talk.choose([t('c.pt.stop')]), s.wait(lengthOf(id) + 0.3)]);
    s.talk.hide(); (song as { w: Words } | null)?.w.remove(); song = null;
    show = 0; me.pose = 'idle'; holdIn(me.p, 'R', null); singer.p.move = 'sing';
    if (s.gone) return;
    sfx.ok(); play('davra'); cheer('');
    me.lift = 0; me.x = 1.6; me.z = -4.9;
    straight();
  };
  const reward = async (): Promise<void> => {
    if (day1.has('tuck')) return;
    day1.add('tuck');
    const a = s.cast.pm2;
    if (!a) return;
    a.pose = 'idle'; await a.walk({ x: me.x + 0.75, z: me.z + 0.35 }, 2.4); a.face(me.x, me.z); me.face(a.x, a.z);
    a.pose = 'give'; holdIn(a.p, 'R', held('note')); s.two('me', 'pm2', 1, 0.3);
    await s.hold('wd.3');
    holdIn(a.p, 'R', null); a.pose = 'dance'; g.pay(PARTY.tuck, 'tips', true); sfx.coin();
    toast(`${t('c.bz.tuck')} · +${som(PARTY.tuck)}`, 'money', 3200);
    void a.walk({ x: 1.9, z: -3.2 }, 1.6).then(() => a.face(0, -2.35));
    s.talk.hide(); s.whole();
  };
  const choose = (list: Emote[]): Promise<Emote | null> => new Promise((r) => { let got: Emote | null = null; const w = new Wheel(g.el, list, (e) => { got = e; r(e); }, () => { if (!got) window.setTimeout(() => r(got), 0); }); s.kit.moving.push(() => { if (s.gone) w.close(); }); });

  // ---- what there is to do
  const did = new Set<string>();
  /** the wheel, and then the dance: on the floor, or right where he stands */
  const wheelOf = async (there: boolean): Promise<void> => {
    s.offer([]);
    const e = await choose(EMOTES.filter((q) => q.kind === 'dance' || q.id === 'pul' || q.id === 'qarsak'));
    if (e && !s.gone) { await dance(e, there); if (!s.gone) await reward(); if (!s.gone) play('davra'); }
    again();
  };
  g.el.classList.add('can-dance');
  g.danceHere = () => { if (s.free && !s.talk.on && !show && !g.blocking) void wheelOf(Math.abs(me.x) < BAZM.floor.x && me.z < 2.2); };
  const again = (): void => { if (!s.gone && !left) { s.talk.hide(); g.calm(); s.roam(list(), false, () => out(true)); s.whole(); } };
  const once = (id: string, f: () => Promise<void>): (() => Promise<void>) => async () => { did.add(id); s.offer([]); await f(); again(); };
  let left = false, out: (ok: boolean) => void = () => undefined;

  const wish = once('wish', async () => {
    me.face(0, -7.6, true);
    me.shot = [-1.5, 2.1, -6.6, me.x, 1.45, me.z, 1.15];
    me.pose = 'heart';
    await s.say('wb.1');
    me.pose = 'idle';
    await s.say('wb.2');
    const n = await s.pick('wb.a1', 'wb.b1', 'wb.c1');
    if (n === 0) { me.pose = 'give'; holdIn(me.p, 'R', held('bag')); await s.wait(0.6); me.pose = 'idle'; holdIn(me.p, 'R', null); }
    await s.say(['wb.a2', 'wb.b2', 'wb.c2'][n]);
    me.shot = null;
    if (n < 2) g.kind();
  });
  const gift = once('gift', async () => {
    mezbon.face(me.x, me.z); mezbon.shot = [1.2, 1.7, 6.9, 3.9, 1.5, 5.75, 1.2];
    s.two('me', 'mezbon', -1, 0.4);
    const can = TOY.gift.filter((n) => g.repair.can(n)), n = g.hasty ? 99 : await s.talk.choose([...can.map(som), t('c.bz.gift.no')]);
    s.talk.hide();
    if (n >= can.length || g.hasty) { did.delete('gift'); return; }
    day1.add('gift');
    me.pose = 'give'; holdIn(me.p, 'R', held('cash')); await s.wait(0.8); holdIn(me.p, 'R', null); me.pose = 'idle';
    g.pay(-can[n], 'other'); sfx.paper(); toast(`${t('c.ty.gift')} · ${som(can[n])}`, 'money', 2600);
    if (can[n] === TOY.gift[1]) { mezbon.pose = 'give'; holdIn(mezbon.p, 'R', held('bag')); }
    await s.say(can[n] === TOY.gift[1] ? 'ty.e2' : 'ty.d2');
    holdIn(mezbon.p, 'R', null); mezbon.pose = 'heart';
    if (can[n] === TOY.gift[1]) { day1.add('home'); g.rest(TOY.home); }
    g.kind();
  });
  const eat = once('eat', async () => {
    const q = seatAt(2, 3);
    me.x = q.x; me.z = q.z; me.heading = q.h; me.lift = SEAT; me.pose = 'dine'; me.face(q.x + Math.sin(q.h), q.z + Math.cos(q.h), true); holdIn(me.p, 'R', held('spoon'));
    me.shot = [-7.75, 1.62, 1.45, q.x, 1.13, q.z, 1.2]; xola.shot = [-5.25, 1.62, 1.45, xola.x, 1.13, xola.z, 1.2];
    s.cut(-6.0, 2.2, 3.0, -6.5, 0.95, -0.6, 1.1);
    sfx.plates();
    await s.wait(1.6);
    await s.say('wx.1');
    const n = await s.pick('wx.a1', 'wx.b1', 'wx.c1');
    await s.say(['wx.a2', 'wx.b2', 'wx.c2'][n]);
    s.talk.hide(); s.cut(-6.0, 2.2, 3.0, -6.5, 0.95, -0.6, 1.1);
    await s.wait(1.4);
    if (!day1.has('eat')) { day1.add('eat'); g.rest(TOY.rest); toast(t('c.bz.full'), 'good', 3000); }
    holdIn(me.p, 'R', null); me.lift = 0; me.pose = 'idle'; me.shot = null; me.x = -4.6; me.z = 0.4; me.face(0, 0.4, true);
  });
  const home = once('home', async () => {
    boy.face(me.x, me.z);
    await s.say('ww.1');
    boy.pose = 'give'; holdIn(boy.p, 'R', held('bag'));
    await s.say('ww.2');
    holdIn(boy.p, 'R', null); boy.pose = 'idle'; day1.add('home'); g.rest(TOY.home); sfx.ok();
  });
  const talkTo = (st: Star, a: Actor): (() => Promise<void>) => async () => {
    s.offer([]);
    did.add(st.id);
    const p = PLACE[st.id], say = s.say.bind(s), ask = s.pick.bind(s);
    if (st.id !== 'xonanda' && st.id !== 'futbol') { a.pose = 'idle'; a.face(me.x, me.z); }
    me.face(a.x, a.z);
    if (st.id === 'shaxmat') {
      await say('ch.1');
      if ((await ask('ch.a1', 'ch.b1')) === 1) await say('ch.b2');
      else {
        await say('ch.a2');
        const right = (await s.talk.choose([t('c.bz.bishop'), t('c.bz.knight'), t('c.bz.rook')])) === 1;
        if (right) { sfx.ok(); g.kind(); } else sfx.bad();
        await say(right ? 'ch.a3' : 'ch.a4');
      }
    } else if (st.id === 'futbol') {
      a.shot = [me.x + 0.4, 1.75, me.z + 0.9, a.x, 1.55, a.z, 1.15];
      await say('fu.1');
      if ((await ask('fu.a1', 'fu.b1')) === 1) await say('fu.b2');
      else {
        const n = await s.talk.choose([t('c.bz.left'), t('c.bz.mid'), t('c.bz.right')]), jump = Math.floor(Math.random() * 3), goal = n !== jump;
        s.talk.hide();
        await kick(s, me, a, n - 1, jump - 1);
        if (goal) { sfx.fanfare(); g.kind(); } else sfx.bad();
        a.pose = goal ? 'ask' : 'cheer';
        await say(goal ? 'fu.a2' : 'fu.a3');
      }
      a.shot = null;
    } else if (st.id === 'bloger') {
      await say('bl.1');
      const bad = (await ask('bl.a1', 'bl.b1')) === 1;
      await say(bad ? 'bl.b2' : 'bl.a2');
      if (bad) {
        // here he comes
        const cook = s.add('oshpaz', LOOKS.oshpaz, 11.2, 4.7, -PI / 2, 'idle');
        holdIn(cook.p, 'R', held('ladle')); s.talk.hide(); s.cut(1.2, 2.3, 6.4, 5.6, 1.0, 3.2, 1);
        void cook.walk([{ x: 5.0, z: 4.75 }, { x: me.x + 1.3, z: me.z + 0.5 }], 4.2).then(() => { cook.pose = 'angry'; cook.face(me.x, me.z); });
        await s.wait(1.2); await me.walk([{ x: 0.4, z: 3.6 }, { x: -1.6, z: 6.4 }], 4.4); await s.wait(0.6);
        void cook.walk([{ x: 5.0, z: 4.75 }, { x: 11.2, z: 4.7 }], 1.8).then(() => s.drop(cook));
      } else g.kind();
    } else if (st.id === 'polvon') {
      await say('bx.1');
      const n = await ask('bx.a1', 'bx.b1');
      if (n === 1) a.pose = 'give';
      await say(n ? 'bx.b2' : 'bx.a2');
      if (n) g.kind();
    } else if (st.id === 'xonanda') {
      me.shot = [4.2, 2.1, -6.2, me.x, 1.5, me.z, 1.1]; a.shot = [me.x - 0.5, 1.75, me.z + 1.1, a.x, 1.95, a.z, 1.2];
      await say('xo.1');
      const n = await ask('xo.a1', 'xo.b1');
      await say(n ? 'xo.b2' : 'xo.a2');
      me.shot = a.shot = null; s.talk.hide();
      if (n === 0 && !s.gone) { await sing('eshik'); await reward(); }
    } else {
      await say('sb.1');
      if ((await ask('sb.a1', 'sb.b1')) === 1) await say('sb.b2');
      else {
        s.talk.hide(); a.pose = me.pose = 'shake'; s.two('me', 'sabohat', 1, 0);
        const won = await tug(g, t('c.bz.arm'), t('c.bz.arm.how'), t('c.bz.arm.go'));
        a.pose = me.pose = 'idle';
        if (won) { sfx.fanfare(); g.kind(); } else g.rest(10);
        await say(won ? 'sb.a2' : 'sb.a3');
      }
    }
    if (s.gone) return;
    s.talk.hide();
    // a picture together, and a card for the album
    if (meet(st.id)) { g.prog.check(); if (starOf(st.id)) { sfx.shutter(); await showStar(g, st); } }
    if (st.id !== 'xonanda') { a.pose = p.pose; a.eye = null; a.face(p.x + Math.sin(p.h), p.z + Math.cos(p.h)); }
    again();
  };
  const songs = EMOTES.filter((e) => e.song);

  const list = (): Hot[] => {
    const l: Hot[] = [{ x: 0, z: 8.3, y: 2.5, at: { x: 0, z: 7.3 }, label: t('c.bz.out'), main: true, run: () => { left = true; out(true); } }];
    if (!did.has('wish')) l.push({ x: 0, z: -7.2, y: 2.5, at: { x: 0, z: -4.75 }, label: t('c.bz.wish'), run: wish });
    if (!did.has('gift') && !day1.has('gift')) l.push({ x: 3.5, z: 6.6, y: 1.75, at: { x: 2.5, z: 6.1 }, label: t('c.bz.gift'), run: gift });
    if (!did.has('eat')) l.push({ x: -6.5, z: -0.2, y: 1.85, at: { x: -4.7, z: -0.2 }, label: t('c.bz.eat'), run: eat });
    if (!did.has('home') && !day1.has('home')) l.push({ x: -3.3, z: 6.2, y: 2.05, at: { x: -2.3, z: 6.0 }, label: t('c.bz.home'), run: home });
    l.push({ x: 0, z: -2.3, y: 0.9, at: { x: 0, z: 1.0 }, label: t('c.bz.dance'), run: async () => {
      s.offer([]);
      if (!did.has('dance')) { did.add('dance'); await s.hold('wd.1'); s.talk.hide(); }
      if (!s.gone) await wheelOf(true);
    } });
    l.push({ x: 3.0, z: -6.4, y: 2.45, at: { x: 2.4, z: -4.8 }, label: t('c.bz.sing'), run: async () => {
      s.offer([]);
      const can = songs.filter(open), n = can.length > 1 ? await s.talk.choose(can.map((e) => tr(e.name))) : 0;
      s.talk.hide();
      await sing(can[n].song as SongId);
      if (!s.gone) await reward();
      again();
    } });
    stars.forEach((st, i) => { const p = PLACE[st.id]; if (!did.has(st.id)) l.push({ x: p.x, z: p.z, y: (p.lift ?? 0) + 2.05, at: { x: p.at[0], z: p.at[1] }, label: '★ ' + tr(st.name), run: talkTo(st, folk[i]) }); });
    return l;
  };
  s.settle();
  // the boy with the dishes
  void (async () => {
    const w = s.add('', { ...LOOKS.xizmatchi, hair: 0x2a1c12, real: { years: 23, face: 3, wear: 'shirt', cut: 'side' } }, 5.0, 7.2, PI);
    holdIn(w.p, 'R', held('bowl'));
    const stops: [number, number][] = [[4.75, -0.2], [4.75, -3.6], [4.75, 3.2]];
    for (let i = 0; !s.gone && i < 400; i++) { const [x, z] = pick(stops); await w.walk({ x: x + 0.05, z }, 1.5, 'give'); w.face(6.5, z); w.pose = 'give'; await s.wait(1.6 + Math.random() * 2); await w.walk({ x: 8.25, z: 1.5 }, 1.6); await s.wait(1); }
  })();
  // a famous singer opens the evening with a verse of her own
  if (host) {
    const hers = play('eshik', 'xonanda');
    song = { w: new Words(g.el, 'eshik', true), who: singer };
    void s.wait(lengthOf('eshik') + 0.4).then(() => { if (music === hers && !s.gone) play('tanovar'); });
  }
  me.x = 0; me.z = 8.2;
  void me.walk({ x: 0, z: 5.6 }, 1.6);
  s.whole();
  await s.wait(1.6);
  const ok = await new Promise<boolean>((r) => { out = r; s.kit.moving.push(() => { if (s.gone) r(false); }); if (!s.gone) again(); else r(false); });
  sfx.door();
  music.stop();
  (song as { w: Words } | null)?.w.remove(); song = null;
  g.danceHere = null; g.el.classList.remove('can-dance');
  if (!ok || s.gone) { leave(); notes.dispose(); return false; }
  s.free = false; s.offer([]);
  void me.walk({ x: 0, z: 8.4 }, 1.8);
  g.curtain(1.4);
  await s.wait(0.6);
  leave();
  notes.dispose();
  if (s.gone) return false;
  g.closeStage(back);
  toast(t('c.bz.bye'), 'good', 3600);
  persist();
  return true;
}

/** A light veil from the crown down the back; it goes with the head. */
export function veil(a: Actor): void {
  const line = [[0.001, 0.262], [0.05, 0.257], [0.09, 0.232], [0.118, 0.18], [0.128, 0.1], [0.138, 0.0], [0.165, -0.12], [0.205, -0.27], [0.235, -0.44]].map(([r, y]) => new THREE.Vector2(r, y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(line, 26, PI * 0.42, PI * 1.16), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.58, side: THREE.DoubleSide, roughness: 0.95, depthWrite: false }));
  m.position.set(0, 0, 0.012);
  a.p.bones[2].add(m);
}
/** The penalty: a ball along the carpet, and the defender who goes left, right or nowhere. */
async function kick(s: Stage, me: Actor, a: Actor, to: number, jump: number): Promise<void> {
  const ball = held('ball'), x0 = me.x + 0.6, z0 = me.z, x1 = a.x - 0.35, z1 = a.z + to * 1.15, home = { x: a.x, z: a.z };
  ball.position.set(x0, 0.42, z0); s.scene.add(ball);
  s.cut(me.x - 2.2, 1.85, me.z + 0.7, a.x, 0.95, a.z, 1.05);
  me.pose = 'kick'; await s.wait(0.32);
  sfx.step();
  let k = 0;
  const fly = (_t: number, dt: number): void => { k = Math.min(1, k + dt / 0.55); ball.position.set(x0 + (x1 - x0) * k, 0.42 + Math.sin(k * PI) * 0.5, z0 + (z1 - z0) * k); ball.rotation.z -= dt * 14; };
  s.kit.moving.push(fly);
  if (jump) void a.walk({ x: home.x, z: home.z + jump * 0.95 }, 4.2).then(() => a.face(me.x, me.z));
  await s.wait(0.6);
  me.pose = 'idle';
  await s.wait(0.5);
  s.kit.moving.splice(s.kit.moving.indexOf(fly), 1);
  s.scene.remove(ball);
  a.x = home.x; a.z = home.z; a.arrive(); a.x = home.x; a.z = home.z; a.face(me.x, me.z);
}
