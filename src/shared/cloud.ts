// The game goes with the player to another phone. No sign-up: as soon as there is something to lose, the server
// (server/src/saves.ts) keeps a copy and gives it a simple code, a word and four digits. Whoever types the code on another
// device goes on there. The copy is renewed every few minutes and when the page is left.
import { btn, h } from './dom';
import { addTable, num, som, t } from './i18n';
import { sfx } from './audio';
import { LIVE, deviceId, keepMine, mine } from './count';
import { adopt, begun, packed, parcels } from './store';
import { sheet, toast, type SheetOpts, type Sheet } from './ui';

addTable({
  'cl.row': ['O‘yinni boshqa telefonda davom ettirish', 'Продолжить на другом телефоне', 'Go on with another phone'],
  'cl.title': ['Sizning kodingiz', 'Ваш код', 'Your code'],
  'cl.text': ['O‘yiningiz o‘zi saqlanib boradi. Boshqa telefon yoki kompyuterda shu kodni yozing: pul, mashina va daraja bilan davom etasiz.', 'Игра сохраняется сама. Введите этот код на другом телефоне или компьютере и продолжите с теми же деньгами, машинами и уровнем.', 'The game is saved by itself. Type this code on another phone or computer and go on with the same money, cars and level.'],
  'cl.keep': ['Kodni hech kimga bermang: kim bilsa, o‘yiningizni ochadi.', 'Никому не давайте код: кто его знает, откроет вашу игру.', 'Give the code to nobody: whoever knows it can open your game.'],
  'cl.copy': ['Kodni nusxalash', 'Скопировать код', 'Copy the code'],
  'cl.copied': ['Kod nusxalandi', 'Код скопирован', 'Code copied'],
  'cl.none': ['Birinchi posilkani yetkazing: kod o‘zi paydo bo‘ladi.', 'Доставьте первую посылку, и код появится сам.', 'Deliver your first parcel and the code appears by itself.'],
  'cl.have': ['Boshqa telefondagi kodingiz bormi?', 'Есть код с другого телефона?', 'Do you have a code from another phone?'],
  'cl.ph': ['Masalan: OLMA 4821', 'Например: OLMA 4821', 'For example: OLMA 4821'],
  'cl.go': ['Davom etish', 'Продолжить', 'Go on'],
  'cl.wrong': ['Bunday kod topilmadi. Harf va raqamlarni tekshiring.', 'Такого кода нет. Проверьте буквы и цифры.', 'There is no such code. Check the letters and digits.'],
  'cl.wait': ['Juda ko‘p urinish. Bir soatdan keyin qayta urinib ko‘ring.', 'Слишком много попыток. Попробуйте через час.', 'Too many tries. Try again in an hour.'],
  'cl.net': ['Internet bilan muammo. Birozdan keyin urinib ko‘ring.', 'Нет связи. Попробуйте чуть позже.', 'No connection. Try again in a moment.'],
  'cl.two': ['Qaysi o‘yinni qoldiramiz?', 'Какую игру оставить?', 'Which game do you want to keep?'],
  'cl.two.text': ['Bu o‘yin boshqa telefonda ham o‘ynalgan.', 'В эту игру играли и на другом телефоне.', 'This game has been played on another phone too.'],
  'cl.there': ['Koddagi o‘yin · {0} ta posilka', 'Игра по коду · посылок: {0}', 'The game behind the code · {0} parcels'],
  'cl.here': ['Shu telefondagi · {0} ta posilka', 'Игра на этом телефоне · посылок: {0}', 'The game on this phone · {0} parcels'],
  'cl.new': ['O‘yiningiz saqlandi. Kod: {0}', 'Игра сохранена. Код: {0}', 'Your game is saved. Code: {0}'],
  'cl.done': ['Xush kelibsiz! O‘yiningiz shu yerda.', 'С возвращением! Ваша игра здесь.', 'Welcome back! Your game is here.'],
});
void som;

interface Answer { c?: string; r?: number; n?: number; d?: string; no?: string; same?: boolean }
type Open = (c: (Node | string)[], o: SheetOpts) => Sheet;
const EVERY = 120_000;
let last = '', at = 0, busy = false, asking = false;

export const pretty = (c: string): string => c.replace(/(\d+)$/, ' $1');
export const code = (): string => (LIVE ? pretty(mine().c ?? '') : '');

// ---- small enough to send while the page is being closed ----
const b64 = (u: Uint8Array): string => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const through = async (u: Uint8Array<ArrayBuffer>, x: GenericTransformStream): Promise<Uint8Array<ArrayBuffer>> => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(x as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());
async function pack(s: string): Promise<string> { const u = new TextEncoder().encode(s); return b64('CompressionStream' in window ? await through(u, new CompressionStream('gzip')) : u); }
async function unpack(s: string): Promise<string> { const u = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); return new TextDecoder().decode(u[0] === 0x1f && u[1] === 0x8b ? await through(u, new DecompressionStream('gzip')) : u); }
async function ask(path: string, x: object): Promise<{ status: number; a: Answer }> {
  const body = JSON.stringify({ i: deviceId(), ...x }), r = await fetch(LIVE + path, { method: 'POST', body, keepalive: body.length < 60_000 });
  return { status: r.status, a: (await r.json()) as Answer };
}

