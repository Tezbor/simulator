// The best drivers, friends and groups: three pages in one sheet, opened from the start page, the garage and the city. The
// server keeps them (server/src/groups.ts, board.ts); here they are shown, and what the player does is sent there.
import '../styles/club.css';
import { COLOURS, FIELDS, GROUP, MAY, rank, type Best, type Board, type Club, type GroupCard, type Kind, type Member, type Pal } from '../../server/src/wire';
import { btn, clear, h, svg } from './dom';
import { addTable, num, t } from './i18n';
import { sfx } from './audio';
import { LIVE, deviceId, keepMine, mine, news, tell } from './count';
import { gift, shared } from './friends';
import { give } from './purse';
import { links } from './links';
import { askName, playerName } from './name';
import { badge, levelName, levelOf } from '../courier/levels';
import { ICON, ask, share, sheet, toast, type Sheet, type SheetOpts } from './ui';

/** so‘m for whoever connects Telegram, once */
export const TG_GIFT = 20_000_000;
addTable({
  'cb.title': ['Do‘stlar va reyting', 'Друзья и рейтинг', 'Friends and ranking'],
  'cb.best': ['Eng zo‘rlar', 'Лучшие', 'The best'], 'cb.friends': ['Do‘stlar', 'Друзья', 'Friends'], 'cb.group': ['Guruh', 'Группа', 'Group'],
  'cb.week': ['Shu hafta', 'Эта неделя', 'This week'], 'cb.last': ['O‘tgan hafta', 'Прошлая неделя', 'Last week'], 'cb.all': ['Hamma vaqt', 'За всё время', 'All time'], 'cb.groups': ['Guruhlar', 'Группы', 'Groups'],
  'cb.n': ['{0} ta posilka', 'посылок: {0}', '{0} parcels'], 'cb.mine': ['Sizning o‘rningiz: {0}', 'Ваше место: {0}', 'Your place: {0}'], 'cb.nomine': ['Posilka yetkazing va ro‘yxatga chiqing!', 'Доставьте посылку и попадите в список!', 'Deliver a parcel and get on the list!'],
  'cb.name': ['Ro‘yxatga chiqish uchun ism tanlang', 'Чтобы попасть в список, выберите имя', 'Choose a name to get on the list'], 'cb.setname': ['Ism tanlash', 'Выбрать имя', 'Choose a name'],
  'cb.ends': ['Hafta tugashiga {0} kun {1} soat', 'До конца недели: {0} д. {1} ч.', 'The week ends in {0} d {1} h'], 'cb.empty': ['Hali hech kim yo‘q. Birinchi bo‘ling!', 'Пока никого. Будьте первым!', 'Nobody yet. Be the first!'],
  'cb.net': ['Ochilmadi. Internetni tekshiring.', 'Не открылось. Проверьте интернет.', 'It did not open. Check your connection.'],
  'cb.f.none': ['Hali do‘stingiz yo‘q. Havolani yuboring yoki shaharda mashinaning ustidagi ismga bosing.', 'Друзей пока нет. Отправьте ссылку или нажмите в городе на имя над машиной.', 'No friends yet. Send your link, or tap the name above a car in the city.'],
  'cb.f.link': ['Do‘stga havola yuborish', 'Отправить ссылку другу', 'Send a link to a friend'], 'cb.f.msg': ['Tezbor o‘yinida do‘st bo‘lamizmi? Toshkentda birga haydaymiz!', 'Давай дружить в игре Tezbor! Покатаемся вместе по Ташкенту!', 'Be my friend in the Tezbor game! Let’s drive round Tashkent together!'],
  'cb.f.asks': ['Do‘st bo‘lmoqchi', 'Хотят дружить', 'Want to be friends'], 'cb.yes': ['Qabul qilish', 'Принять', 'Accept'], 'cb.no': ['Yo‘q', 'Нет', 'No'],
  'cb.on': ['O‘ynayapti', 'В игре', 'Playing'], 'cb.incity': ['Shaharda', 'В городе', 'In the city'], 'cb.off': ['Hozir yo‘q', 'Не в игре', 'Not here now'], 'cb.go': ['Boraman', 'Поехать', 'Go there'],
  'cb.asked': ['So‘rov yuborildi', 'Запрос отправлен', 'Request sent'], 'cb.add': ['Do‘st bo‘lish', 'Добавить в друзья', 'Add as a friend'], 'cb.drop': ['Do‘stlikdan chiqarish', 'Удалить из друзей', 'Remove friend'], 'cb.now': ['Endi do‘stsiz!', 'Теперь вы друзья!', 'You are friends now!'],
  'cb.g.make': ['Guruh ochish', 'Создать группу', 'Start a group'], 'cb.g.find': ['Yoki guruhga qo‘shiling', 'Или вступите в группу', 'Or join a group'], 'cb.g.none': ['Hali guruh yo‘q. Birinchisini siz oching!', 'Групп пока нет. Создайте первую!', 'No groups yet. Start the first one!'],
  'cb.g.text': ['Guruhda birga poyga qilasiz, kartej haydaysiz, o‘z chatingiz bo‘ladi. Posilkalar guruhni o‘stiradi.', 'В группе вы вместе гоняете, ездите кортежем и общаетесь в своём чате. Посылки растят группу.', 'In a group you race together, drive in convoy and have a chat of your own. Parcels make the group grow.'],
  'cb.g.name': ['Guruh nomi', 'Название группы', 'Name of the group'], 'cb.g.tag': ['Belgi (2-4 harf)', 'Метка (2-4 буквы)', 'Tag (2-4 letters)'], 'cb.g.col': ['Rang', 'Цвет', 'Colour'],
  'cb.g.open': ['Hamma qo‘shilishi mumkin', 'Вступить может каждый', 'Anybody may join'], 'cb.g.shut': ['Admin ruxsati bilan', 'С разрешения админа', 'An admin lets people in'],
  'cb.g.join': ['Qo‘shilish', 'Вступить', 'Join'], 'cb.g.ask': ['So‘rov yuborish', 'Отправить запрос', 'Ask to join'], 'cb.g.in': ['Siz endi guruhdasiz!', 'Вы в группе!', 'You are in the group!'], 'cb.g.made': ['Guruh ochildi!', 'Группа создана!', 'The group is there!'],
  'cb.g.men': ['{0} / {1} kishi', '{0} / {1} чел.', '{0} / {1} people'], 'cb.g.on': ['{0} kishi o‘ynayapti', 'в игре: {0}', '{0} playing'], 'cb.g.lv': ['{0}-daraja', 'Уровень {0}', 'Level {0}'], 'cb.g.next': ['Keyingi darajagacha {0} ta posilka', 'До следующего уровня посылок: {0}', '{0} parcels to the next level'], 'cb.g.top': ['Eng yuqori daraja!', 'Высший уровень!', 'The highest level!'],
  'cb.g.wk': ['Shu hafta: {0}', 'За неделю: {0}', 'This week: {0}'],
  'cb.r0': ['', '', ''], 'cb.r1': ['Admin', 'Админ', 'Admin'], 'cb.r2': ['Asoschi', 'Основатель', 'Owner'],
  'cb.g.invite': ['Guruhga chaqirish', 'Позвать в группу', 'Invite to the group'], 'cb.g.msg': ['«{0}» guruhimizga qo‘shiling! Tezbor o‘yinida birga haydaymiz.', 'Вступайте в нашу группу «{0}»! Катаемся вместе в игре Tezbor.', 'Join our group “{0}”! We drive together in the Tezbor game.'],
  'cb.g.leave': ['Guruhdan chiqish', 'Выйти из группы', 'Leave the group'], 'cb.g.sure': ['Guruhdan chiqasizmi?', 'Выйти из группы?', 'Leave the group?'], 'cb.g.set': ['Guruh sozlamalari', 'Настройки группы', 'Group settings'],
  'cb.g.asks': ['Qo‘shilmoqchi', 'Хотят вступить', 'Want to join'], 'cb.g.list': ['A’zolar', 'Участники', 'Members'], 'cb.g.chat': ['Guruh chati', 'Чат группы', 'Group chat'], 'cb.g.quiet': ['Hali jimjit. Salom yozing!', 'Пока тихо. Поздоровайтесь!', 'Quiet so far. Say hello!'],
  'cb.up': ['Admin qilish', 'Сделать админом', 'Make an admin'], 'cb.down': ['Adminlikdan olish', 'Снять с админов', 'No longer an admin'], 'cb.own': ['Guruhni topshirish', 'Передать группу', 'Hand over the group'], 'cb.kick': ['Guruhdan chiqarish', 'Исключить из группы', 'Send away'], 'cb.hush': ['Xabarni o‘chirish', 'Удалить сообщение', 'Delete message'],
  'cb.call': ['Hammani chaqirish', 'Позвать всех', 'Call everyone'], 'cb.k.race': ['Poyga', 'Гонка', 'Race'], 'cb.k.tank': ['Tank jangi', 'Танковый бой', 'Tank battle'], 'cb.k.drag': ['Drag', 'Драг', 'Drag race'], 'cb.k.drift': ['Drift', 'Дрифт', 'Drift'], 'cb.k.show': ['Avto-shou', 'Автошоу', 'Car show'], 'cb.meet': ['Shu yerga chaqirish', 'Собрать здесь', 'Meet here'],
  'cb.city': ['Hammani chaqirish uchun avval shaharga chiqing', 'Чтобы позвать всех, сначала выезжайте в город', 'Drive into the city first to call everyone'],
  'cb.p.col': ['{0}-daraja: o‘z rangingiz', 'Уровень {0}: свой цвет', 'Level {0}: your own colour'], 'cb.p.horn': ['{0}-daraja: musiqali signal', 'Уровень {0}: музыкальный сигнал', 'Level {0}: a musical horn'], 'cb.p.base': ['{0}-daraja: shaharda o‘z joyingiz', 'Уровень {0}: своя база в городе', 'Level {0}: a base in the city'], 'cb.p.hour': ['{0}-daraja: kartej uchun 2 barobar pul', 'Уровень {0}: двойные деньги за кортеж', 'Level {0}: double money for convoys'],
  'cb.base': ['Bazani shu yerga qo‘yish', 'Поставить базу здесь', 'Put the base here'], 'cb.tobase': ['Bazaga borish', 'Ехать на базу', 'Go to the base'], 'cb.hour': ['30 daqiqa: kartej 2 barobar', '30 минут: кортеж ×2', '30 minutes: convoy ×2'], 'cb.houron': ['Kartej 2 barobar: yana {0} daqiqa', 'Кортеж ×2: ещё {0} мин.', 'Convoy ×2: {0} more min'],
  'cb.tg.title': ['Telegramni ulang', 'Подключите Telegram', 'Connect Telegram'], 'cb.tg.text': ['Bot o‘yin yangiliklarini yuboradi. Sovg‘a: {0}. Telefon raqamingizni so‘ramaymiz.', 'Бот присылает новости игры. Подарок: {0}. Номер телефона не спрашиваем.', 'The bot sends news of the game. A present: {0}. We do not ask for your phone number.'],
  'cb.tg.need': ['Guruh ochish uchun Telegramni ulang: shunda guruhlarni haqiqiy odamlar boshqaradi.', 'Чтобы создать группу, подключите Telegram: так группами управляют настоящие люди.', 'Connect Telegram to start a group: that way groups are led by real people.'], 'cb.tg.go': ['Telegramni ulash', 'Подключить Telegram', 'Connect Telegram'], 'cb.tg.got': ['Telegram ulandi! Sizga +{0}', 'Telegram подключён! Вам +{0}', 'Telegram connected! You get +{0}'],
  'cb.no.name': ['Avval ism tanlang', 'Сначала выберите имя', 'Choose a name first'], 'cb.no.gone': ['Bu endi yo‘q', 'Этого уже нет', 'That is not there any more'], 'cb.no.self': ['Bu o‘zingiz-ku!', 'Это же вы сами!', 'That is you!'], 'cb.no.full': ['Joy qolmagan', 'Мест больше нет', 'It is full'], 'cb.no.busy': ['Boshqa guruhda ekan. Avval undan chiqish kerak.', 'Уже в другой группе. Сначала нужно выйти из неё.', 'Already in another group. Leave that one first.'],
  'cb.no.may': ['Bunga ruxsat yo‘q', 'На это нет прав', 'You may not do that'], 'cb.no.tg': ['Avval Telegramni ulang', 'Сначала подключите Telegram', 'Connect Telegram first'], 'cb.no.short': ['Nom kamida 3 harf, belgi 2-4 lotin harfi', 'Название от 3 букв, метка 2-4 латинские буквы', 'A name of 3 letters or more, a tag of 2-4 Latin letters'], 'cb.no.taken': ['Bu nom yoki belgi band', 'Это название или метка заняты', 'That name or tag is taken'], 'cb.no.rude': ['Boshqa nom tanlang', 'Выберите другое название', 'Choose another name'],
  'cb.no.slow': ['Sekinroq, bir oz kuting', 'Помедленнее, подождите немного', 'Slow down a little'], 'cb.no.private': ['Telefon, karta va havola yozib bo‘lmaydi', 'Нельзя писать телефоны, карты и ссылки', 'No phone numbers, cards or links'], 'cb.no.empty': ['Xabar bo‘sh', 'Пустое сообщение', 'The message is empty'], 'cb.no.soon': ['Bir daqiqadan keyin urinib ko‘ring', 'Попробуйте через минуту', 'Try again in a minute'],
});

