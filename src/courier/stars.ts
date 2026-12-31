// People who are famous in this game and nowhere else: a chess player, a defender, a boxer, a singer, a baker with a
// strong arm, a blogger. Names, faces and lives are made up; nobody real is meant. One meets them at weddings and
// sometimes as passengers, and whoever has been met keeps a card in the album.
import '../styles/stars.css';
import { btn, h } from '../shared/dom';
import { addTable, t, tr } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { persist, save } from '../shared/store';
import { toast } from '../shared/ui';
import type { Game } from './game';

type Tri = readonly [string, string, string];
export interface Star { id: string; sign: string; name: Tri; what: Tri; from: Tri; story: Tri; trait: Tri }

addTable({
  'c.star.title': ['Yulduzlar', 'Звёзды', 'Stars'],
  'c.star.new': ['Yangi tanish: {0}', 'Новое знакомство: {0}', 'You’ve met {0}'],
  'c.star.note': ['Bu odamlar o‘yin uchun o‘ylab topilgan', 'Эти люди придуманы для игры', 'These people are invented for the game'],
  'c.star.hidden': ['Hali uchramagan. To‘ylarda qidiring', 'Ещё не встречали. Ищите на свадьбах', 'Not met yet. Look for them at weddings'],
  'c.star.selfie': ['Selfi tayyor! {0} bilan', 'Селфи готово! С вами {0}', 'Selfie taken with {0}!'],
});

export const STARS: readonly Star[] = [
  { id: 'shaxmat', sign: '♞', name: ['Jahongir Siyarov', 'Джахонгир Сияров', 'Jahongir Siyarov'], what: ['Shaxmatchi', 'Шахматист', 'Chess player'], from: ['44 yosh, Chirchiq', '44 года, Чирчик', '44, from Chirchiq'],
    story: ['Yigirma yil trolleybus haydagan. Shaxmatni oxirgi bekatdagi choyxonada o‘rgangan, birinchi turnirida raqibidan yo‘l haqi so‘ragan.', 'Двадцать лет водил троллейбус. Играть научился в чайхане на конечной, а на первом турнире попросил у соперника плату за проезд.', 'He drove a trolleybus for twenty years, learned chess in the teahouse at the last stop, and asked his first opponent for the fare.'],
    trait: ['Har gapni yurishga o‘xshatadi, otdan qo‘rqadi', 'Во всём видит ходы, боится коня', 'Sees moves in everything, is afraid of the knight'] },
  { id: 'futbol', sign: '⚽', name: ['Botir To‘siqov', 'Ботир Тусиков', 'Botir To‘siqov'], what: ['Futbolchi, himoyachi', 'Футболист, защитник', 'Footballer, defender'], from: ['36 yosh, Urganch', '36 лет, Ургенч', '36, from Urgench'],
    story: ['«Lochin» jamoasida o‘n besh yildan beri o‘ynaydi. Bitta gol urgan, u ham o‘z darvozasiga. O‘sha to‘p uyida oynali javonda turadi.', 'Пятнадцать лет играет за «Лочин». Забил один гол, и тот в свои ворота. Мяч хранит дома под стеклом.', 'Fifteen years with a club called Lochin. He has scored once, an own goal, and keeps the ball at home behind glass.'],
    trait: ['Hamma eshikni qo‘riqlaydi, muzlatgichni ham', 'Охраняет любую дверь, даже холодильник', 'Guards every door, the fridge included'] },
  { id: 'bloger', sign: '🤳', name: ['Zilola Obunayeva', 'Зилола Обунаева', 'Zilola Obunayeva'], what: ['Bloger, osh sharhlovchisi', 'Блогер, критик плова', 'Blogger, plov critic'], from: ['24 yosh, Farg‘ona', '24 года, Фергана', '24, from Fergana'],
    story: ['Bir yilda 212 ta to‘yda osh yegan va hammasiga baho qo‘ygan. O‘zi osh pishirolmaydi, lekin buni hech kimga aytmaydi.', 'За год попробовала плов на 212 свадьбах и всем поставила оценки. Сама варить не умеет, но молчит об этом.', 'She has rated the plov at 212 weddings in a year. She can’t cook it herself, and tells nobody.'],
    trait: ['Har doim jonli efirda', 'Всегда в прямом эфире', 'Always live'] },
  { id: 'polvon', sign: '🥊', name: ['Polvon Gulmatov', 'Полвон Гулматов', 'Polvon Gulmatov'], what: ['Sobiq bokschi, gulchi', 'Бывший боксёр, цветовод', 'Former boxer, florist'], from: ['52 yosh, Namangan', '52 года, Наманган', '52, from Namangan'],
    story: ['Ringda qirq marta yutgan, qirq birinchisiga gul ekish mavsumi to‘g‘ri kelib qolgan. Hozir to‘ylarni o‘z atirgullari bilan bezaydi.', 'Выиграл сорок боёв, а сорок первый совпал с посадкой роз. Теперь украшает свадьбы своими цветами.', 'He won forty fights. The forty-first clashed with the planting season. Now he decorates weddings with his own roses.'],
    trait: ['Ovozi past, mushukdan qo‘rqadi', 'Говорит тихо, боится кошек', 'Soft-spoken, afraid of cats'] },
  { id: 'xonanda', sign: '🎤', name: ['Oydin Sozandayeva', 'Ойдин Созандаева', 'Oydin Sozandayeva'], what: ['To‘ylar xonandasi', 'Свадебная певица', 'Wedding singer'], from: ['58 yosh, Buxoro', '58 лет, Бухара', '58, from Bukhara'],
    story: ['Uch ming to‘yda kuylagan. Har «Yor-yor»da yig‘laydi, shuning uchun ko‘zoynagini yechmaydi. O‘z to‘yida o‘zi kuylagan.', 'Пела на трёх тысячах свадеб. На каждом «Ёр-ёр» плачет, поэтому не снимает очки. На своей свадьбе тоже пела сама.', 'She has sung at three thousand weddings and cries at every “Yor-yor”, which is why she never takes off her glasses. She sang at her own wedding, too.'],
    trait: ['Mikrofonni begonaga ham beradi', 'Даёт микрофон даже незнакомым', 'Hands the microphone to anyone'] },
  { id: 'sabohat', sign: '💪', name: ['Sabohat Temirova', 'Сабохат Темирова', 'Sabohat Temirova'], what: ['Armrestling ustasi, nonvoy', 'Армрестлер и пекарь', 'Arm wrestler and baker'], from: ['38 yosh, Samarqand', '38 лет, Самарканд', '38, from Samarkand'],
    story: ['Kuniga qirq kilo xamir qoradi. Musobaqaga ham non olib boradi: g‘olib bo‘lsa, yutqazganlarga tarqatadi.', 'Каждый день месит сорок кило теста. На турниры берёт лепёшки: побеждает и раздаёт их проигравшим.', 'She kneads forty kilos of dough a day, and brings bread to every contest for the ones she beats.'],
    trait: ['Qo‘l berib ko‘rishsa, barmoqlar sanaladi', 'После рукопожатия пересчитывают пальцы', 'After her handshake people count their fingers'] },
];
export const starOf = (id: string): Star | undefined => STARS.find((s) => s.id === id);
/** Three of them come to a wedding, others on another day and in another hall. */
export const guestsOf = (day: number, hall: number): Star[] => [0, 1, 2].map((i) => STARS[(day * 2 + hall * 3 + i * (1 + (day % 2))) % STARS.length]).filter((s, i, a) => a.indexOf(s) === i);

