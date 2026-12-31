// Shops one can walk into: the supermarket with its shoppers, tills and guard, and the bakery café where people sit.
import { mulberry32, pick } from '../shared/dom';
import { addTable, num, som, t, tr } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { holdIn, randomLook, type PersonLook } from '../engine/people';
import { SEAT, type Actor } from '../life/actors';
import { LOOKS } from '../life/cast';
import { held } from '../life/held';
import { Kit } from '../life/kit';
import { BAYS, COUNTER, TABLES, TILL, bakery, market, seatOf, trolley, type Ware } from '../life/market';
import type { Hot, Stage } from '../life/stage';
import { LINES, NAMES } from '../talk/all';
import { SHOP_LINES, SHOP_NAMES } from '../talk/lines.shops';
import type { Poi } from './city';
import type { Game } from './game';

const PI = Math.PI;
type Tr = [string, string, string];
Object.assign(LINES, SHOP_LINES); Object.assign(NAMES, SHOP_NAMES);
addTable(Object.fromEntries(Object.entries(SHOP_NAMES).map(([k, n]) => ['who.' + k, n])));
addTable(Object.fromEntries(Object.entries(SHOP_LINES).map(([k, l]) => ['v.' + k, [l[1], l[2], l[3]] as Tr])));
addTable({
  'im.out': ['Chiqish', 'Выйти', 'Leave'], 'im.pay': ['To‘lash · {0}', 'Оплатить · {0}', 'Pay · {0}'], 'im.basket': ['Savatda: {0} ta · {1}', 'В корзине: {0} · {1}', 'In the basket: {0} · {1}'],
  'im.help': ['Yordam bering', 'Помочь', 'Help her'], 'im.eaten': ['Sumkada {0} ta narsa. Kuch qaytdi!', 'В сумке покупок: {0}. Силы вернулись!', '{0} things in the bag. Your strength is back!'],
  'im.stolen': ['To‘lamay chiqib ketdingiz! Militsiya chaqirildi', 'Вы ушли, не заплатив! Вызвали милицию', 'You left without paying! The police have been called'], 'c.v.theft': ['Do‘kondan o‘g‘irlik', 'Кража в магазине', 'Shoplifting'],
  'im.w.drinks': ['Kola va suv', 'Кола и вода', 'Cola and water'], 'im.w.milk': ['Qatiq va sut', 'Кефир и молоко', 'Yoghurt and milk'], 'im.w.sweets': ['Shokolad', 'Шоколад', 'Chocolate'], 'im.w.tea': ['Ko‘k choy', 'Зелёный чай', 'Green tea'],
  'im.w.fruit': ['Meva', 'Фрукты', 'Fruit'], 'im.w.bread': ['Issiq non', 'Горячая лепёшка', 'Warm bread'], 'im.w.home': ['Uyga sovg‘a', 'Подарок домой', 'A present for home'], 'im.w.toys': ['O‘yinchoq', 'Игрушка', 'A toy'],
  'cf.menu': ['Nima olasiz?', 'Что будете?', 'What would you like?'], 'cf.order': ['Buyurtma berish', 'Сделать заказ', 'Order'], 'cf.sit': ['O‘tirish', 'Сесть', 'Sit down'], 'cf.join': ['Suhbatlashish', 'Подсесть', 'Join them'], 'cf.up': ['Turish', 'Встать', 'Get up'],
  'cf.m0': ['Napoleon va choy · {0}', '«Наполеон» и чай · {0}', 'Napoleon cake and tea · {0}'], 'cf.m1': ['Kofe va ekler · {0}', 'Кофе и эклер · {0}', 'Coffee and an éclair · {0}'], 'cf.m2': ['Uyga katta tort · {0}', 'Большой торт домой · {0}', 'A big cake for home · {0}'], 'cf.no': ['Keyinroq', 'Позже', 'Later'],
  'cf.cake': ['Tort uyga jo‘natildi. Onam xursand!', 'Торт отправлен домой. Мама рада!', 'The cake is on its way home. Mum is happy!'], 'cf.first': ['Avval biror narsa oling', 'Сначала закажите что-нибудь', 'Order something first'],
});
const PRICE: Record<Ware, number> = { drinks: 14_000, milk: 16_000, sweets: 24_000, tea: 32_000, fruit: 28_000, bread: 6_000, home: 120_000, toys: 95_000 };
/** how much strength it gives back; presents go home */
const FEEDS: Record<Ware, number> = { drinks: 9, milk: 10, sweets: 9, tea: 5, fruit: 14, bread: 13, home: 0, toys: 0 };
const MENU = [33_000, 24_000, 240_000], TIP = 20_000;