/** What the city can do with it (online.ts); none on the start page. */
export interface Hand { room: string; go(p: Pal): void; call(k: Kind): void; meet(): void; base(): [number, number] | null; drive(x: number, z: number, label: string): void }
let hand: Hand | null = null;
export const lend = (x: Hand | null): void => { hand = x; };

export async function club(x: object = {}): Promise<Club> {
  const r = await fetch(LIVE + '/club', { method: 'POST', body: JSON.stringify({ i: deviceId(), n: playerName(), ...x }) });
  if (!r.ok) throw new Error(String(r.status));
  const c = (await r.json()) as Club;
  if (c.tg && !mine().tg) { keepMine({ tg: 1 }); gift(TG_GIFT, t('cb.tg.got', num(TG_GIFT))); }
  last = c;
  return c;
}
/** what the server said last: who his friends are, and his group */
export let last: Club | null = null;
export const isPal = (ref: string): boolean => !!last?.friends.some((p) => p.r === ref);
export const said = (did: string): void => {
  if (!did || did === 'ok') return;
  if (did === 'asked') { sfx.ok(); toast(t('cb.asked'), 'good', 2600); return; }
  sfx.bad(); toast(t('cb.no.' + did), 'bad', 3400);
};
/** Asks somebody met in the city to be a friend. */
export async function befriend(ref: string): Promise<void> {
  if (!playerName()) { await askName(sheet); if (!playerName()) return; }
  try { const c = await club({ do: 'ask', r: ref }); if (c.did === 'ok') { sfx.fanfare(); toast(t('cb.now'), 'good', 3000); } else said(c.did); } catch { toast(t('cb.net'), 'bad', 3000); }
}

