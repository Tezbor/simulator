// What the player is called. The names on the list are recorded, so people really say them (talk/lines.ts, CALLS);
// any other name is only written.
import { addTable, getLang, t } from './i18n';
import { btn, h } from './dom';
import { persist, save } from './store';
import { sfx } from './audio';
import { sheet, type Sheet, type SheetOpts } from './ui';

export const FIRST_NAMES: readonly (readonly [string, string, string])[] = [
  ['Qudrat', 'Кудрат', 'Kudrat'], ['Aziz', 'Азиз', 'Aziz'], ['Jasur', 'Жасур', 'Jasur'], ['Sardor', 'Сардор', 'Sardor'], ['Bobur', 'Бобур', 'Bobur'],
  ['Otabek', 'Отабек', 'Otabek'], ['Rustam', 'Рустам', 'Rustam'], ['Farrux', 'Фаррух', 'Farrukh'], ['Sherzod', 'Шерзод', 'Sherzod'], ['Akmal', 'Акмаль', 'Akmal'],
  ['Ulug‘bek', 'Улугбек', 'Ulugbek'], ['Javohir', 'Жавохир', 'Javohir'], ['Sanjar', 'Санжар', 'Sanjar'], ['Doniyor', 'Дониёр', 'Doniyor'], ['Islom', 'Ислом', 'Islom'],
  ['Temur', 'Темур', 'Temur'], ['Alisher', 'Алишер', 'Alisher'], ['Bekzod', 'Бекзод', 'Bekzod'], ['Diyor', 'Диёр', 'Diyor'], ['Nodir', 'Нодир', 'Nodir'],
];

addTable({
  'name.title': ['Sizni nima deb chaqiraylik?', 'Как вас называть?', 'What shall we call you?'],
  'name.text': ['Bu ismlarni o‘yindagi odamlar ovoz chiqarib aytadi.', 'Эти имена люди в игре произносят вслух.', 'People in the game say these names out loud.'],
  'name.own': ['Boshqa ism', 'Другое имя', 'Another name'],
  'name.ok': ['Tayyor', 'Готово', 'Done'],
  'name.later': ['Ismsiz davom etish', 'Продолжить без имени', 'Go on without a name'],
});

const LANG_AT = { uz: 0, ru: 1, en: 2 } as const;
/** As it is written in the language of the game; '' when none was given. */
export function playerName(): string {
  const n = save().nick, row = FIRST_NAMES.find((x) => x[0] === n);
  return row ? row[LANG_AT[getLang()]] : n;
}
/** The number of the recorded name, or −1 for one of his own. */
export const nameIndex = (): number => FIRST_NAMES.findIndex((x) => x[0] === save().nick);

/** Puts the name where a text has {n}. Without a name the address goes, and the sentence starts with what follows. */
export function named(s: string): string {
  if (!s.includes('{n}')) return s;
  const n = playerName();
  if (n) return s.split('{n}').join(n);
  const x = s.replace(/,\s*\{n\}(jon)?( aka)?/g, '').replace(/\{n\}(jon)?( aka)?[,!.]?\s*/g, '');
  return x.charAt(0).toUpperCase() + x.slice(1);
}

/** What a person may be called: letters, a few signs, not too long. */
const tidyName = (s: string): string => s.replace(/['`’ʻʼ]/g, '‘').replace(/[^\p{L}‘\- ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);

/** Asks for the name. Resolves when it is chosen, or when he would rather not say. */
export function askName(open: (c: (Node | string)[], o: SheetOpts) => Sheet = sheet): Promise<void> {
  return new Promise((done) => {
    let over = false;
    const take = (n: string): void => {
      if (over) return;
      over = true;
      save().nick = n;
      save().named = true;
      persist();
      if (n) sfx.ok(); else sfx.tap();
      s.close();
      done();
    };
    const now = save().nick, own = h('input', { type: 'text', class: 'name-own', maxLength: 14, value: now && nameIndex() < 0 ? now : '', placeholder: t('name.own'), 'aria-label': t('name.own'), autocomplete: 'off', spellcheck: 'false', oninput: () => { ok.disabled = !tidyName(own.value); }, onkeydown: (e: Event) => { if ((e as KeyboardEvent).key === 'Enter' && tidyName(own.value)) take(tidyName(own.value)); } });
    const ok = btn(t('name.ok'), () => take(tidyName(own.value)), 'btn btn-go');
    ok.disabled = !tidyName(own.value);
    const s = open([
      h('p', { class: 'sheet-text' }, t('name.text')),
      h('div', { class: 'name-list' }, FIRST_NAMES.map((x) => btn(x[LANG_AT[getLang()]], () => take(x[0]), 'name-chip' + (x[0] === now ? ' on' : '')))),
      h('div', { class: 'sheet-actions' }, h('div', { class: 'name-row' }, own, ok), btn(t('name.later'), () => take(now), 'btn btn-ghost btn-block')),
    ], { title: t('name.title'), cls: 'name-sheet' });
  });
}
