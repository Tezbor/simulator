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
  'news.5': ['Endi shaharda yolg‘iz emassiz: Fargoda boshqa o‘yinchilar bilan birga yurasiz. Ismingizni ular ham ko‘radi.', 'Теперь вы в городе не одни: в Fargo Kuryer ездят и другие игроки. Они видят ваше имя.', 'You are not alone in the city any more: other players drive in Fargo Kuryer too, and they see your name.'],
  'news.6': ['Do‘stingizga havola yuboring: bitta shaharda uchrashasiz. 5 daqiqalik poyga ham bor.', 'Отправьте другу ссылку: встретитесь в одном городе. Есть и гонка на 5 минут.', 'Send a friend the link and you meet in the same city. There is a 5-minute race too.'],
  'news.7': ['Posilkani podyezdga kirib, kvartira eshigigacha olib chiqasiz.', 'Посылку теперь поднимаете по подъезду, до самой двери квартиры.', 'You now carry parcels up the stairs, right to the door of the flat.'],
  'news.8': ['Fargo endi bitta o‘yin: boshqalar bilan yoki yolg‘iz, o‘zingiz tanlaysiz. Pul, mashinalar va uyingiz birlashtirildi, hech narsa yo‘qolmadi.', 'Fargo теперь одна игра: с другими или в одиночку, выбираете сами. Деньги, машины и дом объединены, ничего не пропало.', 'Fargo is one game now: with others or on your own, as you like. Money, cars and home were put together, nothing is lost.'],
  'news.10': ['Shaharda boshqa o‘yinchilar bilan gaplashing! Tepadagi mikrofonni bosing: yoningizdagilar eshitadi. Yana bossangiz, ovozingiz o‘chadi.', 'Говорите с другими игроками! Нажмите на микрофон вверху, и вас услышат те, кто рядом. Нажмёте ещё раз — вас не слышно.', 'Talk with other players! Tap the microphone at the top and those beside you hear you. Tap again and you are muted.'],
  'news.ok': ['Zo‘r, ketdik!', 'Отлично, поехали!', 'Great, let’s go!'],
});

/** What came with which update (NEWS), the latest first. */
const LIST: [number, number[]][] = [[5, [10]], [3, [8]], [2, [5, 6, 7]], [1, [1, 2, 3, 4]]];

/** Shows it if there is anything he has not read. Resolves when it is closed. */
export function showNews(open: (c: (Node | string)[], o: SheetOpts) => Sheet = sheet): Promise<void> {
  const d = save(), news = LIST.filter(([n]) => n > d.told).flatMap(([, k]) => k).slice(0, 5);
  if (d.told >= NEWS) return Promise.resolve();
  d.told = NEWS;
  persist();
  return new Promise((done) => {
    const s = open([h('ul', { class: 'how' }, ...news.map((n) => h('li', null, t('news.' + n)))), btn(t('news.ok'), () => { sfx.coin(); s.close(); }, 'btn btn-primary btn-lg btn-block')], { title: t('news.title'), onClose: () => done() });
  });
}