const I = (d: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const CLUB_ICON = I('<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 20h8"/>');
const GROUP_ICON = I('<path d="M12 3 4 6v6c0 5 3.500 7.500 8 9 4.500-1.500 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'.replace(/500/g, '5'));
export const tagEl = (tag: string, col: number): HTMLElement => h('i', { class: 'cb-tag', style: { background: COLOURS[col] ?? COLOURS[0] } }, tag);
export type Page = 'best' | 'friends' | 'group';

let shown: Sheet | null = null;
export function openClub(open: (c: (Node | string)[], o: SheetOpts) => Sheet = sheet, first: Page = 'best', see: { r?: string; id?: string } | null = null): void {
  if (!LIVE || shown) return;
  sfx.tap();
  let page = first, c: Club | null = null, b: Board | null = null, away = false, timer = 0, busy = false, part: 'week' | 'last' | 'all' | 'groups' = 'week', make = false, was = '', code = '';
  const form = { name: '', tag: '', col: 1, open: true };
  const tabs = h('div', { class: 'cb-tabs', role: 'tablist' }), body = h('div', { class: 'cb-body' }), foot = h('div', { class: 'cb-foot' });
  const s = open([h('div', { class: 'cb' }, tabs, body, foot)], { title: t('cb.title'), dismissable: true, cls: 'club-sheet', onClose: () => { away = true; shown = null; window.clearTimeout(timer); document.removeEventListener('visibilitychange', wake); } });
  shown = s;

  const load = async (x: Record<string, unknown> = {}): Promise<string> => {
    window.clearTimeout(timer);
    try {
      if (page === 'best' && !x.do) { b = await fetch(LIVE + '/board', { method: 'POST', body: JSON.stringify({ i: deviceId() }) }).then((r) => (r.ok ? (r.json() as Promise<Board>) : Promise.reject(new Error(String(r.status))))); if (!away) draw(); return ''; }
      c = await club({ ...(page === 'group' && !c?.group ? { best: 1 } : {}), ...x });
      if (c.code) code = c.code;
      if (away) return c.did;
      if (c.did === 'name') { await askName(sheet); if (playerName()) return load(x); } else if (c.did === 'soon') { tell(0); if (!x.do) { timer = window.setTimeout(() => void load(x), 1500); return 'soon'; } said('soon'); } else said(c.did);
      draw();
      return c.did;
    } catch { if (!away && !(page === 'best' ? b : c)) { clear(body); body.append(h('p', { class: 'cb-none' }, t('cb.net'))); } return 'net'; } finally {
      if (!away) { window.clearTimeout(timer); timer = window.setTimeout(() => { if (!document.hidden) void load(); }, page === 'best' ? 60_000 : page === 'group' ? 4_000 : 10_000); }
    }
  };
  const wake = (): void => { if (!document.hidden && !away) void load(); };
  document.addEventListener('visibilitychange', wake);
  const act = (x: Record<string, unknown>, then?: (did: string) => void) => async (): Promise<void> => { if (busy) return; busy = true; sfx.tap(); try { const d = await load(x); then?.(d); } finally { busy = false; } };
  const turn = (p: Page): void => { page = p; make = false; was = ''; clear(body); clear(foot); body.append(h('div', { class: 'boot-spin cb-wait' })); body.scrollTop = 0; head(); void load(); };
  const head = (): void => {
    clear(tabs);
    for (const [p, icon] of [['best', CLUB_ICON], ['friends', ICON.people], ['group', GROUP_ICON]] as const) {
      const n = p === 'friends' ? (c?.asks.length ?? 0) : p === 'group' ? (c?.group?.asks.length ?? 0) : 0;
      tabs.append(h('button', { type: 'button', role: 'tab', 'aria-selected': String(p === page), class: p === page ? 'on' : '', onclick: () => { if (p === page) return; sfx.tap(); turn(p); } }, svg(icon), h('span', null, t('cb.' + p)), n ? h('b', null, String(n)) : null));
    }
  };

  // ---- the board ----
  const line = (place: number, x: Best, me: boolean): HTMLElement => { const lv = levelOf(x.a);
    return h('div', { class: 'cb-row' + (me ? ' me' : '') + (place <= 3 ? ' p' + place : '') }, h('i', { class: 'cb-at' }, place <= 3 ? ['🥇', '🥈', '🥉'][place - 1] : String(place)), h('span', { class: 'cb-lv', html: badge(lv) }), h('div', null, h('b', null, x.name), h('small', null, levelName(lv))), h('em', null, num(x.n))); };
  const card = (g: GroupCard, place: number, go: boolean): HTMLElement => h('div', { class: 'cb-row' + (c?.group?.id === g.id ? ' me' : '') }, place ? h('i', { class: 'cb-at' }, place <= 3 ? ['🥇', '🥈', '🥉'][place - 1] : String(place)) : null, tagEl(g.tag, g.col),
    h('div', null, h('b', null, g.name), h('small', null, [t('cb.g.lv', rank(g.xp) + 1), t('cb.g.men', g.n, GROUP[rank(g.xp)].most), g.on ? t('cb.g.on', g.on) : ''].filter(Boolean).join(' · '))),
    go ? btn(t(g.open ? 'cb.g.join' : 'cb.g.ask'), act({ do: 'join', id: g.id }, (d) => { if (d === 'ok') { sfx.fanfare(); toast(t('cb.g.in'), 'good', 3000); } }), 'btn btn-sm btn-go') : h('em', null, num(g.wk)));
  const best = (): (Node | string)[] => {
    if (!b) return [];
    const at = b[part === 'all' ? 'all' : part === 'last' ? 'last' : 'week'], me = c?.me ?? mine().ref ?? '', my = part === 'week' ? b.me.week : part === 'last' ? b.me.last : [0, 0], hours = Math.max(0, Math.floor(b.ends / 3600_000));
    return [h('div', { class: 'cb-part' }, (['week', 'last', 'all', 'groups'] as const).map((p) => h('button', { type: 'button', class: p === part ? 'on' : '', onclick: () => { sfx.tap(); part = p; was = ''; draw(); body.scrollTop = 0; } }, t('cb.' + p)))),
      part === 'week' ? h('p', { class: 'cb-note' }, t('cb.ends', Math.floor(hours / 24), hours % 24)) : '',
      ...(part === 'groups' ? (b.groups.length ? b.groups.map((g, i) => card(g, i + 1, false)) : [h('p', { class: 'cb-none' }, t('cb.g.none'))]) : at.length ? at.map((x, i) => line(i + 1, x, x.r === me)) : [h('p', { class: 'cb-none' }, t('cb.empty'))]),
      ...(part === 'groups' ? [] : [h('div', { class: 'cb-my' }, playerName() ? h('b', null, my[0] ? t('cb.mine', num(my[0])) + ' · ' + t('cb.n', num(my[1])) : t('cb.nomine')) : [h('b', null, t('cb.name')), btn(t('cb.setname'), () => { void askName(sheet).then(() => { tell(0); was = ''; draw(); }); }, 'btn btn-sm btn-go')])])];
  };

  // ---- friends ----
  const stand = (p: Pal): string => (p.room ? t('cb.incity') : p.on ? t('cb.on') : t('cb.off'));
  const visit = (p: Pal): HTMLElement | null => (p.room ? btn(t('cb.go'), () => { sfx.ok(); s.close(); if (hand) hand.go(p); else location.hash = '#/kuryer/' + p.room; }, 'btn btn-sm btn-go') : null);
  const pal = (p: Pal, ...more: (HTMLElement | null)[]): HTMLElement => h('div', { class: 'cb-row' + (p.on ? ' on' : '') }, h('span', { class: 'cb-lv', html: badge(levelOf(p.n)) }), h('div', null, h('b', null, p.name || '…'), h('small', null, h('u', null), stand(p), ' · ', t('cb.n', num(p.n)))), ...more);
  const DOTS = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  const pick = async (title: string, o: [string, () => void, string?][]): Promise<void> => { sfx.tap(); const n = await ask(title, '', [...o.map(([k, , cls]) => ({ label: t(k), cls: cls ?? 'btn' })), { label: t('ui.close'), cls: 'btn btn-ghost' }]); o[n]?.[1](); };
  const friends = (): (Node | string)[] => {
    if (!c) return [];
    const f = c.found && !isPal(c.found.r) ? c.found : null;
    return [
      f ? h('section', { class: 'cb-box' }, pal(f, btn(t('cb.add'), act({ do: 'ask', r: f.r }, (d) => { if (d === 'ok') toast(t('cb.now'), 'good', 3000); }), 'btn btn-sm btn-go'))) : '',
      telegram(false),
      c.asks.length ? h('h3', null, t('cb.f.asks')) : '',
      ...c.asks.map((p) => pal(p, btn(t('cb.yes'), act({ do: 'yes', r: p.r }, (d) => { if (d === 'ok') { sfx.fanfare(); toast(t('cb.now'), 'good', 3000); } }), 'btn btn-sm btn-go'), btn(svg(ICON.close), act({ do: 'no', r: p.r }), 'icon-btn', { 'aria-label': t('cb.no') }))),
      ...(c.friends.length ? c.friends.map((p) => pal(p, visit(p) ?? btn(t('pu.give'), () => { sfx.tap(); give(open, p.r, p.name); }, 'btn btn-sm'), h('button', { type: 'button', class: 'cb-dots', 'aria-label': p.name, onclick: () => void pick(p.name, [['pu.give', () => give(open, p.r, p.name), 'btn btn-go'], ['cb.drop', () => void act({ do: 'drop', r: p.r })()]]) }, svg(DOTS)))) : [h('p', { class: 'cb-none' }, t('cb.f.none'))]),
    ];
  };
  /** The card that leads to the bot, as long as there is one and he is not known there. */
  const telegram = (need: boolean): HTMLElement | string => {
    if (!c?.bot || c.tg) return '';
    // the link must be there before the tap: a page opened later than the finger is stopped by many telephones
    if (!code && !busy) window.setTimeout(() => { if (!code && !away) void load({ do: 'tg' }); }, 50);
    return h('section', { class: 'cb-box cb-tg' }, h('b', null, t('cb.tg.title')), h('p', null, need ? t('cb.tg.need') : t('cb.tg.text', num(TG_GIFT) + ' so‘m')), h('a', { class: 'btn btn-block' + (code ? '' : ' btn-off'), href: code ? `https://t.me/${c.bot}?start=${code}` : '#', target: '_blank', rel: 'noopener', onclick: (e: Event) => { if (!code) e.preventDefault(); else window.setTimeout(() => { code = ''; }, 1000); } }, t('cb.tg.go')));
  };

  // ---- the group ----
  const colours = (now: number, set: (i: number) => void): HTMLElement => h('div', { class: 'cb-cols' }, COLOURS.map((x, i) => h('button', { type: 'button', class: i === now ? 'on' : '', style: { background: x }, 'aria-label': t('cb.g.col') + ' ' + (i + 1), onclick: () => { sfx.tap(); set(i); } })));
  const without = (): (Node | string)[] => {
    if (!c) return [];
    if (make) {
      if (c.bot && !c.tg) return [telegram(true)];
      const tag = h('span', { class: 'cb-try' }), show = (): void => { clear(tag); tag.append(tagEl(form.tag || 'TAG', form.col), h('b', null, form.name || playerName())); };
      show();
      const field = (k: 'name' | 'tag', most: number): HTMLElement => h('label', null, t('cb.g.' + k), h('input', { type: 'text', value: form[k], maxLength: most, autocomplete: 'off', spellcheck: 'false', autocapitalize: k === 'tag' ? 'characters' : 'words', oninput: (e: Event) => { const el = e.target as HTMLInputElement; if (k === 'tag') el.value = el.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); form[k] = el.value; show(); } }));
      return [h('form', { class: 'cb-form', onsubmit: (e: Event) => { e.preventDefault(); void act({ do: 'make', ...form }, (d) => { if (d === 'ok') { make = false; sfx.fanfare(); toast(t('cb.g.made'), 'good', 3400); was = ''; draw(); } })(); } }, tag, field('name', 20), field('tag', 4), h('span', null, t('cb.g.col')), colours(form.col, (i) => { form.col = i; was = ''; draw(); }), openness(form.open, (v) => { form.open = v; was = ''; draw(); }), h('button', { type: 'submit', class: 'btn btn-go btn-lg btn-block' }, t('cb.g.make')))];
    }
    const list = c.best ?? [];
    return [c.card ? h('section', { class: 'cb-box' }, card(c.card, 0, true)) : '', h('p', { class: 'cb-note big' }, t('cb.g.text')), btn(t('cb.g.make'), () => { sfx.tap(); make = true; was = ''; draw(); }, 'btn btn-go btn-lg btn-block'),
      list.length ? h('h3', null, t('cb.g.find')) : '', ...list.map((g) => card(g, 0, true))];
  };
  const openness = (v: boolean, set: (v: boolean) => void): HTMLElement => h('div', { class: 'cb-part two' }, [true, false].map((x) => h('button', { type: 'button', class: x === v ? 'on' : '', onclick: () => { sfx.tap(); set(x); } }, t(x ? 'cb.g.open' : 'cb.g.shut'))));
  let tool = false;
  const group = (): (Node | string)[] => {
    const g = c?.group;
    if (!g) return without();
    const r = rank(g.xp), up = GROUP[r + 1], low = GROUP[r].xp;
    const man = (m: Member): HTMLElement => {
      const o: [string, () => void, string?][] = [], me = m.r === c!.me;
      if (!me && !isPal(m.r)) o.push(['cb.add', () => void act({ do: 'ask', r: m.r })()]);
      if (!me && g.role && !m.role) o.push(['cb.up', () => void act({ do: 'up', r: m.r })()]);
      if (!me && g.role === 2 && m.role === 1) o.push(['cb.down', () => void act({ do: 'down', r: m.r })()]);
      if (!me && g.role === 2) o.push(['cb.own', () => void act({ do: 'own', r: m.r })()]);
      if (!me && g.role > m.role) o.push(['cb.kick', () => void act({ do: 'kick', r: m.r })(), 'btn btn-bad']);
      return h('div', { class: 'cb-row' + (m.on ? ' on' : '') + (me ? ' me' : '') }, h('span', { class: 'cb-lv', html: badge(levelOf(m.n)) }), h('div', null, h('b', null, m.name, m.role ? h('span', { class: 'cb-role r' + m.role }, t('cb.r' + m.role)) : null), h('small', null, h('u', null), stand(m), ' · ', t('cb.g.wk', num(m.wk)))), me ? null : visit(m), o.length ? h('button', { type: 'button', class: 'cb-dots', 'aria-label': m.name, onclick: () => void pick(m.name, o) }, svg(DOTS)) : null);
    };
    const call = (k: Kind): HTMLElement => btn(t('cb.k.' + k), () => { if (!hand) return; s.close(); hand.call(k); }, 'btn btn-sm');
    const perk = (k: 'colour' | 'horn' | 'base' | 'hour', id: string): HTMLElement => h('li', { class: r >= MAY[k] ? 'have' : '' }, t('cb.p.' + id, MAY[k] + 1));
    return [
      h('section', { class: 'cb-card', style: { '--c': COLOURS[g.col] } }, h('div', { class: 'cb-top' }, tagEl(g.tag, g.col), h('div', null, h('b', null, g.name), h('small', null, t('cb.g.lv', r + 1) + ' · ' + t('cb.g.men', g.n, GROUP[r].most) + ' · ' + t('cb.g.on', g.on)))),
        h('div', { class: 'bar' }, h('i', { style: { width: (up ? Math.max(3, ((g.xp - low) / (up.xp - low)) * 100) : 100) + '%' } })), h('small', null, (up ? t('cb.g.next', num(up.xp - g.xp)) : t('cb.g.top')) + ' · ' + t('cb.g.wk', num(g.wk))),
        g.hour ? h('p', { class: 'cb-hour' }, t('cb.houron', Math.ceil(g.hour / 60_000))) : ''),
      h('div', { class: 'cb-call' }, h('b', null, t('cb.call')), hand ? h('div', null, call('race'), call('drag'), call('drift'), call('show'), call('tank'), ...FIELDS.map(call), btn(t('cb.meet'), () => { s.close(); hand!.meet(); }, 'btn btn-sm btn-go')) : h('p', { class: 'cb-note' }, t('cb.city'))),
      hand && g.base ? btn(t('cb.tobase'), () => { sfx.ok(); s.close(); hand!.drive(g.base![0], g.base![1], g.name); }, 'btn btn-block') : '',
      g.asks.length ? h('h3', null, t('cb.g.asks')) : '', ...g.asks.map((p) => pal(p, btn(t('cb.yes'), act({ do: 'let', r: p.r }), 'btn btn-sm btn-go'), btn(svg(ICON.close), act({ do: 'deny', r: p.r }), 'icon-btn', { 'aria-label': t('cb.no') }))),
      h('h3', null, t('cb.g.chat')),
      h('div', { class: 'cb-say' }, g.say.length ? g.say.slice(-30).map((m) => h('p', { class: m.r === c!.me ? 'own' : '', onclick: g.role || m.r === c!.me ? () => void pick(m.name, [['cb.hush', () => void act({ do: 'hush', m: m.id })()]]) : undefined }, h('b', null, m.name), ' ', m.text)) : h('p', { class: 'cb-none' }, t('cb.g.quiet'))),
      h('h3', null, t('cb.g.list')), ...g.list.map(man),
      btn([svg(ICON.share), t('cb.g.invite')], () => { void share(t('cb.g.msg', g.name), links.game() + '/?g=' + g.id + (mine().ref ? '&d=' + mine().ref : '')).then((ok) => { if (ok) shared(); }); }, 'btn btn-go btn-block'),
      h('button', { type: 'button', class: 'don-link', onclick: () => { sfx.tap(); tool = !tool; was = ''; draw(); } }, t('cb.g.set')),
      tool ? h('section', { class: 'cb-box cb-set' }, h('ul', null, perk('colour', 'col'), perk('horn', 'horn'), perk('base', 'base'), perk('hour', 'hour')),
        g.role ? openness(g.open, (v) => void act({ do: 'set', open: v })()) : '', g.role && r >= MAY.colour ? colours(g.col, (i) => void act({ do: 'set', col: i })()) : '',
        g.role && r >= MAY.base && hand ? btn(t('cb.base'), () => { const at = hand!.base(); if (at) void act({ do: 'base', x: at[0], z: at[1] })(); }, 'btn btn-block') : '', g.role && r >= MAY.hour && !g.had ? btn(t('cb.hour'), act({ do: 'hour' }), 'btn btn-go btn-block') : '',
        btn(t('cb.g.leave'), () => { void ask(t('cb.g.sure'), '', [{ label: t('cb.g.leave'), cls: 'btn btn-bad' }, { label: t('ui.cancel'), cls: 'btn' }]).then((n) => { if (n === 0) void act({ do: 'leave' })(); }); }, 'btn btn-ghost btn-block')) : '',
    ];
  };

  let kind = '';
  const bottom = (): void => {
    const k = page === 'friends' && c ? 'link' : page === 'group' && c?.group ? 'say' : '';
    if (k === kind && foot.childElementCount) return;
    kind = k;
    clear(foot);
    if (k === 'link') foot.append(btn([svg(ICON.share), t('cb.f.link')], () => { void share(t('cb.f.msg'), links.game() + '/?f=' + (c?.me ?? '')).then((ok) => { if (ok) shared(); }); }, 'btn btn-go btn-lg btn-block'));
    if (k === 'say') {
      const box = h('input', { type: 'text', maxLength: 160, placeholder: t('ch.say'), 'aria-label': t('cb.g.chat'), autocomplete: 'off', enterkeyhint: 'send' });
      foot.append(h('form', { class: 'ch-form', onsubmit: (e: Event) => { e.preventDefault(); const text = box.value.trim(); if (text) void act({ do: 'say', text }, (d) => { if (d === 'ok') { box.value = ''; const l = body.querySelector('.cb-say'); if (l) l.scrollTop = l.scrollHeight; } })(); } }, box, h('button', { type: 'submit', class: 'btn btn-go' }, t('ch.send'))));
    }
  };
  const draw = (): void => {
    const key = JSON.stringify([page, part, page === 'best' ? b : c, make, tool, form.col, form.open, code]);
    if (key === was) return;
    // whoever is filling in the form just now keeps what he has written
    if (make && was && document.activeElement?.closest('.cb-form input')) return;
    was = key;
    const y = body.scrollTop, l = body.querySelector('.cb-say'), low = !l || l.scrollHeight - l.scrollTop - l.clientHeight < 60, at = l?.scrollTop ?? 0;
    clear(body);
    body.append(...(page === 'best' ? best() : page === 'friends' ? friends() : group()).filter((x) => x !== ''));
    body.scrollTop = y;
    const n = body.querySelector('.cb-say');
    if (n) n.scrollTop = low ? n.scrollHeight : at;
    bottom(); head();
  };
  head();
  body.append(h('div', { class: 'boot-spin cb-wait' }));
  tell(0);
  window.setTimeout(() => void load(see ? { do: 'see', ...see } : {}), 300);
}

/** Somebody waits for an answer. */
export const waiting = (): boolean => news.asks > 0;
export function clubButton(cls: string, open: () => void, big = false): HTMLElement | null {
  if (!LIVE) return null;
  return h('button', { type: 'button', class: cls + (waiting() ? ' new' : ''), onclick: (e: Event) => { (e.currentTarget as HTMLElement).classList.remove('new'); open(); } }, svg(CLUB_ICON), h('b', null, t(big ? 'cb.title' : 'cb.best')));
}
/** Came by a friend's link or into a group: read once, when the page opens. */
export function invited(): { r?: string; id?: string } | null {
  const q = new URLSearchParams(location.search), r = q.get('f') ?? '', id = q.get('g') ?? '';
  if (!r && !id) return null;
  q.delete('f'); q.delete('g');
  const s = q.toString();
  history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
  return /^[2-9A-Z]{7}$/.test(r) ? { r } : /^[2-9A-Z]{6}$/.test(id) ? { id } : null;
}
