// The other jobs of the city (work.ts): a taxi in his own car, and the tow truck. Every fare is a small story told with the
// verbs of the missions (missions.ts); in between the Fargo app rings, as it does for anybody who delivers in his spare time.
import type * as THREE from 'three';
import { btn, h, pick, vibrate } from '../shared/dom';
import { addTable, som, t, tr } from '../shared/i18n';
import { reached } from '../shared/count';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { MODEL_DIMS, buildCar, type CarDims } from '../engine/cars';
import { BED } from '../engine/lorry';
import { facePicture } from '../life/thumbs';
import { LINES } from '../talk/all';
import { TRADE_LINES } from '../talk/lines.trades';
import { lineOf } from '../talk/talk';
import { carById } from './config';
import { lookOf, type M } from './missions';
import { LADDER_AT, WORK_ICON } from './work';
import type { Game } from './game';
import type { Works } from './works';

type Tr = [string, string, string];
Object.assign(LINES, TRADE_LINES);
addTable(Object.fromEntries(Object.entries(TRADE_LINES).map(([k, l]) => ['v.' + k, [l[1], l[2], l[3]] as Tr])));
addTable({
  'who.rich': ['Boyvachcha', 'Богач', 'The rich man'], 'who.student': ['Talaba', 'Студент', 'The student'],
  'td.taxi': ['Taksi buyurtmasi', 'Заказ такси', 'Taxi order'], 'td.tow': ['Evakuator kerak', 'Нужен эвакуатор', 'Tow truck needed'],
  'td.no': ['Boshqasi', 'Другой', 'Another'], 'td.yes': ['Oldim!', 'Беру!', 'I’ll take it!'],
  'td.tip': ['choychaqa', 'чаевые', 'tip'], 'td.plus': ['+2 posilka hisobingizga', '+2 посылки вам на счёт', '+2 parcels to your name'],
  'td.truck': ['Sariq evakuator sizniki. Egasi: Botir ota', 'Жёлтый эвакуатор ваш. Хозяин: Ботир ота', 'The yellow tow truck is yours. It belongs to Botir ota'],
  'td.wait': ['Taksi rejimi: hozir buyurtma tushadi', 'Режим такси: сейчас придёт заказ', 'Taxi mode: an order will come in a moment'],
});
const X = {
  drop: ['Yo‘lovchini manzilga olib boring', 'Отвезите пассажира по адресу', 'Take the passenger to the address'] as Tr,
  up: ['Yo‘lovchini oling', 'Заберите пассажира', 'Pick up the passenger'] as Tr,
  load: ['Mashinani yuklang', 'Погрузите машину', 'Load the car'] as Tr,
  pound: ['Jarima maydoniga olib boring', 'Отвезите на штрафстоянку', 'Take it to the pound'] as Tr,
  usta: ['Botir otaning ustaxonasiga', 'В мастерскую Ботира ота', 'To Botir ota’s workshop'] as Tr,
  hall: ['To‘yxonaga!', 'В тойхону!', 'To the wedding hall!'] as Tr,
};
interface Ride { key: string; who: string; title: Tr; pay: number; run: (m: M, x: Trades) => Promise<void> }

