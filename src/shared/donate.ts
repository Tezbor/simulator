// "If you like the game, please support it": a small sheet with the number of a bank card. The number is not in the
// code: the build takes it from VITE_DONATE_CARD, and without it nothing here is ever shown.
import { addTable, t } from './i18n';
import { btn, h, svg } from './dom';
import { sfx } from './audio';
import { sheet, toast } from './ui';

addTable({
  'don.link': ['O‘yinni qo‘llab-quvvatlash', 'Поддержать игру', 'Support the game'],
  'don.ask': ['O‘yin yoqyaptimi? Qo‘llab-quvvatlang', 'Нравится игра? Поддержите её', 'Enjoying the game? You can support it'],
  'don.title': ['O‘yin yoqdimi?', 'Понравилась игра?', 'Do you like the game?'],
  'don.text': ['O‘yin bepul va bepulligicha qoladi. Yoqqan bo‘lsa, istagan summangiz bilan qo‘llab-quvvatlashingiz mumkin. Majburiy emas: o‘yinda hech narsa o‘zgarmaydi.', 'Игра бесплатная и такой останется. Если понравилась, можете поддержать её любой суммой. Это необязательно: в игре ничего не изменится.', 'The game is free and will stay free. If you like it, you are welcome to support it with any sum. There is no need to: nothing in the game changes.'],
  'don.card': ['Karta raqami', 'Номер карты', 'Card number'],
  'don.copy': ['Raqamni nusxalash', 'Скопировать номер', 'Copy the number'],
  'don.copied': ['Nusxalandi. Katta rahmat!', 'Скопировано. Большое спасибо!', 'Copied. Thank you very much!'],
});

const CARD = String(import.meta.env.VITE_DONATE_CARD ?? '').replace(/\D/g, '');
const HEART = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.4 4.200 12.700a4.900 4.900 0 0 1 0-6.900 4.700 4.700 0 0 1 6.700 0l1.100 1.100 1.100-1.100a4.700 4.700 0 0 1 6.700 0 4.900 4.900 0 0 1 0 6.900z"/></svg>';
const on = CARD.length === 16;

export function openDonate(): void {
  if (!on) return;
  sfx.tap();
  const text = CARD.replace(/(\d{4})(?=\d)/g, '$1 '), number = h('b', null, text);
  const copy = (): void => {
    const done = (): void => { sfx.ok(); toast(t('don.copied'), 'good', 3200); };
    // without the right to the clipboard (the browser inside some chat apps) the old way, and at least the number is marked
    const mark = (): void => { getSelection()?.selectAllChildren(number); try { if (document.execCommand('copy')) done(); } catch { /* it stays marked, to be copied by hand */ } };
    if (navigator.clipboard) navigator.clipboard.writeText(CARD).then(done, mark); else mark();
  };
  sheet([
    h('p', { class: 'sheet-text' }, t('don.text')),
    h('div', { class: 'don-card' }, h('small', null, t('don.card')), number),
    btn(t('don.copy'), copy, 'btn btn-primary btn-block'),
  ], { title: t('don.title'), dismissable: true });
}

/** The quiet link that is always there: on the start page and wherever the money of the game is looked at. */
export const donateLink = (): HTMLElement | string => (on ? h('button', { type: 'button', class: 'don-link', onclick: openDonate }, svg(HEART), t('don.link')) : '');

/** The words of a pause with the link under them. */
export const pauseText = (text: string): HTMLElement => h('div', { class: 'don-pause' }, h('p', { class: 'sheet-text' }, text), donateLink());

/** Now and then, as the months go by: after the third, the eighth, the fifteenth, the twenty-fourth. */
export const donateHint = (month: number): HTMLElement | string => (on && [3, 8, 15, 24, 35, 48].includes(month) ? h('button', { type: 'button', class: 'don-link don-hint', onclick: openDonate }, svg(HEART), t('don.ask')) : '');
