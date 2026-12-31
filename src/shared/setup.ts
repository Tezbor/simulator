// The player's own corner, the same in every game: his name, the voices, secret codes, and starting all over.
import { hasTapes } from './recorded';
import '../styles/setup.css';
import { addTable, t } from './i18n';
import { btn, clear, h, svg } from './dom';
import { code, openCloud } from './cloud';
import { LIVE } from './count';
import { persist, resetGame, resetProgress, save } from './store';
import { setSound, sfx } from './audio';
import { askName, playerName } from './name';
import { donateLink } from './donate';
import { promo } from './purse';
import { CHEATS, isCheat, typeCheat, type Live, type Part } from './cheats';
import { ICON, sheet, toast, type Sheet, type SheetOpts } from './ui';

addTable({
  'set.name': ['Ismingiz', 'Ваше имя', 'Your name'],
  'set.noName': ['Tanlanmagan', 'Не выбрано', 'Not chosen'],
  'set.cheats': ['Promokod', 'Промокод', 'Promo code'],
  'set.voices': ['Odamlar ovozi', 'Голоса людей', 'Voices'],
  'set.words': ['Gaplar matni', 'Текст реплик', 'Words on screen'],
  'set.keys': ['Tugmalar', 'Клавиши', 'Keys'],
  'set.on': ['Yoniq', 'Вкл.', 'On'],
  'set.off': ['O‘chiq', 'Выкл.', 'Off'],
  'reset.btn': ['O‘yinni noldan boshlash', 'Начать игру с нуля', 'Start the game from zero'],
  'reset.short': ['Noldan boshlash', 'Начать с нуля', 'Start from zero'],
  'reset.title': ['Noldan boshlaymizmi?', 'Начать с нуля?', 'Start from zero?'],
  'reset.text': ['Pul, qarzlar, mashinalar, uy va yutuqlar o‘chadi. Ism, til va sozlamalar qoladi. Ortga qaytarib bo‘lmaydi.', 'Деньги, долги, машины, жильё и достижения удалятся. Имя, язык и настройки останутся. Вернуть будет нельзя.', 'Money, debts, cars, home and achievements are erased. Your name, language and settings stay. This cannot be undone.'],
  'reset.this': ['Faqat shu o‘yin', 'Только эта игра', 'Only this game'],
  'reset.all': ['Hamma o‘yinlar', 'Все игры', 'All the games'],
  'reset.courier': ['Fargo Kuryer', 'Fargo Kuryer', 'Fargo Kuryer'],
  'reset.depo': ['Depo+', 'Depo+', 'Depo+'],
  'reset.tezride': ['Tezride', 'Tezride', 'Tezride'],
  'reset.story': ['Bitta posilkadan', 'С одной посылки', 'From a single parcel'],
  'reset.done': ['Hammasi noldan!', 'Всё с нуля!', 'A fresh start!'],
});

export interface SetupOpts {
  /** the game that is open, null on the start page */
  part: Part | null;
  /** how a sheet is put up there, so that the game stands still behind it */
  open?: (c: (Node | string)[], o: SheetOpts) => Sheet;
  /** what a code does to the shift that is being driven */
  live?: Live;
  /** the purse or the name may be another one now */
  changed?: () => void;
  /** what the keys do, for whoever has a keyboard */
  keys?: () => [string, string][];
}

/** Asks which game, erases it, and begins on a fresh page: nothing of the old life is left in memory. */
export async function askReset(part: Part | null, open: NonNullable<SetupOpts['open']> = sheet): Promise<void> {
  // the story and the city are one Fargo: whoever starts one from zero starts both
  const mine = part === 'story' ? 'courier' : part, parts: (Part | 'all')[] = mine ? [mine, 'all'] : ['all', 'courier', 'depo', 'tezride'];
  const what = await new Promise<Part | 'all' | null>((done) => {
    const s = open([
      h('p', { class: 'sheet-text' }, t('reset.text')),
      h('div', { class: 'sheet-actions' },
        ...parts.map((p, i) => btn(p === 'all' ? t('reset.all') : part ? t('reset.this') + ' · ' + t('reset.' + p) : t('reset.' + p), () => { done(p); s.close(); }, 'btn' + (i === 0 ? ' btn-danger' : ''))),
        btn(t('ui.cancel'), () => { sfx.tap(); done(null); s.close(); }, 'btn btn-ghost')),
    ], { title: t('reset.title') });
  });
  if (!what) return;
  if (what === 'all') resetProgress(); else resetGame(what);
  sfx.lost();
  toast(t('reset.done'), 'good');
  window.setTimeout(() => location.reload(), 650);
}