const TAXI: Ride[] = [
  { key: 'tx.egg', who: 'zulfiya', title: ['Yuzta tuxum', 'Сто яиц', 'A hundred eggs'], pay: 260_000, run: async (m, x) => {
    await x.up(m, 'zulfiya', 'tx.egg.1');
    await m.go('addr:200-420', { text: ['Tuxumlarni sindirmang!', 'Не разбейте яйца!', 'Don’t break the eggs!'], gentle: true });
    await m.meet('zulfiya', 'tx.egg.2');
  } },
  { key: 'tx.exam', who: 'talaba', title: ['Imtihonga kechikdi', 'Опоздал на экзамен', 'Late for the exam'], pay: 280_000, run: async (m, x) => {
    await x.up(m, 'talaba');
    void m.say('tx.exam.1').catch(() => undefined);
    await m.go('addr:320-620', { text: ['Universitetga, tez!', 'В университет, быстро!', 'To the university, quick!'], time: 1.35 });
    await m.meet('talaba', 'tx.exam.2');
  } },
  { key: 'tx.spy', who: 'opa', title: ['Anavi mashinaga ergashing!', 'Следуйте за той машиной!', 'Follow that car!'], pay: 340_000, run: async (m, x) => {
    await x.up(m, 'opa');
    void m.say('tx.spy.1').catch(() => undefined);
    await m.tail({ model: 'lacetti', color: 0xb9bcc0, top: 11.5 }, ['Bildirmasdan ergashing', 'Следите незаметно', 'Follow it, unseen'], 34);
    await m.meet('opa', 'tx.spy.2', 'tx.spy.3');
  } },
  { key: 'tx.bride', who: 'kelin', title: ['Qochgan kelin', 'Сбежавшая невеста', 'The runaway bride'], pay: 460_000, run: async (m, x) => {
    await x.up(m, 'kelin');
    await m.lose(2, 32, ['Akalaridan qoching!', 'Уходите от братьев!', 'Get away from the brothers!'], { model: 'cobalt', color: 0xf4f4f2, look: 'polvon' });
    void m.say('tx.bride.1').catch(() => undefined);
    await m.go('choyxona', { text: ['Oshxonaga: kelin och!', 'В чайхану: невеста голодна!', 'To the teahouse: the bride is hungry!'], least: 90 });
    await m.meet('kelin', 'tx.bride.2');
    await m.go('hall', { text: X.hall, who: 'kuyov', time: 1.6 });
    await m.meet(['kuyov', 'kelin'], 'tx.bride.3');
  } },
  { key: 'tx.run', who: 'boy', title: ['Pulini berib ketadi', 'Заплатит на месте', 'He will pay when we get there'], pay: 380_000, run: async (m, x) => {
    await x.up(m, 'boy');
    await m.go('addr:180-380', { text: X.drop });
    await m.meet('boy', 'tx.run.1');
    await m.nab('boy', ['To‘lamay qochdi! Ushlang!', 'Сбежал, не заплатив! Ловите!', 'He ran off without paying! Catch him!'], 4.6);
    await m.meet('boy', 'tx.run.2');
  } },
  { key: 'tx.phone', who: 'bloger', title: ['Jonli efir', 'Прямой эфир', 'Live on air'], pay: 330_000, run: async (m, x) => {
    await x.up(m, 'bloger');
    const p = m.place('addr:180-380');
    await m.go(p.at, { text: X.drop });
    await m.meet('bloger', 'tx.phone.1');
    await m.go('addr:130-240', { text: ['Keyingi mijoz shu yerda', 'Следующий клиент здесь', 'The next passenger is here'], turn: ['tx.phone.2'] });
    await m.go(p.at, { text: ['Telefonni qaytaring', 'Верните телефон', 'Bring the phone back'], who: 'bloger', time: 1.7 });
    await m.meet('bloger', 'tx.phone.3');
  } },
  { key: 'tx.quiz', who: 'prof', title: ['Domlaning savoli', 'Вопрос домлы', 'The professor’s question'], pay: 300_000, run: async (m, x) => {
    await x.up(m, 'prof', 'tx.quiz.1', { pick: ['tx.quiz.a', 'tx.quiz.b'], then: [['tx.quiz.2'], ['tx.quiz.3']], got: (n) => { x.extra = n ? 0 : 150_000; } });
    await m.go('addr:200-450', { text: X.drop });
  } },
  { key: 'tx.sing', who: 'hofiz', title: ['Hofiz kechikyapti', 'Певец опаздывает', 'The singer is late'], pay: 320_000, run: async (m, x) => {
    await x.up(m, 'hofiz');
    void m.say('tx.sing.1').catch(() => undefined);
    await m.go('hall', { text: X.hall, time: 1.35, who: 'mezbon', least: 150 });
    await m.meet('hofiz', 'tx.sing.2');
  } },
  { key: 'tx.baby', who: 'aka', title: ['Farzand tug‘ilyapti!', 'Ребёнок рождается!', 'A baby is coming!'], pay: 420_000, run: async (m, x) => {
    await x.up(m, 'aka');
    void m.say('tx.baby.1').catch(() => undefined);
    await m.go('addr:300-560', { text: ['Tug‘ruqxonaga: tez va silliq!', 'В роддом: быстро и плавно!', 'To the hospital: fast and smooth!'], time: 1.7, gentle: true, who: 'doktor' });
    await m.meet(['doktor', 'aka'], 'tx.baby.2', 'tx.baby.3');
  } },
  { key: 'tx.race', who: 'polvon', title: ['Kim oxirgi, osh undan', 'Последний платит за плов', 'The last one pays for the plov'], pay: 400_000, run: async (m, x) => {
    await x.up(m, 'polvon');
    await m.race('choyxona', { model: 'cobalt', color: 0xf2c21c, look: 'jasur', top: 17 }, ['Boshqa taksidan o‘ting!', 'Обгоните другое такси!', 'Beat the other taxi!']);
    await m.meet('polvon', 'tx.race.1');
  } },
  { key: 'tx.tour', who: 'mehmon', title: ['Toshkent bir soatda', 'Ташкент за час', 'Tashkent in an hour'], pay: 440_000, run: async (m, x) => {
    await x.up(m, 'mehmon');
    await m.go('lm:tvtower', { text: ['Teleminorani ko‘rsating', 'Покажите телебашню', 'Show him the TV tower'], far: 130 });
    await m.say('tx.tour.1');
    await m.go('choyxona', { text: ['Endi somsaga!', 'Теперь за самсой!', 'And now for a samsa!'] });
    await m.meet('mehmon', 'tx.tour.2');
  } },
];
const SIMPLE: [string, string][] = [['ty.1', 'aka'], ['ty.2', 'xola'], ['ty.3', 'qiz'], ['ty.4', 'ota'], ['ty.5', 'boshliq'], ['ty.6', 'oshpaz']];
const simple = (): Ride => {
  const [key, who] = pick(SIMPLE), fast = key === 'ty.6' || key === 'ty.5';
  return { key, who, title: [['Oddiy yo‘lovchi', 'Обычный пассажир', 'An ordinary passenger'], ['Shoshilayotgan yo‘lovchi', 'Пассажир спешит', 'A passenger in a hurry']][+fast] as Tr, pay: fast ? 240_000 : 190_000, run: async (m, x) => { await x.up(m, who); await m.go('addr:220-520', { text: X.drop, time: fast ? 1.45 : undefined }); } };
};

