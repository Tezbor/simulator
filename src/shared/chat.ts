// The players' chat: read by everybody, written by whoever has delivered a few parcels, kept clean by the players
// themselves (server/src/chat.ts). The admin's messages look like nobody else's and stay at the top. He signs in at #/admin.
import '../styles/chat.css';
import type { Shown } from '../../server/src/wire';
import { btn, clear, h, svg } from './dom';
import { addTable, getLang, num, t, tr } from './i18n';
import { sfx } from './audio';
import { LIVE, deviceId, keepMine, mine, news, tell } from './count';
import { groupLink } from './friends';
import { askName, playerName } from './name';
import { parcels, save } from './store';
import { PLACE_NAME } from '../courier/place';
import { isPlace, type Place } from '../../server/src/wire';
import { badge, levelName, levelOf } from '../courier/levels';
import { ask, ICON, sheet, toast, type Sheet, type SheetOpts } from './ui';

const FACES = ['❤️', '😂', '🔥', '👏', '😮'], WRITE = 3;
addTable({
  'ch.title': ['O‘yinchilar chati', 'Чат игроков', 'Players’ chat'], 'ch.open': ['Chat', 'Чат', 'Chat'],
  'ch.note': ['Bolalar ham o‘qiydi: telefon, manzil va havola yozmang. Yomon xabarni pastga ovoz bilan yashiramiz.', 'Читают и дети: без телефонов, адресов и ссылок. Плохое сообщение скрываем голосами «против».', 'Children read this too: no phone numbers, addresses or links. Bad messages are voted away.'],
  'ch.all': ['Hamma shaharlar', 'Все города', 'All cities'],
  'ch.say': ['Xabar yozing…', 'Напишите сообщение…', 'Write a message…'], 'ch.send': ['Yuborish', 'Отправить', 'Send'],
  'ch.few1': ['Ovoz berish uchun 1 ta posilka yetkazing', 'Чтобы голосовать, доставьте 1 посылку', 'Deliver 1 parcel to vote'],
  'ch.few3': ['Yozish uchun {0} ta posilka yetkazing. Hozir: {1}', 'Чтобы писать, доставьте посылок: {0}. Сейчас: {1}', 'Deliver {0} parcels to write. So far: {1}'],
  'ch.none': ['Hali xabar yo‘q. Birinchi bo‘ling!', 'Сообщений пока нет. Будьте первым!', 'No messages yet. Be the first!'], 'ch.net': ['Chat ochilmadi. Internetni tekshiring.', 'Чат не открылся. Проверьте интернет.', 'The chat did not open. Check your connection.'],
  'ch.hid': ['O‘yinchilar bu xabarni yashirdi', 'Игроки скрыли это сообщение', 'Players have hidden this message'], 'ch.gone': ['Olib tashlangan', 'Удалено', 'Removed'],
  'ch.admin': ['Admin', 'Админ', 'Admin'], 'ch.pinned': ['Muhim', 'Важное', 'Pinned'], 'ch.reply': ['Javob berish', 'Ответить', 'Reply'], 'ch.mute': ['Bu o‘yinchini ko‘rmaslik', 'Не показывать этого игрока', 'Hide this player'], 'ch.back': ['Yashirilganlarni ko‘rsatish ({0})', 'Показать скрытых ({0})', 'Show hidden players ({0})'],
  'ch.pin': ['Tepaga qadash', 'Закрепить', 'Pin'], 'ch.unpin': ['Tepadan olish', 'Открепить', 'Unpin'], 'ch.off': ['Xabarni olib tashlash', 'Удалить сообщение', 'Remove message'], 'ch.on': ['Xabarni qaytarish', 'Вернуть сообщение', 'Bring it back'],
  'ch.top': ['Hammaga e’lon: tepada tursin', 'Объявление всем: закрепить сверху', 'Announcement: keep it at the top'], 'ch.asAdmin': ['Admin sifatida yozasiz', 'Вы пишете как админ', 'You write as the admin'],
  'ch.pass': ['Admin paroli', 'Пароль админа', 'Admin password'], 'ch.in': ['Kirish', 'Войти', 'Sign in'], 'ch.out': ['Admin rejimidan chiqish', 'Выйти из режима админа', 'Leave admin mode'], 'ch.hello': ['Siz endi adminsiz', 'Вы теперь админ', 'You are the admin now'],
  'ch.for': ['Yoqdi', 'За', 'Like'], 'ch.against': ['Yoqmadi', 'Против', 'Dislike'], 'ch.face': ['Reaksiya', 'Реакция', 'React'], 'ch.more': ['Yana', 'Ещё', 'More'],
  'ch.no.name': ['Avval o‘zingizga ism tanlang', 'Сначала выберите себе имя', 'Choose a name first'], 'ch.no.slow': ['Sekinroq, bir oz kuting', 'Помедленнее, подождите немного', 'Slow down a little'], 'ch.no.silent': ['O‘yinchilar xabarlaringizni yashirdi. Bir soat dam oling.', 'Игроки скрыли ваши сообщения. Отдохните час.', 'Players have hidden your messages. Take an hour off.'],
  'ch.no.again': ['Buni hozirgina yozdingiz', 'Вы только что это писали', 'You have just written that'], 'ch.no.private': ['Telefon, karta va havola yozib bo‘lmaydi', 'Нельзя писать телефоны, карты и ссылки', 'No phone numbers, cards or links'], 'ch.no.rude': ['Iltimos, chiroyli gapiring', 'Пожалуйста, без грубостей', 'Please be polite'],
  'ch.no.wrong': ['Parol noto‘g‘ri', 'Неверный пароль', 'Wrong password'], 'ch.no.gone': ['Bu xabar endi yo‘q', 'Этого сообщения уже нет', 'That message is gone'],
});

