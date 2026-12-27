// At home, one's own or one that is still a dream: walk about and try things out.
import type { PersonLook, Pose } from '../engine/people';
import { sfx } from '../shared/audio';
import { addTable, t } from '../shared/i18n';
import { toast } from '../shared/ui';
import { SEAT } from './actors';
import { insideOf, type HomeId, type Inside } from './data';
import type { SetId } from './rooms';
import type { Hot, Stage } from './stage';

const SETS: Record<Inside, SetId> = { room: 'shared', studio: 'studio', one: 'one', flat: 'own', house: 'house' };
export const setOf = (id: HomeId): SetId => SETS[insideOf(id)];

addTable({
  'visit.door': ['Chiqish', 'Выйти', 'Leave'],
  'visit.room.sock': ['Paypoqlarni hidlash', 'Понюхать носки', 'Smell the socks'],
  'visit.room.sock.s': ['Voy! Bu hid bilan Toshkent–Samarqand poyezdini to‘xtatsa bo‘ladi.', 'Ой! Этим запахом можно остановить поезд Ташкент–Самарканд.', 'Ouch! This smell could stop the Tashkent–Samarkand train.'],
  'visit.room.eat': ['Qozonga qarash', 'Заглянуть в казан', 'Look into the pot'],
  'visit.room.eat.s': ['Besh kishiga bitta qozon. Kim chaqqon bo‘lsa, o‘sha to‘q.', 'Один казан на пятерых. Сыт тот, кто успел.', 'One pot for five. Whoever is quick is full.'],
  'visit.room.cold': ['Xolodilnikni ochish', 'Открыть холодильник', 'Open the fridge'],
  'visit.room.cold.s': ['Ichida bitta limon va xat bor: «Doston, tegma!»', 'Внутри один лимон и записка: «Достон, не трогай!»', 'Inside: one lemon and a note that says “Doston, hands off!”'],
  'visit.room.bed': ['Biroz yotish', 'Прилечь', 'Lie down'],
  'visit.room.bed.s': ['Qo‘shni xurrak otyapti. Aniqrog‘i, to‘rttasi ham.', 'Сосед храпит. Точнее, все четверо.', 'A roommate is snoring. All four of them, in fact.'],
  'visit.studio.bed': ['Karavotda dam olish', 'Полежать на кровати', 'Try the bed'],
  'visit.studio.bed.s': ['Tinchlik… Hech kim xurrak otmayapti. O‘zimdan boshqa.', 'Тишина… Никто не храпит. Кроме меня.', 'Silence… Nobody snores. Except me.'],
  'visit.studio.eat': ['Oshxona', 'Кухня', 'Kitchen'],
  'visit.studio.eat.s': ['Bitta kosa, bitta qoshiq. Idish yuvish ham bitta.', 'Одна тарелка, одна ложка. И мыть только их.', 'One bowl, one spoon. That is all there is to wash.'],
  'visit.studio.view': ['Derazaga qarash', 'Посмотреть в окно', 'Look out of the window'],
  'visit.studio.view.s': ['Yo‘l ko‘rinadi. Eng muhimi, paypoq ko‘rinmaydi.', 'Видно дорогу. Главное, не видно носков.', 'A road. And best of all, no socks.'],
  'visit.one.sofa': ['Futbol ko‘rish', 'Посмотреть футбол', 'Watch football'],
  'visit.one.sofa.s': ['Pultni endi hech kim tortib olmaydi. Go-o-ol!', 'Пульт больше никто не отберёт. Го-о-ол!', 'Nobody grabs the remote any more. Go-o-oal!'],
  'visit.one.room': ['Yotoqxona', 'Спальня', 'Bedroom'],
  'visit.one.room.s': ['Yotoqxonaning o‘z eshigi bor. Yopsa ham bo‘ladi!', 'У спальни есть своя дверь. Её даже можно закрыть!', 'The bedroom has its own door. It even closes!'],
  'visit.one.eat': ['Stol atrofida', 'За столом', 'At the table'],
  'visit.one.eat.s': ['Uchta stul: mehmon chaqirsa ham bo‘ladi. Faqat Otash qozonini olib kelmasin.', 'Три стула: можно звать гостей. Только пусть Оташ оставит казан дома.', 'Three chairs: time for guests. As long as Otash leaves his pot at home.'],
  'visit.flat.view': ['Shahar manzarasi', 'Вид на город', 'City view'],
  'visit.flat.view.s': ['Derazadan ijarachi emas, egasi qarayapti!', 'В окно смотрит не квартирант, а хозяин!', 'This is an owner looking out, not a tenant!'],
  'visit.flat.eat': ['Oshxona', 'Кухня', 'Kitchen'],
  'visit.flat.eat.s': ['Onam kelsalar, somsa shu pechda pishadi.', 'Приедет мама, и самса будет из этой духовки.', 'When mum visits, the samsa will come out of this oven.'],
  'visit.flat.sofa': ['Divanga o‘tirish', 'Сесть на диван', 'Sit on the sofa'],
  'visit.flat.sofa.s': ['Ipoteka 15 yil. Lekin divan zo‘r ekan.', 'Ипотека на 15 лет. Зато диван отличный.', 'Fifteen years of mortgage. But what a sofa.'],
  'visit.house.view': ['Tashkent City manzarasi', 'Вид на Tashkent City', 'View of Tashkent City'],
  'visit.house.view.s': ['Bir paytlar bu minoralarga pastdan qarardim, qo‘limda posilka bilan.', 'Когда-то я смотрел на эти башни снизу, с посылкой в руках.', 'I used to look up at these towers with a parcel in my hands.'],
  'visit.house.sofa': ['Dam olish', 'Отдохнуть', 'Relax'],
  'visit.house.sofa.s': ['Hammasi bitta posilkadan boshlangan edi.', 'Всё началось с одной посылки.', 'It all began with a single parcel.'],
  'visit.house.eat': ['Palovdan tatish', 'Попробовать плов', 'Try the plov'],
  'visit.house.eat.s': ['Bir qozon palov, va hech kim qoshiq talashmayapti. Zerikarli…', 'Целый казан плова, и никто не дерётся за ложку. Скучно…', 'A whole pot of plov and nobody fights for a spoon. How dull…'],
});