const TOW: Ride[] = [
  { key: 'tw.dead', who: 'student', title: ['Matiz o‘ldi', '«Матиз» умер', 'The Matiz is dead'], pay: 320_000, run: async (m, x) => {
    await x.load(m, 'addr:110-260', 'matiz', 0xd9b23a, 'student');
    await m.go('usta', { text: X.usta, who: 'botir' });
    await m.meet('botir', 'tw.dead.1'); await x.unload();
  } },
  { key: 'tw.park', who: 'zulfiya', title: ['Darvozani to‘sgan', 'Перегородил ворота', 'He blocked the gate'], pay: 400_000, run: async (m, x) => {
    await x.load(m, 'addr:110-260', 'malibu', 0x15161a, 'zulfiya');
    await m.meet('rich', 'tw.park.1', { pick: ['tw.park.a', 'tw.park.b'], then: [['tw.park.2'], ['tw.park.2']] });
    void m.say('tw.park.3').catch(() => undefined);
    await m.go('addr:250-480', { text: X.pound });
    await x.unload();
  } },
  { key: 'tw.gang', who: 'kapitan', title: ['Egasiz mashina', 'Машина без хозяина', 'A car with no owner'], pay: 560_000, run: async (m, x) => {
    await x.load(m, 'addr:110-260', 'lacetti', 0x15161a);
    void m.say('tw.gang.1').catch(() => undefined);
    await m.lose(2, 42, ['Mashinani bermang!', 'Не отдавайте машину!', 'Don’t give them the car!'], { model: 'nexia', color: 0x15161a, look: 'paxta' });
    await m.go('addr:200-420', { text: X.pound, who: 'kapitan' });
    await m.meet('kapitan', 'tw.gang.2'); await x.unload();
  } },
  { key: 'tw.rich', who: 'rich', title: ['Bitta ham tirnalmasin', 'Ни одной царапины', 'Not a scratch'], pay: 520_000, run: async (m, x) => {
    await x.load(m, 'addr:110-260', 'g63', 0x1b1d22, 'rich');
    void m.say('tw.rich.1').catch(() => undefined);
    await m.go('addr:320-600', { text: ['Salonga: juda ehtiyot!', 'В салон: очень осторожно!', 'To the showroom: very gently!'], gentle: true });
    await m.meet('rich', 'tw.rich.2'); await x.unload();
  } },
  { key: 'tw.boss', who: 'mirshab', title: ['Qonun hamma uchun bir', 'Закон для всех один', 'The law is the same for all'], pay: 480_000, run: async (m, x) => {
    await x.load(m, 'addr:110-260', 'malibu', 0xf4f4f2);
    await m.go('addr:260-480', { text: X.pound, turn: ['tw.boss.1', 'tw.boss.2'] });
    await m.go('addr:260-480', { text: ['Kapitanga qaytaring, tez!', 'Верните капитану, быстро!', 'Give it back to the captain, quick!'], time: 1.5, who: 'kapitan' });
    await m.meet('kapitan', 'tw.boss.3'); await x.unload();
  } },
  { key: 'tw.debt', who: 'nosir', title: ['Qarzdorning Damasi', '«Дамас» должника', 'The debtor’s Damas'], pay: 500_000, run: async (m, x) => {
    let kind = false;
    const p = m.place('addr:180-380');
    await m.go(p.at, { text: X.load, who: 'ota' });
    await m.meet('ota', 'tw.debt.1', { pick: ['tw.debt.a', 'tw.debt.b'], then: [['tw.debt.2'], []], got: (n) => { kind = n === 0; } });
    if (kind) { x.extra = -200_000; x.kind(); await m.say('tw.debt.3'); return; }
    await x.lift('damas', 0xf4f4f2);
    await m.go('addr:220-420', { text: ['Nosirga olib boring', 'Отвезите Носиру', 'Take it to Nosir'], who: 'nosir' });
    await m.meet('nosir', 'tw.debt.4'); await x.unload();
  } },
  { key: 'tw.wed', who: 'kuyov', title: ['Kelin evakuatorda', 'Невеста на эвакуаторе', 'The bride on the tow truck'], pay: 540_000, run: async (m, x) => {
    await x.load(m, 'addr:110-260', 'malibu', 0xf4f4f2, 'kuyov');
    void m.say('tw.wed.1').catch(() => undefined);
    await m.go('hall', { text: X.hall, time: 1.6, who: 'mezbon' });
    await m.meet(['kuyov', 'kelin'], 'tw.wed.2'); await x.unload();
  } },
  { key: 'tw.thief', who: 'laylo', title: ['O‘g‘irlangan Damas', 'Угнанный «Дамас»', 'The stolen Damas'], pay: 600_000, run: async (m, x) => {
    await m.ram({ model: 'damas', color: 0xf4f4f2, look: 'ogri', top: 13, tough: 0.6, near: 40 }, ['O‘g‘rini urib to‘xtating', 'Остановите угонщика тараном', 'Ram the thief until he stops']);
    await m.meet('ogri', 'tw.thief.1');
    await x.lift('damas', 0xf4f4f2);
    await m.go('hub', { text: ['Fargo omboriga', 'На склад Fargo', 'To the Fargo depot'], who: 'laylo' });
    await m.meet('laylo', 'tw.thief.2'); await x.unload();
  } },
];

