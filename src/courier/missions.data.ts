// The forty-five missions, and the contracts that keep coming after them. A mission is a short script: every step waits until it
// is done, and a step that goes wrong is tried again from its own beginning (missions.ts).
import type { M } from './missions';

type Tr = [string, string, string];
export interface Mission {
  key: string;
  /** who calls */
  who: string;
  title: Tr;
  pay: number;
  run: (m: M) => Promise<void>;
}
const mln = 1_000_000;
const WHITE = 0xf4f4f2, BLACK = 0x15161a, GREY = 0x8b9096, RED = 0xb0202a, BLUE = 0x24406e;
const T = {
  stop: ['Mashinani urib to‘xtating', 'Остановите машину: тараньте', 'Ram the car until it stops'] as Tr,
  follow: ['Bildirmasdan ergashing', 'Следите незаметно', 'Follow it, unseen'] as Tr,
  away: ['Qochib keting!', 'Уходите от погони!', 'Get away!'] as Tr,
  guard: ['Yuk mashinasini himoya qiling', 'Прикройте грузовик', 'Protect the lorry'] as Tr,
  catch: ['Uni piyoda ushlang', 'Поймайте его пешком', 'Catch him on foot'] as Tr,
  usta: ['Botir otaning ustaxonasiga', 'В мастерскую Ботира ота', 'To Botir ota’s workshop'] as Tr,
};

export const CHAPTERS: Tr[] = [
  ['O‘g‘irlangan posilkalar', 'Украденные посылки', 'The stolen parcels'], ['Ko‘zoynaklar to‘dasi', 'Банда в очках', 'The gang in dark glasses'], ['Katta karvon', 'Большой караван', 'The great convoy'],
  ['Xoin kim?', 'Кто предатель?', 'Who is the traitor?'], ['So‘nggi quti', 'Последний ящик', 'The last crate'], ['Tank!', 'Танк!', 'The tank!'],
  ['Osmon chaqiradi', 'Небо зовёт', 'The sky calls'], ['Qor ostidagi iz', 'След под снегом', 'Tracks in the snow'], ['Oltin choynak', 'Золотой чайник', 'The golden teapot'],
];
/** What was in the crate at the end of each chapter. */
export const PARTS: Tr[] = [['Zanjirlar', 'Гусеницы', 'Tracks'], ['G‘ildiraklar', 'Катки', 'Wheels'], ['Yarim dvigatel', 'Половина двигателя', 'Half an engine'], ['To‘p', 'Пушка', 'The gun'], ['Dvigatel', 'Двигатель', 'The engine']];