/** Types a secret word in. */
export function openCheats(o: SetupOpts): void {
  const open = o.open ?? sheet, inp = h('input', { type: 'text', class: 'name-own cheat-in', maxLength: 24, placeholder: t('cheat.ph'), 'aria-label': t('cheat.ph'), autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', onkeydown: (e: Event) => { if ((e as KeyboardEvent).key === 'Enter') go(inp.value); } });
  const known = h('div', { class: 'cheat-known' }), said = h('p', { class: 'cheat-say', 'aria-live': 'polite' });
  const list = (): void => {
    clear(known);
    const have = CHEATS.filter((c) => save().codes.includes(c.id) && !['money', 'rich', 'cars'].includes(c.id));
    if (have.length) known.append(h('small', null, t('cheat.found')), h('div', null, have.map((c) => btn(c.code, () => go(c.code), 'name-chip'))));
    else known.append(h('small', null, t('cheat.hint')));
  };
  const go = (text: string): void => {
    if (!text.trim()) return;
    if (!isCheat(text)) {
      said.textContent = '…'; said.className = 'cheat-say';
      void promo(text).then((r) => { said.textContent = r.say; said.className = 'cheat-say ' + (r.ok ? 'good' : 'bad'); if (r.ok) { sfx.fanfare(); inp.value = ''; o.changed?.(); } else sfx.bad(); });
      return;
    }
    const r = typeCheat(text, o.part, o.live);
    said.textContent = r.say;
    said.className = 'cheat-say ' + (r.ok ? 'good' : 'bad');
    if (r.ok) { sfx.fanfare(); inp.value = ''; toast(r.say, 'good', 4200); o.changed?.(); } else sfx.bad();
    list();
  };
  list();
  open([h('p', { class: 'sheet-text' }, t('cheat.text')), h('div', { class: 'name-row' }, inp, btn(t('cheat.go'), () => go(inp.value), 'btn btn-go')), said, known], { title: t('cheat.title'), dismissable: true });
}

export function openSetup(o: SetupOpts): void {
  const open = o.open ?? sheet, set = save().settings;
  sfx.tap();
  const row = (label: string, value: string | Node, run: () => void, cls = ''): HTMLElement => h('button', { type: 'button', class: 'set-row ' + cls, onclick: run }, h('span', null, label), typeof value === 'string' ? h('b', null, value) : value);
  const box = h('div', { class: 'set-list' });
  const flip = (label: string, get: () => boolean, put: (on: boolean) => void): HTMLElement => row(label, h('i', { class: 'set-flip' + (get() ? ' on' : ''), 'aria-label': t(get() ? 'set.on' : 'set.off') }), () => { put(!get()); persist(); sfx.tap(); draw(); });
  const draw = (): void => {
    clear(box);
    box.append(
      row(t('set.name'), playerName() || t('set.noName'), () => void askName(open).then(() => { draw(); o.changed?.(); })),
      ...(LIVE ? [row(t('cl.row'), code() || '›', () => openCloud(open))] : []),
      row(t('set.cheats'), '›', () => { sfx.tap(); openCheats(o); }),
      flip(t('set.sound'), () => set.sound, setSound),
      flip(t('set.voices'), () => set.voice, (on) => { set.voice = on; }),
      flip(t('set.words'), () => set.subs, (on) => { set.subs = on; }),
      ...('vibrate' in navigator ? [flip(t('set.vibrate'), () => set.vibrate, (on) => { set.vibrate = on; })] : []),
    );
  };
  draw();
  const keys = o.keys?.() ?? [];
  open([
    box,
    ...(keys.length ? [h('div', { class: 'set-keys' }, h('small', null, t('set.keys')), ...keys.map(([k, what]) => h('div', null, h('kbd', null, k), h('span', null, what))))] : []),
    btn(t('reset.btn'), () => { sfx.tap(); void askReset(o.part, open); }, 'btn btn-block set-reset'),
    donateLink(),
    hasTapes() ? h('p', { class: 'set-credit' }, t('set.music')) : null,
  ].filter((x): x is HTMLElement => !!x), { title: t('ui.settings'), dismissable: true, cls: 'setup' });
}

export const setupButton = (o: SetupOpts, cls = 'icon-btn'): HTMLButtonElement => btn(svg(ICON.gear), () => openSetup(o), cls, { 'aria-label': t('ui.settings') });