/** The first word with somebody famous: a card for the album. */
export function meet(id: string): boolean {
  const c = save().courier, s = starOf(id);
  if (!s || c.met.includes(id)) return false;
  c.met.push(id); persist();
  sfx.ok(); toast(`${s.sign} ${t('c.star.new', tr(s.name))}`, 'good', 3800);
  return true;
}

function card(s: Star): HTMLElement {
  return h('div', { class: 'star-card' }, h('i', null, s.sign), h('div', null, h('b', null, tr(s.name)), h('small', null, tr(s.what) + ' · ' + tr(s.from)), h('p', null, tr(s.story)), h('em', null, tr(s.trait))));
}
/** The card in full, as soon as one has been met. */
export function showStar(g: Game, s: Star): Promise<void> {
  return new Promise((r) => { g.modal([card(s), h('p', { class: 'star-note' }, t('c.star.note'))], { title: t('c.star.selfie', tr(s.name)), dismissable: true, cls: 'star-sheet', onClose: () => r() }); });
}
/** The album as a part of the medals page. */
export function starAlbum(g: Game): Node[] {
  const met = new Set(save().courier.met);
  return [
    h('h3', { class: 'prog-h' }, `${t('c.star.title')} · ${met.size} / ${STARS.length}`),
    h('div', { class: 'star-row' }, ...STARS.map((s) => {
      const b = btn([h('i', null, met.has(s.id) ? s.sign : '?'), h('span', null, met.has(s.id) ? tr(s.name) : '···')], () => { sfx.tap(); if (met.has(s.id)) void g.modal([card(s), h('p', { class: 'star-note' }, t('c.star.note'))], { title: tr(s.name), dismissable: true, cls: 'star-sheet' }); else toast(t('c.star.hidden'), 'info', 2600); }, 'star-chip' + (met.has(s.id) ? '' : ' shut'));
      return b;
    })),
  ];
}