interface Answer { did: string; me: string; n: number; elder: boolean; silent: number; list: Shown[]; boss?: true; pass?: string }
const QUIET = 'tezbor.simulator.quiet', SEEN = 'tezbor.simulator.chat';
const read = <T>(k: string, or: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? or; } catch { return or; } };
const keep = (k: string, v: unknown): void => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* until the page is closed */ } };

/** the city he works in: he reads and writes there */
const home = (): Place => { const c = save().courier.city; return isPlace(c) ? c : 'toshkent'; };
async function call(x: object = {}): Promise<Answer> {
  const r = await fetch(LIVE + '/chat', { method: 'POST', body: JSON.stringify({ i: deviceId(), n: playerName(), at: home(), ...(mine().k ? { k: mine().k } : {}), ...x }) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as Answer;
}
/** Is there something he has not read? */
export const unread = (): boolean => !!news.chat && news.chat > read(SEEN, 0);
const BUBBLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H10l-4 4v-4H4z"/><path d="M8 9h8M8 12h5"/></svg>';
export const CHAT_ICON = BUBBLE;
const ARROW = (up: boolean): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${up ? 'M12 19V5M6 11l6-6 6 6' : 'M12 5v14M6 13l6 6 6-6'}"/></svg>`;
const DOTS = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.500 14.500a4.500 4.500 0 0 0 7 0M9 9.500v.1M15 9.500v.1"/></svg>'.replace(/500/g, '5');

let shown: Sheet | null = null;
/** `open`: how the game shows a page, so that it waits meanwhile. */
export function openChat(open: (c: (Node | string)[], o: SheetOpts) => Sheet = sheet, admin = false): void {
  if (!LIVE || shown) return;
  let a: Answer | null = null, re: Shown | null = null, timer = 0, faces = 0, was = '', away = false, gate = admin, busy = false, turn = 0, wide = false;
  let quiet = new Set(read<string[]>(QUIET, []));
  const top = h('div', { class: 'ch-top' }), list = h('div', { class: 'ch-list', role: 'log' }), foot = h('div', { class: 'ch-foot' });
  const tab = (all: boolean): HTMLButtonElement => h('button', { type: 'button', class: all === wide ? 'on' : '', 'aria-pressed': String(all === wide), onclick: () => { if (wide === all) return; sfx.tap(); wide = all; was = ''; [...tabs.children].forEach((e, i) => { e.classList.toggle('on', !!i === wide); e.setAttribute('aria-pressed', String(!!i === wide)); }); void send(); } }, all ? t('ch.all') : tr(PLACE_NAME[home()]));
  const tabs = h('div', { class: 'ch-tabs' }, tab(false), tab(true));
  const s = open([h('div', { class: 'ch' }, tabs, top, list, foot)], { title: t('ch.title'), dismissable: true, cls: 'chat-sheet', onClose: () => { away = true; shown = null; window.clearTimeout(timer); document.removeEventListener('visibilitychange', wake); } });
  shown = s;
  const few = (): boolean => !!a && !a.boss && a.n < 1;
  const time = (ms: number): string => { const d = new Date(ms), day = d.toDateString() !== new Date().toDateString(); return d.toLocaleString(getLang() === 'ru' ? 'ru-RU' : 'en-GB', { hour: '2-digit', minute: '2-digit', ...(day ? { day: 'numeric', month: 'numeric' } : {}) }); };

  /** Asks the server, `x`: with something to do. */
  const send = async (x?: object): Promise<string> => {
    window.clearTimeout(timer);
    const my = ++turn;
    try {
      const r = await call({ ...x, ...(wide ? {} : { in: home() }) });
      if (away) return r.did;
      if (my === turn) { a = r; draw(); }
      if (r.did && r.did !== 'ok') { sfx.bad(); toast(r.did === 'few' ? (r.n < 1 ? t('ch.few1') : t('ch.few3', WRITE, r.n)) : t('ch.no.' + r.did), 'bad', 3200); }
      return r.did;
    } catch { if (!a) { clear(list); list.append(h('p', { class: 'ch-none' }, t('ch.net'))); } return 'net'; } finally { if (!away) { window.clearTimeout(timer); timer = window.setTimeout(() => { if (!document.hidden) void send(); }, 4000); } }
  };
  const wake = (): void => { if (!document.hidden && !away) void send(); };
  document.addEventListener('visibilitychange', wake);

  const menu = async (m: Shown): Promise<void> => {
    const o: [string, () => void][] = [];
    if (!m.hid) o.push(['ch.reply', () => { re = m; draw(true); foot.querySelector('input')?.focus(); }]);
    if (a?.boss) { o.push([m.pin ? 'ch.unpin' : 'ch.pin', () => void send({ do: 'pin', id: m.id, v: m.pin ? 0 : 1 })], [m.hid ? 'ch.on' : 'ch.off', () => void send({ do: 'off', id: m.id, v: m.hid ? 0 : 1 })]); }
    if (!m.adm && m.by !== a?.me) o.push(['ch.mute', () => { quiet.add(m.by); keep(QUIET, [...quiet].slice(-100)); draw(true); }]);
    if (!o.length) return;
    const n = await ask(m.adm ? t('ch.admin') : m.name, m.text, [...o.map(([k]) => ({ label: t(k), cls: 'btn' })), { label: t('ui.close'), cls: 'btn btn-ghost' }]);
    o[n]?.[1]();
  };
  const row = (m: Shown, pinned = false): HTMLElement => {
    const own = m.by === a?.me, lv = levelOf(m.n), q = m.re ? a!.list.find((x) => x.id === m.re) : undefined;
    const head = m.adm ? h('div', { class: 'ch-head' }, h('b', null, 'Tezbor'), h('span', { class: 'ch-adm' }, t('ch.admin')), h('time', null, time(m.t)))
      : h('div', { class: 'ch-head' }, h('b', null, m.name), h('small', null, levelName(lv) + (wide && isPlace(m.at) ? ' · ' + tr(PLACE_NAME[m.at]) : '')), h('time', null, time(m.t)));
    if (m.hid && !a?.boss) return h('div', { class: 'ch-m hid' }, h('p', null, t('ch.hid')));
    const vote = (v: number) => () => { if (few()) { sfx.bad(); toast(t('ch.few1'), 'info', 2600); return; } sfx.tap(); void send({ do: 'vote', id: m.id, v: m.my === v ? 0 : v }); };
    const face = (i: number) => () => { faces = 0; if (few()) { sfx.bad(); toast(t('ch.few1'), 'info', 2600); return; } sfx.tap(); void send({ do: 'face', id: m.id, v: i }); };
    return h('div', { class: 'ch-m' + (own ? ' own' : '') + (m.adm ? ' adm' : '') + (pinned ? ' pinned' : '') + (m.hid ? ' off' : '') },
      m.adm ? h('span', { class: 'ch-star' }, '★') : h('span', { class: 'ch-lv', html: badge(lv) }),
      h('div', { class: 'ch-b' }, pinned ? h('small', { class: 'ch-pin' }, '📌 ' + t('ch.pinned')) : null, head, q && !q.hid ? h('q', null, h('b', null, q.adm ? t('ch.admin') : q.name), ' ', q.text.slice(0, 70)) : null, h('p', null, m.text), m.hid ? h('small', { class: 'ch-pin' }, t('ch.gone')) : null,
        h('div', { class: 'ch-act' },
          own && !a?.boss ? h('span', { class: 'ch-sum' }, svg(ARROW(true)), num(m.up)) : m.adm ? null : [h('button', { type: 'button', class: 'ch-v' + (m.my > 0 ? ' yes' : ''), 'aria-label': t('ch.for'), onclick: vote(1) }, svg(ARROW(true)), h('b', null, num(m.up))), h('button', { type: 'button', class: 'ch-v' + (m.my < 0 ? ' no' : ''), 'aria-label': t('ch.against'), onclick: vote(-1) }, svg(ARROW(false)))],
          m.faces.map((n, i) => (n ? h('button', { type: 'button', class: 'ch-f' + (m.face === i ? ' on' : ''), onclick: face(i) }, FACES[i], ' ', num(n)) : null)),
          h('button', { type: 'button', class: 'ch-v', 'aria-label': t('ch.face'), onclick: () => { sfx.tap(); faces = faces === m.id ? 0 : m.id; draw(true); } }, svg(PLUS)),
          h('button', { type: 'button', class: 'ch-v', 'aria-label': t('ch.more'), onclick: () => { sfx.tap(); void menu(m); } }, svg(DOTS))),
        faces === m.id ? h('div', { class: 'ch-faces' }, FACES.map((f, i) => h('button', { type: 'button', class: m.face === i ? 'on' : '', onclick: face(i) }, f))) : null));
  };

  const draw = (now = false): void => {
    if (!a) return;
    const all = a.list.filter((m) => !quiet.has(m.by) || m.adm), key = JSON.stringify([all, faces, a.boss, a.n, a.silent]);
    if (!now && key === was) return;
    const first = !was, low = list.scrollHeight - list.scrollTop - list.clientHeight < 90;
    was = key;
    clear(list); clear(top);
    const pins = all.filter((m) => m.pin).sort((x, y) => y.id - x.id), rest = all.filter((m) => !m.pin);
    top.append(...pins.slice(0, 3).map((m) => row(m, true)));
    list.append(h('p', { class: 'ch-note' }, t('ch.note')), groupLink());
    if (quiet.size) list.append(h('button', { type: 'button', class: 'don-link', onclick: () => { quiet = new Set(); keep(QUIET, []); draw(true); } }, t('ch.back', quiet.size)));
    list.append(...(rest.length || pins.length ? [...pins.slice(3), ...rest].map((m) => row(m)) : [h('p', { class: 'ch-none' }, t('ch.none'))]));
    if (first || low) list.scrollTop = list.scrollHeight;
    keep(SEEN, Math.max(news.chat, a.list.at(-1)?.id ?? 0));
    bottom();
  };

  let kind = '';
  const bottom = (): void => {
    const k = gate && !a?.boss ? 'gate' : a?.boss ? 'boss' : a!.n >= WRITE ? 'say' : 'few', next = k + (re?.id ?? '') + (k === 'few' ? a!.n : '');
    // whoever is typing just now must not lose his words
    if (kind === next) return;
    const old = foot.querySelector('input')?.value ?? '', same = kind.replace(/\d+$/, '') === k;
    kind = next;
    clear(foot);
    if (k === 'few') { foot.append(h('p', { class: 'ch-few' }, t('ch.few3', WRITE, a!.n)), h('div', { class: 'bar' }, h('i', { style: { width: (a!.n / WRITE) * 100 + '%' } }))); return; }
    const box = h('input', { type: k === 'gate' ? 'password' : 'text', maxLength: k === 'boss' ? 400 : 160, placeholder: t(k === 'gate' ? 'ch.pass' : 'ch.say'), 'aria-label': t(k === 'gate' ? 'ch.pass' : 'ch.say'), autocomplete: k === 'gate' ? 'current-password' : 'off', enterkeyhint: 'send' });
    if (same) box.value = old;
    const pin = h('input', { type: 'checkbox' });
    const go = async (e: Event): Promise<void> => {
      e.preventDefault();
      const text = box.value.trim();
      if (!text || busy) return;
      busy = true;
      try {
        if (k === 'gate') {
          const r = await call({ do: 'enter', text, ...(wide ? {} : { in: home() }) });
          box.value = '';
          if (!r.pass) { sfx.bad(); toast(t('ch.no.' + (r.did === 'few' ? 'slow' : 'wrong')), 'bad', 3000); if (r.did === 'few') tell(0); return; }
          keepMine({ k: r.pass }); gate = false; a = r; sfx.fanfare(); toast(t('ch.hello'), 'good', 3000); draw(true);
          return;
        }
        if (k === 'say' && !playerName()) { await askName(sheet); if (!playerName()) return; }
        const did = await send({ do: 'say', text, ...(re ? { re: re.id } : {}), ...(k === 'boss' && pin.checked ? { pin: 1 } : {}) });
        if (did === 'ok') { sfx.ok(); box.value = ''; pin.checked = false; re = null; bottom(); list.scrollTop = list.scrollHeight; } else if (did === 'name') { await askName(sheet); } else if (did === 'net') toast(t('ch.net'), 'bad', 3000);
      } catch { toast(t('ch.net'), 'bad', 3000); } finally { busy = false; }
    };
    if (re) foot.append(h('div', { class: 'ch-re' }, h('span', null, t('ch.reply') + ': ', h('b', null, re.adm ? t('ch.admin') : re.name), ' ', re.text.slice(0, 50)), btn(svg(ICON.close), () => { re = null; bottom(); }, 'icon-btn', { 'aria-label': t('ui.close') })));
    if (k === 'boss') foot.append(h('div', { class: 'ch-boss' }, h('label', null, pin, t('ch.top')), h('button', { type: 'button', class: 'don-link', onclick: () => { keepMine({ k: undefined }); void send().then(() => draw(true)); } }, t('ch.out'))));
    foot.append(h('form', { class: 'ch-form', onsubmit: (e: Event) => void go(e) }, box, h('button', { type: 'submit', class: 'btn btn-go' }, t(k === 'gate' ? 'ch.in' : 'ch.send'))));
  };
  list.append(h('div', { class: 'boot-spin ch-wait' }));
  // the counter has to know him, and his parcels, before he can say anything
  tell(0);
  window.setTimeout(() => void send(), 350);
}

/** A button that shows whether there is something new. */
export function chatButton(cls: string, open: () => void): HTMLElement | null {
  if (!LIVE) return null;
  return h('button', { type: 'button', class: cls + (unread() ? ' new' : ''), onclick: (e: Event) => { (e.currentTarget as HTMLElement).classList.remove('new'); sfx.tap(); open(); } }, svg(BUBBLE), h('b', null, t('ch.open')));
}