/** Goes in, waits until the player has had enough, and brings him back to where he stood. */
async function enter(g: Game, set: typeof market, run: (s: Stage, me: Actor, leave: () => void) => Hot[], at: { x: number; z: number; to: number }): Promise<Stage | null> {
  const back = g.mode;
  sfx.door();
  g.curtain(1.3);
  await g.wait(0.55);
  if (g.mode !== back) return null;
  const s = g.openStage(set), me = s.add('me', g.me, at.x, at.z, PI);
  let out: () => void = () => undefined;
  const gone = new Promise<void>((r) => { out = r; s.kit.moving.push(() => { if (s.gone) r(); }); });
  const hots = run(s, me, out);
  s.settle();
  void me.walk({ x: at.x, z: at.to }, 1.8);
  s.whole();
  await s.wait(0.9);
  if (!s.gone) s.roam(hots, false, () => out());
  await gone;
  if (s.gone) return null;
  s.free = false; s.offer([]);
  s.talk.hide();
  sfx.door();
  g.curtain(1.3);
  await s.wait(0.5);
  if (s.gone) return null;
  g.closeStage(back);
  return s;
}
const uniform = (look: PersonLook, shirt: number): PersonLook => ({ ...look, shirt });

export async function supermarket(g: Game, p: Poi): Promise<void> {
  const rnd = mulberry32(p.id * 31 + Math.floor(g.clock)), few = g.quality === 'low', basket: Ware[] = [];
  let paid = false, helped = false, ran = false;
  const sum = (): number => basket.reduce((a, w) => a + PRICE[w], 0);
  const s = await enter(g, market, (st, me, leave) => {
    const clerk = st.add('kassir', uniform(LOOKS.bank, 0x1b8a4b), TILL.clerk.x, TILL.clerk.z, -PI / 2, 'idle'), guard = st.add('qorovul', uniform({ ...LOOKS.pm1, real: { years: 48, face: 13, wear: 'shirt', cut: 'crop', gear: ['cap'] } }, 0x20242c), 0.9, 6.7, PI, 'fold');
    clerk.shot = [1.5, 1.7, 5.3, 3.62, 1.5, 4.35, 1.3];
    st.add('', uniform(randomLook(rnd, { female: true, age: 'adult' }), 0x1b8a4b), 6.32, 4.35, -PI / 2, 'idle');
    const lady = st.add('xaridor', LOOKS.zulfiya ?? randomLook(rnd, { female: true, age: 'elder' }), -2.95, -5.6, PI / 2, 'ask');
    lady.shot = [-3.6, 1.7, -4.2, -2.95, 1.4, -5.6, 1.2];
    // the queue at the other till
    for (let i = 0; i < (few ? 1 : 3); i++) { const q = st.add('', randomLook(rnd, { age: 'adult' }), 4.72, 4.3 - i * 0.85, i ? 0 : PI / 2, i === 1 ? 'phone' : 'idle'); if (i !== 1) holdIn(q.p, 'R', held('bag')); }
    // those who shop: from shelf to shelf, some with a trolley, one with a child
    const spots = BAYS.map((b) => ({ b, by: null as Actor | null }));
    const shop = async (a: Actor, cart: boolean, n: number): Promise<void> => {
      for (; !st.gone; ) {
        const free = spots.filter((q) => !q.by), to = free[Math.floor(rnd() * free.length)];
        if (!to) { await st.wait(1); continue; }
        to.by = a;
        const goal = { x: to.b.at.x + (n % 2 ? 0.42 : -0.42) * (Math.abs(to.b.x - to.b.at.x) < 0.1 ? 1 : 0), z: to.b.at.z + (n % 3 - 1) * 0.5 };
        await a.walk(st.layout.way!(a, goal), 0.95 + rnd() * 0.4, cart ? 'give' : 'idle');
        if (st.gone) return;
        a.face(to.b.x, to.b.z === to.b.at.z ? goal.z : to.b.z);
        await st.wait(0.8); if (!cart) a.pose = 'ask';
        await st.wait(1.6 + rnd() * 3.5); a.pose = rnd() < 0.25 && !cart ? 'phone' : cart ? 'give' : 'idle';
        await st.wait(1 + rnd() * 3);
        to.by = null;
      }
    };
    for (let i = 0; i < (few ? 4 : 9); i++) {
      const b = BAYS[i % 8], a = st.add('', randomLook(rnd, { age: i % 5 === 4 ? 'elder' : 'adult' }), b.at.x + (i > 7 ? 0.8 : 0), b.at.z + (i > 7 ? 0.7 : 0.2), rnd() * 6, 'idle'), cart = i % 3 === 0;
      if (cart) { const k = new Kit(few); trolley(k); k.done(); k.root.position.z = 0.72; a.p.group.add(k.root); st.kit.own(k); a.pose = 'give'; } else if (i % 3 === 1) holdIn(a.p, 'L', held('bag'));
      void st.wait(rnd() * 4).then(() => shop(a, cart, i));
    }
    let beep = 1;
    st.kit.moving.push((_t, dt) => { if ((beep -= dt) <= 0) { beep = 1.1 + Math.random() * 2.6; if (!g.blocking) sfx.scan(); } });

    const again = (): void => { if (!st.gone) { st.talk.hide(); g.calm(); st.roam(list(), false, () => leave()); st.whole(); } };
    const take = (w: Ware) => async (): Promise<void> => {
      me.pose = 'ask'; await st.wait(0.45);
      if (st.gone) return;
      me.pose = 'idle'; if (!basket.length) holdIn(me.p, 'L', held('bag'));
      basket.push(w); sfx.tap(); toast(t('im.basket', num(basket.length), som(sum())), 'info', 2200);
      again();
    };
    const till = async (): Promise<void> => {
      st.offer([]); clerk.face(me.x, me.z); clerk.pose = 'ask';
      await st.say('im.till.0');
      if (st.gone) return;
      if (!g.repair.can(sum())) { await st.say('im.till.2'); basket.splice(0, Math.ceil(basket.length / 2)); clerk.pose = 'idle'; again(); return; }
      for (let i = 0; i < Math.min(4, basket.length); i++) { sfx.scan(); await st.wait(0.22); }
      me.pose = 'give'; holdIn(me.p, 'R', held('cash')); await st.wait(0.5); holdIn(me.p, 'R', null); me.pose = 'idle';
      g.pay(-sum(), 'food'); paid = true;
      const home = basket.filter((w) => !FEEDS[w]).length, food = basket.reduce((a, w) => a + FEEDS[w], 0);
      g.rest(food); if (home) g.kind();
      await st.say('im.till.1');
      clerk.pose = 'idle'; toast(t('im.eaten', num(basket.length)), 'good', 3200);
      basket.length = 0;
      again();
    };
    const help = async (): Promise<void> => {
      st.offer([]); helped = true; lady.face(me.x, me.z); lady.pose = 'idle';
      await st.say('im.q.0');
      const n = await st.pick('im.q.a', 'im.q.b');
      if (n === 0) { me.pose = 'cheer'; await st.wait(0.8); me.pose = 'give'; await st.say('im.q.1'); me.pose = 'idle'; lady.pose = 'heart'; g.pay(TIP, 'tips'); g.kind(); } else lady.pose = 'hips';
      again();
    };
    const off = async (): Promise<void> => {
      if (!basket.length || g.hasty) { leave(); return; }
      // past the tills with a full bag
      st.offer([]); st.free = false; ran = true; guard.pose = 'angry'; guard.face(me.x, me.z); sfx.buzz();
      guard.shot = [0.2, 1.75, 4.6, 0.9, 1.5, 6.7, 1.2];
      void st.hold('im.run');
      await me.walk({ x: -0.6, z: 7.4 }, 4.4);
      await st.wait(0.4);
      leave();
    };
    const list = (): Hot[] => {
      const l: Hot[] = [{ x: 0, z: 7.4, y: 2.3, at: { x: -0.4, z: 6.4 }, label: t('im.out'), main: !basket.length && paid, run: off }];
      for (const b of BAYS) if (basket.length < 8) l.push({ x: b.x, z: b.z, y: 1.85, at: b.at, label: t('im.w.' + b.ware) + ' · ' + som(PRICE[b.ware]), run: take(b.ware) });
      if (basket.length) l.push({ x: TILL.x, z: TILL.z, y: 1.9, at: TILL.stand, label: t('im.pay', som(sum())), main: true, run: till });
      if (!helped) l.push({ x: -2.95, z: -5.6, y: 2.0, at: { x: -2.3, z: -5.2 }, label: t('im.help'), run: help });
      return l;
    };
    return list();
  }, { x: -0.4, z: 7.4, to: 5.0 });
  if (!s) return;
  g.addTime(8);
  if (ran) { toast(t('im.stolen'), 'bad', 4200); g.rest(basket.reduce((a, w) => a + FEEDS[w], 0)); g.reliability(-3); g.services.report('c.v.theft', 'theft'); }
}