export const MISSIONS: Mission[] = [
  // ---- the stolen parcels ----
  { key: 'm1', who: 'sodiq', title: ['O‘g‘rini ushla!', 'Держи вора!', 'Stop, thief!'], pay: mln, run: async (m) => {
    m.say('m1.1');
    await m.ram({ model: 'matiz', color: 0xd9b23a, look: 'ogri', top: 13, tough: 0.5, near: 30 }, T.stop);
    await m.meet('ogri', 'm1.2', 'm1.3', 'm1.4');
    m.say('m1.5');
    await m.go('addr:180-420', { text: ['Posilkani egasiga yetkazing', 'Отвезите посылку хозяину', 'Take the parcel to its owner'], who: 'aka', time: 1.9 });
    await m.meet('aka', 'm1.6');
  } },
  { key: 'm2', who: 'laylo', title: ['Nikoh uzugi', 'Обручальное кольцо', 'The wedding ring'], pay: 1.2 * mln, run: async (m) => {
    m.say('m2.1');
    await m.go('addr:200-420', { text: ['Uzukni do‘kondan oling', 'Заберите кольцо в магазине', 'Pick up the ring at the shop'], who: 'aka' });
    await m.meet('aka', 'm2.2');
    await m.go('addr:250-450', { text: ['To‘yxonaga: vaqt ketyapti!', 'В тойхону: время идёт!', 'To the wedding hall: time is short!'], time: 1.35, turn: ['m2.3'] });
    await m.go('hall', { text: ['Boshqa to‘yxona ekan, tezroq!', 'Другая тойхона, быстрее!', 'It is the other hall, hurry!'], time: 1.3, who: 'kuyov' });
    await m.meet('kuyov', 'm2.4', 'm2.5');
  } },
  { key: 'm3', who: 'ramil', title: ['Tungi dori', 'Ночное лекарство', 'Medicine at midnight'], pay: 1.3 * mln, run: async (m) => {
    m.night();
    m.say('m3.1');
    await m.go('addr:180-380', { text: ['Dorixonaga boring', 'Поезжайте в аптеку', 'Drive to the pharmacy'], who: 'doktor' });
    await m.meet('doktor', 'm3.2');
    await m.go('addr:350-650', { text: ['Shishalarni sindirmang!', 'Не разбейте флаконы!', 'Don’t break the bottles!'], time: 1.6, gentle: true, who: 'zulfiya' });
    await m.meet('zulfiya', 'm3.3', 'm3.4', 'm3.5');
  } },
  { key: 'm4', who: 'sodiq', title: ['Soyadek ergash', 'Как тень', 'Like a shadow'], pay: 1.4 * mln, run: async (m) => {
    m.say('m4.1');
    await m.tail({ model: 'damas', color: WHITE, top: 11.5 }, T.follow, 50);
    await m.say('m4.2', 'm4.3');
  } },
  { key: 'm5', who: 'laylo', title: ['Temir quti', 'Железный ящик', 'The iron crate'], pay: 2 * mln, run: async (m) => {
    await m.go('addr:220-420', { text: ['Zokirning omboriga', 'К складу Закира', 'To Zokir’s warehouse'] });
    await m.meet(null, 'm5.1');
    m.say('m5.2', 'm5.3');
    await m.lose(2, 50, T.away, { model: 'nexia', color: BLACK });
    m.say('m5.4');
    await m.go('usta', { text: T.usta, who: 'botir' });
    await m.meet('botir', 'm5.5', 'm5.6', 'm5.7');
  } },
  // ---- the gang in dark glasses ----
  { key: 'm6', who: 'ramil', title: ['Shakar oqqush', 'Сахарный лебедь', 'The sugar swan'], pay: 1.6 * mln, run: async (m) => {
    await m.go('choyxona', { text: ['Tortni oling', 'Заберите торт', 'Pick up the cake'] });
    m.say('m6.1');
    await m.go('addr:350-600', { text: ['Oqqushni omon yetkazing', 'Довезите лебедя целым', 'Bring the swan in one piece'], gentle: true, time: 1.7, who: 'onasi' });
    await m.meet('onasi', 'm6.2', 'm6.3', 'm6.4', 'm6.5');
  } },
  { key: 'm7', who: 'jasur', title: ['Jasur Turbo', 'Жасур Турбо', 'Jasur Turbo'], pay: 1.8 * mln, run: async (m) => {
    m.say('m7.1');
    await m.race('lm:tvtower', { model: 'nexia', color: 0xe2641c, look: 'jasur', top: 21 }, ['Teleminoraga birinchi bo‘lib yeting', 'Первым к телебашне', 'Be first at the TV tower']);
    await m.meet('jasur', 'm7.2', 'm7.3', 'm7.4');
  } },
  { key: 'm8', who: 'sodiq', title: ['Yuzta posilka', 'Сто посылок', 'A hundred parcels'], pay: 2 * mln, run: async (m) => {
    m.say('m8.1');
    await m.haul(['nexia', 'cobalt'], T.guard);
    await m.say('m8.2');
  } },
  { key: 'm9', who: 'bloger', title: ['Ikki million obunachi', 'Два миллиона подписчиков', 'Two million followers'], pay: 2 * mln, run: async (m) => {
    m.say('m9.1');
    await m.nab('ogri', T.catch, 4.7);
    await m.meet('ogri', 'm9.2', 'm9.3', 'm9.4');
  } },
  { key: 'm10', who: 'laylo', title: ['Chiqillagan posilka', 'Тикающая посылка', 'The ticking parcel'], pay: 2.6 * mln, run: async (m) => {
    m.say('m10.1');
    await m.go('usta', { text: ['Sekinlashmang!', 'Не сбавляйте скорость!', 'Don’t slow down!'], keep: 22, who: 'botir', least: 500 });
    await m.meet('botir', 'm10.2', 'm10.3', 'm10.4');
  } },
  // ---- the great convoy ----
  { key: 'm11', who: 'ramil', title: ['Maymunning bananlari', 'Бананы для обезьяны', 'The monkey’s bananas'], pay: 2 * mln, run: async (m) => {
    m.say('m11.1');
    await m.find('lm:circus', 3, 5, ['Yo‘qolgan posilkalarni toping', 'Найдите потерянные посылки', 'Find the lost parcels']);
    await m.say('m11.2');
  } },
  { key: 'm12', who: 'kelin', title: ['Kelin yo‘lda', 'Невеста в пути', 'Bride on board'], pay: 2.4 * mln, run: async (m) => {
    await m.go('addr:150-350', { text: ['Kelinning uyiga', 'К дому невесты', 'To the bride’s house'], who: 'rich' });
    await m.meet('rich', 'm12.1');
    await m.lend('m5');
    m.say('m12.2');
    await m.go('hall', { text: ['Kelinni ZAGSga yetkazing', 'Доставьте невесту в ЗАГС', 'Deliver the bride'], time: 1.05, who: 'xola', least: 550 });
    await m.meet('kelin', 'm12.3', 'm12.4');
  } },
  { key: 'm13', who: 'sodiq', title: ['Ikki quyon', 'Два зайца', 'Two at once'], pay: 2.6 * mln, run: async (m) => {
    m.say('m13.1');
    await m.ram({ model: 'cobalt', color: BLACK, top: 19 }, T.stop);
    m.say('m13.2');
    await m.ram({ model: 'lacetti', color: BLACK, look: 'ogri', top: 22, tough: 1.3, near: 60 }, T.stop);
    await m.meet('ogri', 'm13.3');
  } },
  { key: 'm14', who: 'doktor', title: ['Oltin qo‘llar', 'Золотые руки', 'Golden hands'], pay: 2.6 * mln, run: async (m) => {
    await m.go('addr:150-300', { text: ['Doktorni oling', 'Заберите доктора', 'Pick up the doctor'], who: 'doktor' });
    m.say('m14.1');
    await m.go('addr:600-950', { text: ['Kasalxonaga, tez!', 'В больницу, быстро!', 'To the hospital, fast!'], time: 1.05 });
    await m.meet('doktor', 'm14.2');
  } },
  { key: 'm15', who: 'sodiq', title: ['Karvon', 'Караван', 'The convoy'], pay: 3.5 * mln, run: async (m) => {
    m.say('m15.1');
    await m.haul(['nexia', 'cobalt', 'lacetti', 'cobalt'], T.guard, 'm15.2');
    await m.go('usta', { text: T.usta, who: 'botir' });
    await m.meet('botir', 'm15.3');
    await m.say('m15.4');
  } },
  // ---- who is the traitor? ----
  { key: 'm16', who: 'ramil', title: ['Soxta kuryer', 'Фальшивый курьер', 'The false courier'], pay: 2.6 * mln, run: async (m) => {
    m.say('m16.1');
    await m.nab('kuryer', T.catch, 5);
    await m.meet('jasur', 'm16.2', 'm16.3', 'm16.4');
  } },
  { key: 'm17', who: 'kapitan', title: ['Kapitanning iltimosi', 'Просьба капитана', 'The captain’s request'], pay: 3 * mln, run: async (m) => {
    m.say('m17.1');
    await m.lend('song');
    await m.ram({ model: 'malibu', color: BLACK, top: 25, tough: 1.5, near: 70 }, T.stop);
    await m.meet('kapitan', 'm17.2', 'm17.3');
  } },
  { key: 'm18', who: 'oshpaz', title: ['Osh sovib qolmasin', 'Пока плов горячий', 'While the plov is hot'], pay: 3 * mln, run: async (m) => {
    m.say('m18.1');
    await m.go('addr:220-420', { text: ['Birinchi osh', 'Первый плов', 'The first plov'], time: 1.35, who: 'xola' });
    m.say('m18.2');
    await m.go('addr:220-420', { text: ['Ikkinchi osh', 'Второй плов', 'The second plov'], time: 1.25, who: 'ota' });
    m.say('m18.3');
    await m.go('addr:220-420', { text: ['Uchinchi osh, tezroq!', 'Третий плов, скорее!', 'The third plov, faster!'], time: 1.15, who: 'aka' });
    await m.say('m18.4');
  } },
  { key: 'm19', who: 'laylo', title: ['Ichimizdagi begona', 'Чужой среди своих', 'One of us'], pay: 3 * mln, run: async (m) => {
    m.night();
    await m.tail({ model: 'nexia', color: WHITE, look: 'jasur', top: 13.5 }, T.follow, 60);
    await m.say('m19.1');
    await m.meet('jasur', 'm19.2', { pick: ['m19.a1', 'm19.b1'], then: [['m19.a2'], ['m19.b2']] });
  } },
  { key: 'm20', who: 'jasur', title: ['Uzun quvur', 'Длинная труба', 'The long pipe'], pay: 4 * mln, run: async (m) => {
    m.night();
    await m.go('addr:250-450', { text: ['Yangi omborga', 'К новому складу', 'To the new warehouse'] });
    await m.meet('jasur', 'm20.1', 'm20.2');
    m.say('m20.3');
    await m.lose(3, 65, T.away, { model: 'cobalt', color: BLACK });
    await m.go('usta', { text: T.usta, who: 'botir', gentle: true });
    await m.meet('botir', 'm20.4');
  } },
  // ---- the last crate ----
  { key: 'm21', who: 'zulfiya', title: ['Do‘mboqni toping', 'Найдите Думбок', 'Find Dumpling'], pay: 3 * mln, run: async (m) => {
    m.say('m21.1');
    await m.find('here', 1, 4, ['Mushukni qidiring', 'Ищите кошку', 'Look for the cat']);
    await m.go('addr:200-400', { text: ['Mushukni xolaga olib boring', 'Отвезите кошку холе', 'Take the cat home'], who: 'zulfiya' });
    await m.meet('zulfiya', 'm21.2', 'm21.3');
  } },
  { key: 'm22', who: 'zokir', title: ['Katta poyga', 'Большая гонка', 'The great race'], pay: 4 * mln, run: async (m) => {
    await m.meet('rich', 'm22.1');
    await m.lend('m5');
    await m.race('lm:independence', { model: 'g63', color: BLACK, look: 'zokir', top: 29 }, ['Zokirdan oldin yeting', 'Опередите Закира', 'Get there before Zokir']);
    await m.meet('zokir', 'm22.2');
  } },
  { key: 'm23', who: 'onasi', title: ['Issiq shippak', 'Горячий тапок', 'The hot slipper'], pay: 3.5 * mln, run: async (m) => {
    await m.go('addr:180-350', { text: ['Zokirning onasini oling', 'Заберите маму Закира', 'Pick up Zokir’s mother'], who: 'onasi' });
    m.say('m23.1');
    await m.go('addr:500-850', { text: ['Zokirning uyasiga', 'К логову Закира', 'To Zokir’s den'], time: 1.05, who: 'zokir' });
    await m.meet(['zokir', 'onasi'], 'm23.2', 'm23.3', 'm23.4');
  } },
  { key: 'm24', who: 'laylo', title: ['Shakarsiz choy', 'Чай без сахара', 'Tea without sugar'], pay: 4 * mln, run: async (m) => {
    await m.tail({ model: 'malibu', color: BLACK, top: 14.5 }, ['Sodiq akani olib ketishyapti: ergashing', 'Увозят Содика ака: следите', 'They have Sodiq: follow them'], 45);
    await m.meet('sodiq', 'm24.1');
    m.say('m24.2');
    await m.lose(3, 60, T.away, { model: 'malibu', color: BLACK });
    await m.say('m24.3', 'm24.4');
  } },
  { key: 'm25', who: 'farhod', title: ['Butun dvigatel', 'Целый двигатель', 'A whole engine'], pay: 5 * mln, run: async (m) => {
    m.say('m25.1');
    await m.haul(['cobalt', 'lacetti', 'malibu', 'malibu', 'song'], T.guard);
    await m.go('usta', { text: T.usta, who: 'botir' });
    await m.meet('botir', 'm25.2');
  } },
  // ---- the tank ----
  { key: 'm26', who: 'botir', title: ['Botir otaning siri', 'Тайна Ботира ота', 'Botir ota’s secret'], pay: 3 * mln, run: async (m) => {
    m.night();
    await m.go('usta', { text: ['Botir otani oling', 'Заберите Ботира ота', 'Pick up Botir ota'], who: 'botir' });
    await m.go('lm:independence', { text: ['Maydonga', 'На площадь', 'To the square'] });
    await m.meet('botir', 'm26.1', 'm26.2', 'm26.3', 'm26.4');
  } },
  { key: 'm27', who: 'botir', title: ['O‘n olti tonna', 'Шестнадцать тонн', 'Sixteen tons'], pay: 5 * mln, run: async (m) => {
    await m.lend('tank');
    m.say('m27.1');
    await m.smash(8, 150, ['Mashinalarni ezing!', 'Давите машины!', 'Crush the cars!']);
    await m.say('m27.2');
  } },
  { key: 'm28', who: 'laylo', title: ['Shahar qamalda', 'Город в блокаде', 'The city under siege'], pay: 6 * mln, run: async (m) => {
    await m.lend('tank');
    await m.block(4, 0, ['Birinchi to‘siqni buzing', 'Снесите первый затор', 'Break the first road block']);
    m.say('m28.1');
    await m.block(5, 1, ['Ikkinchi to‘siqni buzing', 'Снесите второй затор', 'Break the second road block']);
    m.say('m28.2');
    await m.block(6, 2, ['Uchinchi to‘siqni buzing', 'Снесите третий затор', 'Break the third road block']);
    await m.say('m28.3');
  } },
  { key: 'm29', who: 'jasur', title: ['Soxta Fargo', 'Фальшивый Fargo', 'The false Fargo'], pay: 7 * mln, run: async (m) => {
    await m.lend('tank');
    m.say('m29.1');
    for (const [model, near] of [['damas', 45], ['labo', 60], ['cobalt', 60]] as const) await m.ram({ model, color: RED, top: 13, near }, ['To‘pdan oting!', 'Стреляйте из пушки!', 'Use the gun!']);
    await m.say('m29.2');
  } },
  { key: 'm30', who: 'azamat', title: ['Ozodlik', 'Освобождение', 'Freedom'], pay: 30 * mln, run: async (m) => {
    await m.lend('tank');
    await m.go('hub', { text: ['Saralash markaziga!', 'К сортировочному центру!', 'To the sorting centre!'], far: 60 });
    m.say('m30.1');
    await m.wave([{ model: 'nexia', color: BLACK }, { model: 'cobalt', color: BLACK }, { model: 'lacetti', color: GREY }], ['Markazni ozod qiling', 'Освободите центр', 'Free the centre']);
    m.say('m30.2');
    await m.wave([{ model: 'malibu', color: BLACK }, { model: 'song', color: BLUE }, { model: 'malibu', color: BLACK }, { model: 'lacetti', color: GREY }], ['Ikkinchi to‘lqin', 'Вторая волна', 'The second wave']);
    m.say('m30.3');
    await m.wave([{ model: 'g63', color: BLACK, look: 'zokir', tough: 5, top: 17 }], ['Zokirning zirhli mashinasi', 'Бронированная машина Закира', 'Zokir’s armoured car']);
    await m.meet(['zokir', 'azamat'], 'm30.4', 'm30.5', 'm30.6');
    await m.say('m30.7');
  } },
  // ---- the sky calls ----
  { key: 'm31', who: 'laylo', title: ['Osmondagi pochta', 'Почта с неба', 'Mail from the sky'], pay: 12 * mln, run: async (m) => {
    await m.go('addr:200-400', { text: ['Uchuvchini oling', 'Заберите пилота', 'Pick up the pilot'], who: 'farhod' });
    await m.meet('farhod', 'm31.1', 'm31.2');
    await m.fly('heli', 6, 150, ['Halqalardan uchib o‘ting', 'Пролетите сквозь кольца', 'Fly through the rings']);
    await m.say('m31.3');
  } },
  { key: 'm32', who: 'ramil', title: ['Muzqaymoq qishda', 'Мороженое зимой', 'Ice cream in winter'], pay: 10 * mln, run: async (m) => {
    await m.go('market', { text: ['Supermarketdan muzqaymoq oling', 'Заберите мороженое в супермаркете', 'Get the ice cream at the supermarket'] });
    m.say('m32.1');
    await m.go('cafe', { text: ['Kafega: erib ketmasin!', 'В кафе, пока не растаяло!', 'To the café before it melts!'], time: 1.15, least: 300, who: 'kelin' });
    await m.meet('kelin', 'm32.2', 'm32.3');
  } },
  { key: 'm33', who: 'kapitan', title: ['Havodan kuzatuv', 'Наблюдение с воздуха', 'Eyes in the sky'], pay: 14 * mln, run: async (m) => {
    m.say('m33.1');
    await m.fly('heli', 8, 175, ['Shaharni aylanib chiqing', 'Облетите город', 'Circle over the city']);
    await m.ram({ model: 'malibu', color: BLACK, look: 'ogri', top: 22, tough: 2, near: 50 }, T.stop);
    await m.meet(['ogri', 'kapitan'], 'm33.2', 'm33.3');
  } },
  { key: 'm34', who: 'jasur', title: ['Jasur va samolyot', 'Жасур и самолёт', 'Jasur and the jet'], pay: 15 * mln, run: async (m) => {
    await m.race('lm:independence', { model: 'm5', color: 0xe2641c, look: 'jasur', top: 28 }, ['Jasurdan oldin yeting', 'Опередите Жасура', 'Get there before Jasur']);
    await m.meet('jasur', 'm34.1', 'm34.2');
    await m.fly('jet', 6, 110, ['Samolyotda halqalardan o‘ting', 'Пролетите кольца на самолёте', 'Fly the rings in the jet']);
    await m.say('m34.3');
  } },
  { key: 'm35', who: 'azamat', title: ['Osmon karvoni', 'Небесный караван', 'The sky convoy'], pay: 18 * mln, run: async (m) => {
    m.say('m35.1');
    await m.haul(['malibu', 'song', 'malibu', 'g63', 'malibu'], T.guard);
    await m.fly('heli', 9, 190, ['Yukni havodan yetkazing', 'Доставьте груз по воздуху', 'Take the cargo by air']);
    await m.say('m35.2');
  } },
  // ---- tracks in the snow ----
  { key: 'm36', who: 'zulfiya', title: ['Qordagi iz', 'Следы на снегу', 'Footprints'], pay: 14 * mln, run: async (m) => {
    m.night();
    m.say('m36.1');
    await m.tail({ model: 'tahoe', color: BLACK, top: 14 }, T.follow, 55);
    await m.nab('ogri', T.catch, 5.2);
    await m.meet('ogri', 'm36.2', 'm36.3');
  } },
  { key: 'm37', who: 'doktor', title: ['Sovuq tun', 'Холодная ночь', 'A cold night'], pay: 15 * mln, run: async (m) => {
    m.night();
    await m.go('addr:200-400', { text: ['Dorini oling', 'Заберите лекарство', 'Collect the medicine'], who: 'doktor' });
    m.say('m37.1');
    await m.go('addr:600-1000', { text: ['Sirpanmang: shishalar!', 'Не занесите: стекло!', 'Mind the ice: glass on board!'], time: 1.2, gentle: true, who: 'zulfiya' });
    await m.meet('zulfiya', 'm37.2');
  } },
  { key: 'm38', who: 'laylo', title: ['Qora Tahoe', 'Чёрный «Тахо»', 'The black Tahoe'], pay: 17 * mln, run: async (m) => {
    m.say('m38.1');
    await m.lose(4, 80, T.away, { model: 'tahoe', color: BLACK });
    await m.wave([{ model: 'tahoe', color: BLACK, tough: 3 }, { model: 'tahoe', color: BLACK, tough: 3 }], ['Ikkala Tahoeni to‘xtating', 'Остановите оба «Тахо»', 'Stop both Tahoes']);
    await m.say('m38.2');
  } },
  { key: 'm39', who: 'zokir', title: ['Dushman bilan choy', 'Чай с врагом', 'Tea with the enemy'], pay: 16 * mln, run: async (m) => {
    await m.go('cafe', { text: ['Kafeda Zokir kutyapti', 'В кафе ждёт Закир', 'Zokir is waiting at the café'], who: 'zokir' });
    await m.meet('zokir', 'm39.1', 'm39.2', 'm39.3');
    await m.lend('g63');
    await m.haul(['tahoe', 'song', 'tahoe', 'malibu', 'tahoe'], T.guard);
    await m.say('m39.4');
  } },
  { key: 'm40', who: 'kapitan', title: ['Qiruvchi', 'Истребитель', 'The fighter'], pay: 25 * mln, run: async (m) => {
    m.say('m40.1');
    await m.fly('mig', 8, 110, ['Qiruvchida halqalardan o‘ting!', 'Кольца на истребителе!', 'Fly the rings in the fighter!']);
    await m.say('m40.2');
  } },
  // ---- the golden teapot ----
  { key: 'm41', who: 'botir', title: ['Oltin choynak', 'Золотой чайник', 'The golden teapot'], pay: 20 * mln, run: async (m) => {
    await m.go('usta', { text: T.usta, who: 'botir' });
    await m.meet('botir', 'm41.1', 'm41.2', 'm41.3');
    await m.find('here', 1, 4, ['Qordan qopqoqni toping', 'Найдите крышку в снегу', 'Find the lid in the snow']);
    await m.say('m41.4');
  } },
  { key: 'm42', who: 'bloger', title: ['Formula Toshkent', 'Формула Ташкент', 'Formula Tashkent'], pay: 22 * mln, run: async (m) => {
    await m.lend('f1');
    m.say('m42.1');
    await m.race('lm:friendship', { model: 'm5', color: BLACK, look: 'jasur', top: 34 }, ['Formula 1 da birinchi keling', 'Придите первым на Формуле-1', 'Win in the Formula 1 car']);
    await m.say('m42.2');
  } },
  { key: 'm43', who: 'sodiq', title: ['Tankda choy', 'Чай на танке', 'Tea by tank'], pay: 24 * mln, run: async (m) => {
    await m.lend('tank');
    m.say('m43.1');
    await m.block(6, 0, ['Birinchi to‘siqni buzing', 'Снесите первый затор', 'Break the first road block']);
    await m.block(8, 1, ['Ikkinchi to‘siqni buzing', 'Снесите второй затор', 'Break the second road block']);
    await m.say('m43.2');
  } },
  { key: 'm44', who: 'laylo', title: ['Samolyot ketmasin', 'Самолёт не должен улететь', 'Stop that plane'], pay: 30 * mln, run: async (m) => {
    m.say('m44.1');
    await m.go('airport', { text: ['Aeroportga uching!', 'Летите в аэропорт!', 'Race to the airport!'], time: 1.05 });
    await m.meet('rich', 'm44.2', 'm44.3');
    await m.fly('mig', 10, 130, ['Samolyotini quvib yeting!', 'Догоните его самолёт!', 'Catch his plane!']);
    await m.say('m44.4');
  } },
  { key: 'm45', who: 'azamat', title: ['Yangi yil karvoni', 'Новогодний караван', 'The New Year convoy'], pay: 100 * mln, run: async (m) => {
    m.night();
    m.say('m45.1');
    await m.haul(['tahoe', 'g63', 'tahoe', 'malibu', 'g63', 'tahoe'], T.guard);
    await m.wave([{ model: 'tahoe', color: BLACK, tough: 3 }, { model: 'g63', color: BLACK, tough: 4 }, { model: 'tahoe', color: BLACK, tough: 3 }], ['So‘nggi to‘lqin', 'Последняя волна', 'The last wave']);
    await m.fly('heli', 10, 200, ['Sovg‘alarni osmondan tarqating', 'Разбросайте подарки с неба', 'Drop the presents from the sky']);
    await m.meet(['azamat', 'laylo', 'zokir'], 'm45.2', 'm45.3', 'm45.4', 'm45.5');
  } },
];

