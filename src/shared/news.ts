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
  'news.6': ['Do‘stingizga havola yuboring: bitta shaharda uchrashasiz. Poyga ham bor.', 'Отправьте другу ссылку: встретитесь в одном городе. Есть и гонка.', 'Send a friend the link and you meet in the same city. There is a race as well.'],
  'news.7': ['Posilkani podyezdga kirib, kvartira eshigigacha olib chiqasiz.', 'Посылку теперь поднимаете по подъезду, до самой двери квартиры.', 'You now carry parcels up the stairs, right to the door of the flat.'],
  'news.8': ['Fargo endi bitta o‘yin: boshqalar bilan yoki yolg‘iz, o‘zingiz tanlaysiz. Pul, mashinalar va uyingiz birlashtirildi, hech narsa yo‘qolmadi.', 'Fargo теперь одна игра: с другими или в одиночку, выбираете сами. Деньги, машины и дом объединены, ничего не пропало.', 'Fargo is one game now: with others or on your own, as you like. Money, cars and home were put together, nothing is lost.'],
  'news.10': ['Shaharda boshqa o‘yinchilar bilan gaplashing! Tepadagi mikrofonni bosing: yoningizdagilar eshitadi. Yana bossangiz, ovozingiz o‘chadi.', 'Говорите с другими игроками! Нажмите на микрофон вверху, и вас услышат те, кто рядом. Нажмёте ещё раз — вас не слышно.', 'Talk with other players! Tap the microphone at the top and those beside you hear you. Tap again and you are muted.'],
  'news.11': ['Haqiqiy poyga! Yopiq trassa, 2 aylana, 10 tagacha o‘yinchi. Tugagach, shaharda to‘xtagan joyingizdan davom etasiz.', 'Настоящая гонка! Закрытая трасса, 2 круга, до 10 игроков. После неё вы снова там, где остановились в городе.', 'A real race! A closed track, 2 laps, up to 10 players. Afterwards you go on where you left off in the city.'],
  'news.12': ['Mashinadan tushib, boshqa o‘yinchi bilan kuch sinashing: Urish tugmasi. Yiqilgan tezda o‘rnidan turadi.', 'Выйдите из машины и померьтесь силами с другим игроком: кнопка «Удар». Упавший скоро встаёт.', 'Get out of the car and try your strength against another player with the Hit button. Whoever goes down is soon up again.'],
  'news.13': ['Buyurtmalarni 1-2 soatga to‘xtatib qo‘yish mumkin, har bir sahnani esa o‘tkazib yuborsa bo‘ladi.', 'Заказы можно остановить на 1-2 часа, а любую сцену — пропустить.', 'Orders can be paused for an hour or two, and every scene can be skipped.'],
  'news.14': ['Mashinalar endi pulga emas, posilkaga ochiladi, ancha tezroq: Cobalt 5 ta, G63 200 ta posilka. O‘nta daraja bor, belgingiz mashina ustida turadi.', 'Машины открываются за посылки, а не за деньги, и гораздо быстрее: Cobalt за 5, G63 за 200. Есть десять уровней, ваш знак виден над машиной.', 'Cars open with parcels, not money, and much sooner: the Cobalt at 5, the G63 at 200. There are ten levels, and your badge hangs over your car.'],
  'news.15': ['Tyuning do‘koni: turbo, spoyler, neon, disk, stiker va haydovchi uchun kiyim.', 'Магазин тюнинга: турбо, спойлеры, неон, диски, наклейки и одежда для водителя.', 'A tuning shop: turbo, spoilers, neon, rims, stickers and clothes for the driver.'],
  'news.16': ['65 ta yangi sahna va beshta uzun hikoya. Sizniki do‘stingiznikidan boshqacha boshlanadi.', '65 новых сцен и пять длинных историй. Ваша начнётся не так, как у друга.', '65 new scenes and five long stories. Yours starts differently from your friend’s.'],
  'news.17': ['O‘yinchilar chati ochildi: 3 ta posilkadan keyin yozasiz, yomon xabarni ovoz bilan yashirasiz.', 'Открылся чат игроков: писать можно после 3 посылок, плохое скрываете голосами.', 'The players’ chat is open: write after 3 parcels, vote bad messages away.'],
  'news.18': ['O‘yiningiz endi saqlanadi: kod bilan boshqa telefonda davom eting. Do‘st chaqirsangiz, 10 million so‘m.', 'Игра теперь сохраняется: продолжайте на другом телефоне по коду. За друга 10 миллионов сумов.', 'Your game is saved now: go on with another phone by a code. A friend brings 10 million so‘m.'],
  'news.19': ['30 ta missiya: telefon jiringlaydi, bittasi tugasa, keyingisi ochiladi. Pul ham, posilka ham beradi.', '30 миссий: звонит телефон, закончил одну — открылась следующая. За каждую деньги и посылки.', '30 missions: the phone rings, and finishing one opens the next. Each pays money and parcels.'],
  'news.20': ['Garajda TANK bor. Uning qismlarini missiyalarda topasiz.', 'В гараже ТАНК. Его детали находят в миссиях.', 'There is a TANK in the garage. Its parts turn up in the missions.'],
  'news.21': ['Kuchli mashinani nasiyaga oling. Faqat to‘lashni unutmang: Nosirning yigitlari kelib qoladi.', 'Мощную машину можно взять в рассрочку. Только платите: у Носира есть ребята.', 'Take a strong car on credit. Just remember to pay: Nosir has his boys.'],
  'news.22': ['Yoqilg‘i haqida o‘ylamaysiz: bak doim to‘la.', 'О топливе можно забыть: бак всегда полный.', 'Forget about fuel: the tank is always full.'],
  'news.23': ['Yangi ishlar: taksi, evakuator va fura haydovchisi. Garajdagi “Ish” tugmasini bosing.', 'Новые профессии: такси, эвакуатор и дальнобойщик. Нажмите «Работа» в гараже.', 'New jobs: taxi, tow truck and long-distance driver. Press “Job” in the garage.'],
  'news.24': ['Fura bilan Toshkentdan Samarqandga: raqib Rustam, banditlar va bir fura qovun.', 'На фуре из Ташкента в Самарканд: соперник Рустам, бандиты и полный кузов дынь.', 'By lorry from Tashkent to Samarkand: your rival Rustam, bandits and a load of melons.'],
  'news.25': ['Fargo cho‘ntagingizda qoladi: bo‘sh vaqtda yo‘l-yo‘lakay posilka yetkazib, qo‘shimcha pul toping.', 'Fargo остаётся в кармане: в свободное время берите посылки по пути и зарабатывайте ещё.', 'Fargo stays in your pocket: deliver parcels on your way in your spare time and earn more.'],
  'news.ok': ['Zo‘r, ketdik!', 'Отлично, поехали!', 'Great, let’s go!'],
});

/** What came with which update (NEWS), the latest first. */
const LIST: [number, number[]][] = [[9, [23, 24, 25]], [8, [19, 20, 21, 22]], [7, [14, 15, 16, 17, 18]], [6, [11, 12, 13]], [5, [10]], [3, [8]], [2, [5, 6, 7]], [1, [1, 2, 3, 4]]];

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
