// What has changed since the player was here last: told once, on the first page he opens.
import { btn, h } from './dom';
import { addTable, t } from './i18n';
import { sfx } from './audio';
import { NEWS, persist, save } from './store';
import { sheet, type Sheet, type SheetOpts } from './ui';

addTable({
  'news.title': ['O‘yin yangilandi!', 'Игра обновилась!', 'The game has changed!'],
  'news.1': ['Qarzlaringiz kechirildi. Endi hamyon hech qachon minusga tushmaydi.', 'Долги прощены. Кошелёк больше никогда не уйдёт в минус.', 'Your debts are forgiven. The wallet never goes below zero any more.'],
  'news.2': ['25, 50, 100 va 200-posilka uchun bonus: 1, 3, 10 va 20 million so‘m.', 'Бонус за 25-ю, 50-ю, 100-ю и 200-ю посылку: 1, 3, 10 и 20 миллионов сумов.', 'A bonus at 25, 50, 100 and 200 parcels: 1, 3, 10 and 20 million so‘m.'],
  'news.3': ['Yangi mashinalar sovg‘a: ochildimi, sizniki.', 'Новые машины дарят: открылась — ваша.', 'New cars are a present: once open, they are yours.'],
  'news.4': ['Politsiya hazilni tushunadi, mashina esa ancha mustahkam.', 'Полиция понимает шутки, а машина стала крепче.', 'The police can take a joke, and the car takes a knock.'],
  'news.ok': ['Zo‘r, ketdik!', 'Отлично, поехали!', 'Great, let’s go!'],
});

/** Shows it if there is anything he has not read. Resolves when it is closed. */
export function showNews(open: (c: (Node | string)[], o: SheetOpts) => Sheet = sheet): Promise<void> {
  const d = save();
  if (d.told >= NEWS) return Promise.resolve();
  d.told = NEWS;
  persist();
  return new Promise((done) => {
    const s = open([h('ul', { class: 'how' }, ...[1, 2, 3, 4].map((n) => h('li', null, t('news.' + n)))), btn(t('news.ok'), () => { sfx.coin(); s.close(); }, 'btn btn-primary btn-lg btn-block')], { title: t('news.title'), onClose: () => done() });
  });
}