export class Trades {
  card: HTMLElement | null = null;
  /** what this fare pays more, or less */
  extra = 0;
  private gap = 7;
  private bed: THREE.Object3D | null = null;
  private stand: THREE.Object3D | null = null;
  private epoch = 0;
  private no = 0;

  constructor(private g: Game, private w: Works) {}

  begin(): void {
    const g = this.g;
    this.gap = 7; this.no = 0; this.epoch++;
    g.jobs.wake(70);
    if (g.spec.id !== this.w.rig) { g.setCar(this.w.rig); g.refreshCar(); }
    toast(t(this.w.side === 'tow' ? 'td.truck' : 'td.wait'), 'good', 4200);
  }
  end(): void { this.epoch++; this.drop(); this.clear(); }
  private drop(): void { if (this.card) { this.card.remove(); this.card = null; this.w.ringing = false; } }
  private clear(): void { for (const o of [this.bed, this.stand]) o?.removeFromParent(); this.bed = this.stand = null; }

  update(dt: number): void {
    const g = this.g, m = this.w.m;
    // out of the driver's seat, or something else has begun: the card goes
    if (this.card && (g.mode !== 'drive' || g.services.hunted || g.derby)) { this.drop(); this.gap = 12; }
    if (!m || this.card || this.w.on || !save().courier.ms.met || !m.idle()) return;
    if (g.jobs.calm || (this.gap -= dt) > 0) return;
    this.gap = 25;
    void this.ring(m);
  }