interface Do { id: string; x: number; z: number; y: number; at?: [number, number]; /** where he settles: x, z, heading, height */ rest?: [number, number, number, number]; pose?: Pose }
const PI = Math.PI;
const DO: Record<Inside, Do[]> = {
  room: [
    { id: 'sock', x: 0.3, z: 0.32, y: 2.35, at: [0.3, 0.75], pose: 'angry' },
    { id: 'eat', x: 0.45, z: -1.55, y: 1.35, at: [0.4, -0.95], pose: 'stir' },
    { id: 'cold', x: 2.42, z: 0.62, y: 1.75, at: [1.75, 0.62], pose: 'ask' },
    { id: 'bed', x: -1.75, z: 1.45, y: 0.75, at: [-1.1, 1.0], rest: [-0.88, 1.45, PI / 2, 0.14], pose: 'lie' },
  ],
  studio: [
    { id: 'bed', x: 1.82, z: 0.1, y: 1.0, at: [0.85, 0.3], rest: [1.6, 1.0, 0, 0.5], pose: 'lie' },
    { id: 'eat', x: -1.55, z: -1.9, y: 1.75, at: [-1.35, -1.25], pose: 'stir' },
    { id: 'view', x: 0.85, z: -2.1, y: 1.9, at: [0.75, -1.55], pose: 'hips' },
  ],
  one: [
    { id: 'sofa', x: 1.95, z: -1.45, y: 1.35, at: [0.65, -0.9], rest: [1.75, -1.06, 0, SEAT], pose: 'sit' },
    { id: 'room', x: 0.03, z: -2.4, y: 2.25, at: [0.03, -1.9], pose: 'hips' },
    { id: 'eat', x: -1.9, z: 0.35, y: 1.35, at: [-0.85, 0.75], pose: 'ask' },
  ],
  flat: [
    { id: 'view', x: 1.7, z: -2.9, y: 2.5, at: [0.35, -2.2], pose: 'hips' },
    { id: 'eat', x: -2.5, z: -0.75, y: 1.6, at: [-2.5, 0.45], pose: 'cheer' },
    { id: 'sofa', x: 1.55, z: -1.45, y: 1.45, at: [-0.15, -0.8], rest: [1.0, -1.06, 0, SEAT], pose: 'sit' },
  ],
  house: [
    { id: 'view', x: 0.9, z: -3.6, y: 3.0, at: [-1.3, -2.8], pose: 'hips' },
    { id: 'sofa', x: 0.9, z: -1.75, y: 1.5, at: [-1.1, -1.0], rest: [0.4, -1.36, 0, SEAT], pose: 'sit' },
    { id: 'eat', x: -3.9, z: -1.6, y: 1.75, at: [-3.5, -0.35], pose: 'cheer' },
  ],
};
/** The way out: its label, and where one stands to open it. */
export const DOOR: Record<Inside, { x: number; z: number; at: { x: number; z: number } }> = {
  room: { x: -0.92, z: -2.3, at: { x: -0.92, z: -1.9 } }, studio: { x: -2.55, z: 1.15, at: { x: -2.15, z: 1.15 } }, one: { x: -3.35, z: 1.45, at: { x: -2.95, z: 1.45 } },
  flat: { x: -4.15, z: 1.6, at: { x: -3.7, z: 1.6 } }, house: { x: -5.7, z: 2.45, at: { x: -5.2, z: 2.45 } },
};