async function push(force = false): Promise<void> {
  if (!LIVE || busy || asking || !begun()) return;
  const now = packed();
  if (now === last && !force) return;
  busy = true; at = Date.now();
  try {
    const m = mine(), first = !m.c, { status, a } = await ask('/save', { c: m.c, r: m.r, n: parcels(), d: await pack(now), ...(force ? { f: 1 } : {}) });
    if (status === 200 && a.c) {
      last = now;
      keepMine({ c: a.c, r: a.r });
      if (first) toast(t('cl.new', pretty(a.c)), 'good', 6000);
    } else if (status === 409) void which(a);
  } catch { /* no net: next time */ } finally { busy = false; }
}

/** The page is going away: there is no time to pack anything, nor to hear an answer. */
function leave(): void {
  if (busy || asking || !begun()) return;
  const now = packed(), m = mine();
  if (now === last) return;
  const d = b64(new TextEncoder().encode(now));
  if (d.length < 39_000 && navigator.sendBeacon?.(LIVE + '/save', JSON.stringify({ i: deviceId(), c: m.c, r: m.r, n: parcels(), d }))) { last = now; at = Date.now(); }
}

async function take(a: Answer): Promise<boolean> {
  try { if (!a.d || !adopt(await unpack(a.d))) return false; } catch { return false; }
  keepMine({ c: a.c, r: a.r });
  asking = true; // nothing is sent from the old page any more
  sfx.fanfare();
  toast(t('cl.done'), 'good', 2500);
  window.setTimeout(() => { if (location.hash !== '#/' && location.hash) history.replaceState(null, '', location.pathname + '#/'); location.reload(); }, 900);
  return true;
}

/** Two games want the same place: the player says which one is his. */
function which(a: Answer, open: Open = sheet): Promise<void> {
  if (asking) return Promise.resolve();
  // nothing here worth asking about
  if (!begun()) return take(a).then(() => undefined);
  asking = true;
  return new Promise((done) => {
    let s: Sheet | null = null;
    s = open([
      h('p', { class: 'sheet-text' }, t('cl.two.text')),
      btn(t('cl.there', num(a.n ?? 0)), () => { asking = false; s?.close(); void take(a).then(() => done()); }, 'btn btn-primary btn-block'),
      btn(t('cl.here', num(parcels())), () => { asking = false; s?.close(); keepMine({ c: a.c }); void push(true).then(done); }, 'btn btn-block'),
    ], { title: t('cl.two') });
  });
}

/** Opens the game behind a code. Resolves with what went wrong, or '' if it worked. */
async function enter(typed: string, open: Open): Promise<string> {
  try {
    const { status, a } = await ask('/load', { c: typed });
    if (status === 429) return t('cl.wait');
    if (status !== 200 || !a.d) return t('cl.wrong');
    if (begun() && a.c !== mine().c) await which(a, open); else if (!(await take(a))) return t('cl.wrong');
    return '';
  } catch { return t('cl.net'); }
}

/** The sheet with the player's code, and the field for one from elsewhere. */
export function openCloud(open: Open = sheet, typed = ''): void {
  if (!LIVE) return;
  sfx.tap();
  const said = h('p', { class: 'cheat-say bad', 'aria-live': 'polite' }), mineBox = h('div', { class: 'cl-mine' });
  const inp = h('input', { type: 'text', class: 'name-own cheat-in', maxLength: 24, value: typed, placeholder: t('cl.ph'), 'aria-label': t('cl.have'), autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', onkeydown: (e: Event) => { e.stopPropagation(); if ((e as KeyboardEvent).key === 'Enter') go(); } });
  const go = (): void => { if (!inp.value.trim()) return; said.textContent = '…'; void enter(inp.value, open).then((r) => { said.textContent = r; if (r) sfx.bad(); }); };
  const draw = (): void => {
    const c = code();
    mineBox.replaceChildren(...(c ? [h('p', { class: 'sheet-text' }, t('cl.text')), h('b', { class: 'cl-code' }, c), btn(t('cl.copy'), () => { void navigator.clipboard?.writeText(c).then(() => { sfx.ok(); toast(t('cl.copied'), 'good'); }); }, 'btn btn-block'), h('small', null, t('cl.keep'))] : [h('p', { class: 'sheet-text' }, t('cl.none'))]));
  };
  draw();
  if (!code()) void push().then(draw);
  open([mineBox, h('h3', { class: 'cl-have' }, t('cl.have')), h('div', { class: 'name-row' }, inp, btn(t('cl.go'), go, 'btn btn-go')), said], { title: t('cl.title'), dismissable: true });
}

/** Begins to keep watch; `idle` says whether the page may be loaded anew without spoiling a game. */
export function startCloud(idle: () => boolean): void {
  if (!LIVE) return;
  const link = location.hash.match(/^#\/kod\/([A-Za-z]{3,12}[ -]?\d{4})/)?.[1];
  if (link) { history.replaceState(null, '', location.pathname + '#/'); openCloud(sheet, link.toUpperCase()); }
  const m = mine();
  if (m.c && !link) void ask('/load', { c: m.c, r: m.r ?? 0 }).then(({ status, a }) => {
    if (status !== 200 || a.same || !a.d) return;
    // played on elsewhere since: if this one stood still meanwhile there is nothing to ask
    if (idle() && (a.n ?? 0) >= parcels()) void take(a); else void which(a);
  }).catch(() => undefined);
  window.setInterval(() => { if (!document.hidden && Date.now() - at > (mine().c ? EVERY : 5000)) void push(); }, 10_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
  window.addEventListener('pagehide', leave);
}