  /** The stories come in a new order every time; now and then somebody just wants to get home. */
  private next(): Ride {
    const kind = this.w.side === 'tow' ? 'tow' : 'taxi', all = kind === 'tow' ? TOW : TAXI;
    if (kind === 'taxi' && this.no++ % 3 === 2) return simple();
    const s = save().courier, decks = (s.decks ??= {});
    let d = (decks['w' + kind] ?? []).filter((k) => all.some((r) => r.key === k));
    if (!d.length) d = all.map((r) => r.key).sort(() => Math.random() - 0.5);
    const key = d.shift()!;
    decks['w' + kind] = d;
    return all.find((r) => r.key === key)!;
  }

  private async ring(m: M): Promise<void> {
    const g = this.g, w = this.w, r = this.next(), mine = this.epoch, tow = w.side === 'tow', id = LINES[r.key + '.0'] ? r.key + '.0' : r.key;
    let say: (yes: boolean) => void = () => undefined;
    const said = new Promise<boolean>((ok) => { say = ok; }), img = h('img', { alt: '', class: 'ms-face' }), name = t('who.' + r.who).split(' · ')[0];
    void facePicture(r.who, lookOf(r.who)).then((u) => { img.src = u; }).catch(() => undefined);
    w.ringing = true;
    const card = (this.card = h('div', { class: 'ms-card td-card', role: 'alertdialog', 'aria-label': tr(r.title) },
      h('div', { class: 'ms-top' }, h('div', { class: 'ms-pic' }, h('span', null, name[0]), img), h('div', { class: 'ms-who' }, h('small', null, `${WORK_ICON[tow ? 'tow' : 'taxi']} ${t(tow ? 'td.tow' : 'td.taxi')} · ${name}`), h('b', null, tr(r.title)))),
      h('p', { class: 'ms-hook' }, lineOf(id)),
      h('div', { class: 'ms-pay' }, h('b', null, '+' + som(r.pay)), h('span', null, '+ ' + t('td.tip'))),
      h('div', { class: 'ms-btns' }, btn(t('td.no'), () => { sfx.tap(); say(false); }, 'btn btn-dark'), btn(t('td.yes'), () => { sfx.ok(); say(true); }, 'btn btn-go'))));
    g.el.appendChild(card);
    sfx.offer(); vibrate(120);
    const yes = await Promise.race([said, g.wait(26).then(() => null)]);
    if (this.card !== card) return;
    card.classList.add('out'); window.setTimeout(() => card.remove(), 220);
    this.card = null; w.ringing = false;
    if (mine !== this.epoch) return;
    if (!yes) { this.gap = yes === null ? 45 : 5; return; }
    this.extra = 0;
    const done = await m.play({ key: r.key, who: r.who, title: r.title, pay: r.pay, run: (x) => r.run(x, this) }, -1);
    this.clear();
    if (!done || mine !== this.epoch) { this.gap = 15; return; }
    this.paid(r, m.knocks);
  }