/** After the story: one of these at a time, and `k` (1, 1.1, 1.2 …) makes each harder and dearer than the last. */
export const BIG: Tr = ['Katta ish: ikkitasi birda', 'Большое дело: два в одном', 'The big one: two in one'];
export const CONTRACTS: { key: string; who: string; title: Tr; tank?: boolean; run: (m: M, k: number) => Promise<void> }[] = [
  { key: 'mx.ram', who: 'ogri', title: ['Qochoq', 'Беглец', 'The runaway'], run: (m, k) => m.ram({ model: k > 1.5 ? 'malibu' : 'lacetti', color: BLACK, top: 20 * Math.sqrt(k), tough: k, near: 55 }, T.stop) },
  { key: 'mx.go', who: 'laylo', title: ['Shoshilinch', 'Срочно', 'Urgent'], run: async (m, k) => { await m.go('addr:200-400', { text: ['Posilkani oling', 'Заберите посылку', 'Pick up the parcel'] }); await m.go('addr:500-900', { text: ['Vaqtida yetkazing', 'Доставьте вовремя', 'Deliver it in time'], time: Math.max(0.95, 1.4 - (k - 1) * 0.3), who: 'aka' }); } },
  { key: 'mx.gentle', who: 'ramil', title: ['Ming yillik choynak', 'Тысячелетний чайник', 'The thousand year old teapot'], run: async (m, k) => { await m.go('addr:200-400', { text: ['Choynakni oling', 'Заберите чайник', 'Pick up the teapot'] }); await m.go('addr:400-800', { text: ['Sindirmang!', 'Не разбейте!', 'Don’t break it!'], gentle: true, time: Math.max(1.1, 1.7 - (k - 1) * 0.3), who: 'ota' }); } },
  { key: 'mx.haul', who: 'farhod', title: ['Yana karvon', 'Снова караван', 'Another convoy'], run: (m, k) => m.haul(['nexia', 'cobalt', 'lacetti', 'malibu', 'song', 'malibu', 'g63'].slice(0, Math.min(7, 2 + Math.round((k - 1) * 5))), T.guard) },
  { key: 'mx.race', who: 'jasur', title: ['Revansh', 'Реванш', 'The rematch'], run: (m, k) => m.race(k > 1.3 ? 'lm:friendship' : 'lm:circus', { model: 'lacetti', color: 0xe2641c, look: 'jasur', top: 21 * Math.sqrt(k) }, ['Jasurdan oldin yeting', 'Опередите Жасура', 'Get there before Jasur']) },
  { key: 'mx.lose', who: 'zokir', title: ['Yangi to‘da', 'Новая банда', 'A new gang'], run: async (m, k) => { await m.go('addr:200-400', { text: ['Yukni oling', 'Заберите груз', 'Get the cargo'] }); await m.lose(Math.min(4, 1 + Math.round(k * 1.2)), 45 + k * 15, T.away, { model: k > 1.4 ? 'malibu' : 'cobalt', color: BLUE }); } },
  { key: 'mx.catch', who: 'kapitan', title: ['Cho‘ntakkesar', 'Карманник', 'The pickpocket'], run: (m, k) => m.nab('ogri', T.catch, Math.min(5.5, 4.6 + (k - 1))) },
  { key: 'mx.tank', who: 'botir', title: ['Tank sayri', 'Прогулка на танке', 'A ride in the tank'], tank: true, run: async (m, k) => { await m.lend('tank'); await m.smash(8 + Math.round(k * 4), 120, ['Mashinalarni ezing!', 'Давите машины!', 'Crush the cars!']); } },
  { key: 'mx.fly', who: 'farhod', title: ['Havo kuryeri', 'Воздушный курьер', 'Air courier'], run: (m, k) => m.fly('heli', Math.min(16, 5 + Math.round(k * 2)), Math.round((5 + Math.round(k * 2)) * 21 / Math.sqrt(k) + 25), ['Halqalardan uchib o‘ting', 'Пролетите сквозь кольца', 'Fly through the rings']) },
  { key: 'mx.jet', who: 'kapitan', title: ['Tovushdan tez', 'Быстрее звука', 'Faster than sound'], run: (m, k) => m.fly(k > 1.4 ? 'mig' : 'jet', Math.min(16, 5 + Math.round(k * 2)), 60 + Math.round(k * 30), ['Halqalardan uchib o‘ting', 'Пролетите сквозь кольца', 'Fly through the rings']) },
  { key: 'mx.tail', who: 'laylo', title: ['Sirli Tahoe', 'Загадочный «Тахо»', 'The mysterious Tahoe'], run: async (m, k) => { m.night(); await m.tail({ model: 'tahoe', color: BLACK, top: 12 + k * 2 }, T.follow, 40 + k * 12); await m.ram({ model: 'tahoe', color: BLACK, top: 19 * Math.sqrt(k), tough: 1 + k, near: 45 }, T.stop); } },
  { key: 'mx.cake', who: 'kelin', title: ['Uch qavatli tort', 'Трёхэтажный торт', 'A three storey cake'], run: async (m, k) => { await m.go('cafe', { text: ['Tortni oling', 'Заберите торт', 'Pick up the cake'] }); await m.go('hall', { text: ['Tort yiqilmasin!', 'Не уроните торт!', 'Don’t drop the cake!'], gentle: true, time: Math.max(1, 1.6 - (k - 1) * 0.2), who: 'kuyov' }); } },
  { key: 'mx.f1', who: 'bloger', title: ['Formula ko‘chada', 'Формула на улице', 'Formula in the street'], run: async (m, k) => { await m.lend('f1'); await m.race(k > 1.5 ? 'lm:friendship' : 'lm:independence', { model: 'm5', color: BLACK, look: 'jasur', top: 30 * Math.pow(k, 0.3) }, ['Birinchi keling', 'Придите первым', 'Come first']); } },
  { key: 'mx.wave', who: 'azamat', title: ['Qora Tahoelar', 'Чёрные «Тахо»', 'The black Tahoes'], run: (m, k) => m.wave(Array.from({ length: Math.min(5, 1 + Math.round(k)) }, () => ({ model: 'tahoe', color: BLACK, tough: 1 + k })), ['Hammasini to‘xtating', 'Остановите всех', 'Stop them all']) },
];