export async function cafe(g: Game, p: Poi): Promise<void> {
  const rnd = mulberry32(p.id * 17 + Math.floor(g.clock)), few = g.quality === 'low';
  let served = -1;
  const s = await enter(g, bakery, (st, me, leave) => {
    const girl = st.add('shirinchi', uniform({ ...LOOKS.bank, outfit: 'shirt' }, 0xb5374a), COUNTER.clerk.x, COUNTER.clerk.z + 0.45, 0, 'idle');
    girl.shot = [0.15, 1.7, -2.95, -0.6, 1.5, -3.9, 0.85];
    const baker = st.add('', uniform({ ...LOOKS.xizmatchi }, 0xfaf7f0), 2.9, -4.05, PI, 'stir');
    // who sits where; one chair stays free at the table by the window, and one table stays empty
    const seated: Actor[] = [], who = st.add('hamroh', randomLook(rnd, { age: 'adult' }), 0, 0, 0);
    const sit = (a: Actor, n: number, side: 1 | -1, pose: Actor['pose'] = 'dine'): void => { const q = seatOf(n, side); a.x = q.x; a.z = q.z; a.lift = SEAT; a.pose = pose; a.face(TABLES[n][0], TABLES[n][1], true); };
    sit(who, 0, -1, 'sit');
    who.shot = [TABLES[0][0] + 1.1, 1.55, TABLES[0][1] + 1.0, TABLES[0][0] - 0.74, 1.15, TABLES[0][1], 1.25];
    ([[1, -1], [1, 1], [3, -1], [3, 1], [5, 1], [6, -1], [6, 1], [2, -1]] as [number, 1 | -1][]).slice(0, few ? 4 : 8).forEach(([n, side], i) => { const a = st.add('', randomLook(rnd, { female: i % 2 === 0, age: i === 5 ? 'elder' : 'adult' }), 0, 0, 0); sit(a, n, side, i % 3 === 1 ? 'sit' : 'dine'); if (a.pose === 'dine') holdIn(a.p, 'R', held('spoon')); seated.push(a); });
    for (let i = 0; i < 2; i++) st.add('', randomLook(rnd), 2.0 + i * 0.75, -2.35 + i * 0.1, PI, i ? 'phone' : 'idle');
    let noise = 1;
    st.kit.moving.push((_t, dt) => { if ((noise -= dt) <= 0) { noise = 1.6 + Math.random() * 3; if (!g.blocking) sfx.plates(); } });
    void (async () => { while (!st.gone) { await st.wait(5 + Math.random() * 6); if (st.gone) return; await baker.walk({ x: 4.6, z: -4.05 }, 1.1); baker.face(4.6, -5); await st.wait(2.5); if (st.gone) return; await baker.walk({ x: 2.9, z: -4.05 }, 1.1); baker.face(2.9, -5); } })();

    let talked = false;
    const again = (): void => { if (!st.gone) { st.talk.hide(); g.calm(); st.roam(list(), false, () => leave()); st.whole(); } };
    const order = async (): Promise<void> => {
      st.offer([]); girl.face(me.x, me.z);
      if (served < 0) await st.say('cf.in.0');
      const can = MENU.map((n, i) => ({ n, i })).filter((q) => g.repair.can(q.n)), n = g.hasty ? 0 : await st.talk.choose([...can.map((q) => t('cf.m' + q.i, som(q.n))), t('cf.no')]);
      const q = can[n];
      if (!q || st.gone) { again(); return; }
      me.pose = 'give'; holdIn(me.p, 'R', held('cash')); await st.wait(0.6); me.pose = 'idle'; holdIn(me.p, 'R', null);
      g.pay(-q.n, q.i === 2 ? 'family' : 'food'); sfx.coin();
      if (q.i === 2) { toast(t('cf.cake'), 'good', 3400); g.kind(); again(); return; }
      served = q.i; girl.pose = 'give'; await st.say('cf.in.1'); girl.pose = 'idle';
      again();
    };
    const rest = (n: number, side: 1 | -1, join: boolean) => async (): Promise<void> => {
      if (served < 0) { toast(t('cf.first'), 'info', 2600); again(); return; }
      st.offer([]);
      const was = { x: me.x, z: me.z };
      sit(me, n, side); holdIn(me.p, 'R', held('spoon'));
      const [x, z] = TABLES[n];
      me.shot = [x - side * 1.1, 1.55, z + 1.0, x + side * 0.74, 1.15, z, 1.25];
      st.cut(x + side * 0.5, 1.95, z + 2.5, x, 0.95, z, 1.05);
      sfx.plates();
      await st.wait(1.4);
      if (join && !st.gone) {
        talked = true;
        const k = pick(['cf.t1', 'cf.t2', 'cf.t3']);
        await st.say(k + '.0');
        const a = await st.pick(k + '.a', k + '.b');
        await st.say(k + '.1');
        if (a === 0) g.pay(TIP, 'tips');
      }
      if (st.gone) return;
      g.rest(served ? 38 : 52); g.addTime(12); served = -1; sfx.ok();
      if (!g.hasty) { st.cut(x + side * 0.5, 1.95, z + 2.5, x, 0.95, z, 1.05); await Promise.race([st.talk.choose([t('cf.up')]), st.wait(14)]); }
      if (st.gone) return;
      st.talk.hide(); me.lift = 0; me.pose = 'idle'; holdIn(me.p, 'R', null); me.shot = null; me.x = was.x; me.z = was.z;
      again();
    };
    const list = (): Hot[] => {
      const l: Hot[] = [{ x: 0, z: 5.2, y: 2.2, at: { x: 0, z: 4.6 }, label: t('im.out'), run: () => leave() }];
      l.push({ x: COUNTER.stand.x, z: COUNTER.z, y: 1.75, at: COUNTER.stand, label: t('cf.order'), main: served < 0, run: order });
      if (!talked) l.push({ x: TABLES[0][0], z: TABLES[0][1], y: 1.7, at: { x: TABLES[0][0] + 1.25, z: TABLES[0][1] + 0.45 }, label: t('cf.join'), main: served >= 0, run: rest(0, 1, true) });
      l.push({ x: TABLES[4][0], z: TABLES[4][1], y: 1.5, at: { x: TABLES[4][0] - 1.2, z: TABLES[4][1] + 0.5 }, label: t('cf.sit'), main: served >= 0, run: rest(4, 1, false) });
      return l;
    };
    return list();
  }, { x: 0, z: 5.1, to: 3.6 });
  if (s) toast(tr(p.name), 'info', 1800);
}