  private paid(r: Ride, knocks: number): void {
    const g = this.g, s = save().courier, tow = this.w.side === 'tow', stars = Math.max(3, 5 - Math.floor(knocks / 3)), tip = Math.round((r.pay * 0.15 * (stars - 3)) / 1000) * 1000, sum = Math.max(50_000, r.pay + this.extra + tip);
    s.jobs[tow ? 'tow' : 'taxi']++;
    s.stars += stars; s.rated++;
    g.pay(sum, 'jobs');
    g.jobs.grow(2);
    reached('work', LADDER_AT(s.jobs));
    persist();
    toast('★'.repeat(stars) + '☆'.repeat(5 - stars) + ` ${som(sum)}` + (tip ? ` (${t('td.tip')} ${som(tip)})` : ''), 'good', 5200);
    toast(t('td.plus'), 'info', 3600);
    // every other time it is Fargo that has something on the way
    const fargo = (s.jobs.taxi + s.jobs.tow) % 2 === 0;
    this.gap = fargo ? 34 : 9;
    g.jobs.wake(fargo ? 8 : 60);
  }

  // ---- what the stories may ask for ------------------------------------------------------------------------

  kind(): void { this.g.kind(); }
  /** To the passenger and in he gets. */
  async up(m: M, who: string, ...lines: Parameters<M['meet']>[1][]): Promise<void> {
    await m.go('addr:70-190', { text: X.up, who });
    if (lines.length) await m.meet(who, ...lines);
    else { this.g.curtain(0.8); sfx.door(); await this.g.wait(0.5); m.calm(); }
  }
  /** To a car that stands at the kerb, and up it goes. */
  async load(m: M, at: string, model: string, color: number, who?: string): Promise<void> {
    const g = this.g, p = m.place(at), car = this.car(model, color), side = p.dx || p.dz ? 1.7 : 0;
    this.stand = car;
    car.position.set(p.x + p.dx * side, g.city.heightAt(p.x, p.z, 0), p.z + p.dz * side);
    car.rotation.y = side ? Math.atan2(-p.dz, p.dx) : g.car.heading;
    g.world.scene.add(car);
    await m.go(p.at, { text: X.load, who });
    m.calm();
    await this.lift(model, color);
  }
  async lift(model: string, color: number): Promise<void> {
    const g = this.g;
    for (let i = 0; i < 30 && g.car.kmh > 2; i++) { g.brakeFor(0.3); await g.wait(0.1); }
    g.curtain(1.1); sfx.ratchet();
    await g.wait(0.5);
    this.clear();
    this.bed = this.car(model, color);
    this.bed.position.set(0, BED.y, BED.z);
    g.carMesh.chassis.add(this.bed);
    await g.wait(0.7);
  }
  async unload(): Promise<void> {
    if (!this.bed) return;
    this.g.curtain(1); sfx.ratchet();
    await this.g.wait(0.45);
    this.clear();
    await this.g.wait(0.5);
  }
  private car(model: string, color: number): THREE.Object3D {
    const spec = carById(model), dims = (MODEL_DIMS as Record<string, CarDims>)[model] ?? { body: spec.body, model: spec.model, len: spec.len, wid: spec.wid, hgt: spec.hgt, wheelR: spec.wheelR };
    return buildCar(dims, { color }).group;
  }
}