/** Where one sinks down after work in each home: x, z, heading, height, pose. */
export function restAt(id: HomeId): { at: [number, number, number, number]; pose: Pose } {
  const d = DO[insideOf(id)].find((q) => q.rest)!;
  return { at: d.rest!, pose: d.pose ?? 'idle' };
}

/** What there is to try in this home, as labels for the stage. */
export function thingsAt(s: Stage, id: HomeId): Hot[] {
  return DO[insideOf(id)].map((d) => ({
    x: d.x, z: d.z, y: d.y, at: d.at && { x: d.at[0], z: d.at[1] }, label: t(`visit.${insideOf(id)}.${d.id}`),
    run: async () => {
      const m = s.me;
      if (!m) return;
      const back = { x: m.x, z: m.z };
      if (d.rest) { [m.x, m.z] = d.rest; m.heading = d.rest[2]; m.lift = d.rest[3]; m.face(m.x + Math.sin(d.rest[2]), m.z + Math.cos(d.rest[2]), true); }
      m.pose = d.pose ?? 'idle';
      sfx.tap();
      toast(t(`visit.${insideOf(id)}.${d.id}.s`), 'info', 4200);
      await s.wait(d.rest ? 3.4 : 2.4);
      m.pose = 'idle';
      if (d.rest) { m.x = back.x; m.z = back.z; m.lift = 0; }
    },
  }));
}

/** Resolves when the visitor leaves. */
export function visit(s: Stage, id: HomeId, look: PersonLook): Promise<void> {
  const d = DOOR[insideOf(id)], c = s.layout.cam;
  s.add('me', look, d.at.x * 0.8, Math.min(1.2, d.at.z + 0.8), Math.atan2(c[0] - d.at.x, c[2] - d.at.z));
  return new Promise((done) => s.roam([...thingsAt(s, id), { x: d.x, z: d.z, y: 2.2, at: d.at, label: t('visit.door'), main: true, run: () => { sfx.door(); done(); } }], true, done));
}
