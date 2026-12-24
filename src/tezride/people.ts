// The people who ask for a seat. Names are personal names, everything else is in three languages.
import type { PersonLook } from '../engine/people';
import { getLang } from '../shared/i18n';
import type { Tri } from './config';

export interface Persona {
  id: string;
  name: string;
  /** shown on the avatar */
  initials: string;
  color: string;
  look: PersonLook;
  role: Tri;
  /** the message that comes with the request */
  msg: Tri;
  /** what they say on a call through Tezride: a hint at what they can pay */
  hint: Tri;
  /** what they start talking about on the road */
  open: Tri;
  /** the little story they tell when the driver shows interest */
  story: Tri;
  /** what they write with five stars */
  praise: Tri;
  /** who rings the driver to ask about them */
  relative: Tri;
  /** how far above the fuel share they are ready to go: 1 = exactly the share */
  budget: number;
  patience: number;
  rating: number;
  seats: 1 | 2;
  /** prefers a quiet car to a chat */
  quiet?: boolean;
  child?: boolean;
}

export const PERSONAS: Persona[] = [
  {
    id: 'dilnoza', name: 'Dilnoza opa', initials: 'D', color: '#b23a48',
    look: { shirt: 0xb23a48, pants: 0xb23a48, skin: 0xe2b48c, hair: 0x1c1512, hat: 'scarf', hatColor: 0xf2ede4, female: true, outfit: 'dress', hairStyle: 'bun' },
    role: ['O‘qituvchi', 'Учительница', 'Teacher'],
    msg: ['Assalomu alaykum! Onamni ko‘rgani ketyapman, bitta joy bormi?', 'Здравствуйте! Еду навестить маму, есть одно место?', 'Hello! I am going to see my mother, is there one seat?'],
    hint: ['O‘qituvchining oyligi ma’lum, uka. {0} bo‘lsa, bajonidil.', 'Зарплата учителя известна, братишка. За {0} поеду с радостью.', 'A teacher’s pay is no secret. For {0} I would gladly come.'],
    open: ['Bilasizmi, bu yo‘ldan har oy o‘taman. Pitakda bir soat kutib o‘tirardim…', 'Знаете, я езжу этой дорогой каждый месяц. На пятаке ждала по часу…', 'You know, I take this road every month. At the stand I used to wait an hour…'],
    story: ['Onam har safar somsa yopib kutadi. Kech qolsam, eshik oldida o‘tiraveradi. Bugun vaqtida yetaman!', 'Мама каждый раз печёт самсу и ждёт. Опоздаю — так и сидит у ворот. Сегодня успею вовремя!', 'My mother bakes somsa and waits each time. If I am late she just sits by the gate. Today I will be on time!'],
    praise: ['Vaqtida yetib keldik, onam xursand. Rahmat!', 'Приехали вовремя, мама рада. Спасибо!', 'We arrived on time, mother is happy. Thank you!'],
    relative: ['qizi', 'дочь', 'daughter'],
    budget: 1.08, patience: 3, rating: 4.9, seats: 1,
  },
  {
    id: 'jasur', name: 'Jasur', initials: 'J', color: '#2d4a7a',
    look: { shirt: 0x2d4a7a, pants: 0x3b5a82, skin: 0xd6a47a, hair: 0x17120f, hat: 'cap', hatColor: 0x2b2f36, outfit: 'tshirt', build: 'slim', shoes: 0xe9e7e0 },
    role: ['Talaba', 'Студент', 'Student'],
    msg: ['Salom aka! Talabaman, dam olish kuniga uyga ketyapman. Ozgina arzonroq bo‘ladimi?', 'Салам, ака! Я студент, еду домой на выходные. Можно чуть дешевле?', 'Hi! I am a student going home for the weekend. Could it be a little cheaper?'],
    hint: ['Rostini aytsam, stipendiya kelmadi. {0} dan ortig‘iga kuchim yetmaydi, aka.', 'Если честно, стипендия не пришла. Больше {0} не потяну, ака.', 'Honestly, the grant has not come. I cannot stretch past {0}.'],
    open: ['Aka, sessiya yopildi! Ikki hafta uxlamadim, desam ishonasizmi?', 'Ака, сессию закрыл! Две недели не спал, поверите?', 'I passed my exams! Would you believe I have not slept for two weeks?'],
    story: ['Birinchi bo‘lib oyimning oshini yeyman, keyin uch kun uxlayman. Sumkada esa — bir oylik kir.', 'Сначала съем мамин плов, потом буду спать три дня. А в сумке — стирка за месяц.', 'First my mum’s plov, then three days of sleep. And the bag holds a month of laundry.'],
    praise: ['Arzon va qulay. Pitakdan ancha yaxshi!', 'Дёшево и удобно. Гораздо лучше пятака!', 'Cheap and comfortable. Much better than the taxi stand!'],
    relative: ['onasi', 'мама', 'mother'],
    budget: 0.86, patience: 2, rating: 4.7, seats: 1,
  },
  {
    id: 'bobur', name: 'Bobur aka', initials: 'B', color: '#3a6b4a',
    look: { shirt: 0xf2f2ee, pants: 0x23262b, skin: 0xc9956a, hair: 0x17120f, hat: 'doppi', hatColor: 0x1b1c1f, outfit: 'shirt', sleeves: 'short', beard: 'moustache', build: 'heavy' },
    role: ['Tadbirkor', 'Предприниматель', 'Trader'],
    msg: ['Assalomu alaykum. Ertaga bozor, bugun yetib olishim kerak. Narxi muhim emas, vaqtida yursak bo‘ldi.', 'Здравствуйте. Завтра базар, надо доехать сегодня. Цена не главное, лишь бы вовремя.', 'Hello. Market day tomorrow, I must get there today. Price matters less than leaving on time.'],
    hint: ['{0} gacha gap yo‘q. Lekin soat nechida chiqamiz — shunisini aniq ayting.', 'До {0} без разговоров. Только скажите точно, во сколько выезжаем.', 'Up to {0}, no questions. Just tell me exactly when we leave.'],
    open: ['Pitakda bir marta to‘rtinchi odamni ikki soat kutganmiz. Bozorga kech qoldim o‘shanda.', 'Однажды на пятаке четвёртого ждали два часа. Опоздал тогда на базар.', 'Once at the stand we waited two hours for the fourth passenger. I missed the market.'],
    story: ['Chust pichoqlarini sotaman. Otam ham, bobom ham usta bo‘lgan. Mana, bittasi sizga — yo‘l uchun.', 'Продаю чустские ножи. И отец, и дед были мастерами. Вот, один вам — на дорожку.', 'I sell Chust knives. My father and grandfather were smiths. Here, one for you, for the road.'],
    praise: ['Aytgan vaqtida chiqdik. Ishbilarmon odam!', 'Выехали минута в минуту. Деловой человек!', 'We left exactly on time. A man of his word!'],
    relative: ['sherigi', 'партнёр', 'business partner'],
    budget: 1.3, patience: 2, rating: 4.6, seats: 1,
  },
  {
    id: 'malika', name: 'Malika', initials: 'M', color: '#6a3d8f',
    look: { shirt: 0x6a3d8f, pants: 0x3b5a82, skin: 0xeac39d, hair: 0x1c1512, hat: 'none', female: true, outfit: 'tshirt', sleeves: 'long', hairStyle: 'long', build: 'slim', shoes: 0xe9e7e0 },
    role: ['Dasturchi', 'Программистка', 'Software developer'],
    msg: ['Salom! Yo‘lda noutbukda ishlayman, tinch haydasangiz bas. Zaryadka bormi?', 'Привет! В дороге работаю за ноутбуком, главное — ехать плавно. Зарядка есть?', 'Hi! I work on my laptop on the road, so a smooth ride is all I ask. Is there a charger?'],
    hint: ['Narxga qarab o‘tirmayman, {0} ham bo‘laveradi. Faqat chayqalmasin, kod yozaman.', 'На цену не смотрю, можно и {0}. Только без рывков — я пишу код.', 'I do not haggle, {0} is fine. Just no jolts, I will be writing code.'],
    open: ['Bir daqiqa… bo‘ldi, yubordim! Kechirasiz, reliz kuni.', 'Минутку… всё, отправила! Простите, день релиза.', 'One second… done, sent! Sorry, it is release day.'],
    story: ['Toshkentdagi kompaniyada ishlayman, lekin vodiydan. Yo‘l — mening ofisim: dovondan o‘tguncha bitta vazifa yopiladi.', 'Работаю в ташкентской компании, но из долины. Дорога — мой офис: до перевала закрываю одну задачу.', 'I work for a Tashkent company from the valley. The road is my office: one task closed before the pass.'],
    praise: ['Shunchalik silliq haydadiki, yo‘lda ishlab oldim.', 'Ехали так плавно, что я успела поработать.', 'Such a smooth ride that I got my work done.'],
    relative: ['dadasi', 'папа', 'father'],
    budget: 1.22, patience: 2, rating: 4.8, seats: 1, quiet: true,
  },
  {
    id: 'nodira', name: 'Nodira xola', initials: 'N', color: '#d08a2e',
    look: { shirt: 0x2f6f73, pants: 0x2f6f73, skin: 0xd6a47a, hair: 0x9a9a98, hat: 'scarf', hatColor: 0xf2ede4, female: true, outfit: 'atlas', pattern: 0, age: 'elder', hairStyle: 'bun' },
    role: ['Buvi', 'Бабушка', 'Grandmother'],
    msg: ['Bolam, nabiralarimga ketyapman. Savatim bor, yukxonaga sig‘adimi?', 'Сынок, еду к внукам. У меня корзина, в багажник влезет?', 'Dear, I am going to my grandchildren. I have a basket, will it fit in the boot?'],
    hint: ['Pensiyam kichkina, bolam. {0} bersam, xafa bo‘lmaysanmi? Duo qilaman.', 'Пенсия у меня маленькая, сынок. Дам {0} — не обидишься? Помолюсь за тебя.', 'My pension is small, dear. Would {0} offend you? You will be in my prayers.'],
    open: ['Bolam, yo‘l uzoq. Ol, issiq non, o‘zim yopganman. Murabbosi ham bor.', 'Сынок, дорога долгая. Бери, горячая лепёшка, сама пекла. И варенье есть.', 'The road is long, dear. Take some warm bread, I baked it myself. There is jam too.'],
    story: ['Yettita nabiram bor. Har biriga alohida murabbo: biriga o‘rik, biriga gilos… Adashtirsam, xafa bo‘lishadi!', 'У меня семеро внуков. Каждому своё варенье: кому абрикос, кому вишня… Перепутаю — обидятся!', 'I have seven grandchildren. Each gets a jam of their own: apricot, cherry… Mix them up and they sulk!'],
    praise: ['Baraka toping, bolam. O‘g‘limdek ehtiyot qilib olib keldingiz.', 'Дай вам бог, сынок. Довезли бережно, как родной.', 'Bless you, dear. You drove me as carefully as a son would.'],
    relative: ['nabirasi', 'внук', 'grandson'],
    budget: 0.92, patience: 3, rating: 5.0, seats: 1,
  },
  {
    id: 'rustam', name: 'Rustam aka', initials: 'R', color: '#5a5f66',
    look: { shirt: 0x5a5f66, pants: 0x4a4036, skin: 0xc9956a, hair: 0x8a8a8a, hat: 'doppi', hatColor: 0x1b1c1f, outfit: 'shirt', age: 'elder', beard: 'short', beardColor: 0xd9d9d4, build: 'heavy' },
    role: ['Sobiq haydovchi', 'Бывший дальнобойщик', 'Retired trucker'],
    msg: ['Assalomu alaykum, uka. O‘ttiz yil rul chayqaganman, endi yo‘lovchiman. Old o‘rindiq bo‘shmi?', 'Здравствуй, братишка. Тридцать лет за баранкой, теперь пассажир. Переднее свободно?', 'Hello, brother. Thirty years behind the wheel, now a passenger. Is the front seat free?'],
    hint: ['Yo‘l narxini bilaman, uka: {0} — halol narx. Undan oshsa, pitakka boraman.', 'Цену дороги я знаю, братишка: {0} — честная цена. Дороже — пойду на пятак.', 'I know what the road costs, brother: {0} is fair. Above that I go to the stand.'],
    open: ['Dovonni men KamAZda oshganman, qishda, zanjir bilan. Sen yaxshi haydayapsan, uka.', 'Перевал я брал на КамАЗе, зимой, на цепях. А ты хорошо ведёшь, братишка.', 'I crossed the pass in a KamAZ, in winter, on chains. You drive well, brother.'],
    story: ['Bir sir aytaymi? Yaxshi haydovchi tormozni kam bosadi — oldinga qaraydi. Yo‘lovchi choyini to‘kmasa, demak usta.', 'Сказать секрет? Хороший водитель редко тормозит — он смотрит вперёд. Не пролил пассажир чай — значит, мастер.', 'A secret? A good driver rarely brakes, he looks ahead. If a passenger’s tea stays in the cup, he is a master.'],
    praise: ['Tormozni kam bosdi, oldinga qarab haydadi. Usta!', 'Тормозил редко, смотрел вперёд. Мастер!', 'Hardly touched the brakes, eyes far ahead. A master!'],
    relative: ['o‘g‘li', 'сын', 'son'],
    budget: 1.0, patience: 1, rating: 4.5, seats: 1,
  },
  {
    id: 'kamola', name: 'Kamola', initials: 'K', color: '#2f8f9d',
    look: { shirt: 0xf2f2ee, pants: 0x2f8f9d, skin: 0xe2b48c, hair: 0x1c1512, hat: 'none', female: true, outfit: 'skirt', hairStyle: 'bun' },
    role: ['Shifokor', 'Врач', 'Doctor'],
    msg: ['Salom. Kechki navbatchilikka yetishim kerak. Aniq soat nechida yetamiz?', 'Здравствуйте. Мне нужно успеть на ночное дежурство. Во сколько точно приедем?', 'Hello. I have to make my night shift. When exactly do we arrive?'],
    hint: ['Vaqtida yetkazsangiz, {0} ga roziman. Navbatchilikka kech qolib bo‘lmaydi.', 'Довезёте вовремя — согласна на {0}. На дежурство опаздывать нельзя.', 'Get me there on time and {0} is fine. One cannot be late for a shift.'],
    open: ['Kecha uch soat uxladim. Yo‘lda mizg‘ib olsam, mayliga?', 'Вчера спала три часа. Можно я вздремну в дороге?', 'I slept three hours last night. May I doze on the way?'],
    story: ['Bolalar shifokoriman. Eng yaxshi dori — tinch uyqu. Kattalarga ham foyda, haydovchilarga ayniqsa!', 'Я детский врач. Лучшее лекарство — спокойный сон. Взрослым тоже полезно, водителям особенно!', 'I am a children’s doctor. The best medicine is calm sleep. Good for adults too, drivers above all!'],
    praise: ['Navbatchilikka dam olib yetdim. Tavsiya qilaman.', 'На дежурство приехала отдохнувшей. Рекомендую.', 'I reached my shift rested. Recommended.'],
    relative: ['hamkasbi', 'коллега', 'colleague'],
    budget: 1.15, patience: 2, rating: 4.9, seats: 1, quiet: true,
  },
  {
    id: 'otabek', name: 'Otabek aka', initials: 'O', color: '#d9a441',
    look: { shirt: 0xd9a441, pants: 0x2c3a52, skin: 0xd6a47a, hair: 0x17120f, hat: 'none', outfit: 'tshirt', beard: 'short' },
    role: ['Ota, o‘g‘li bilan', 'Отец с сыном', 'Father with his son'],
    msg: ['Assalomu alaykum! O‘g‘lim bilan ketyapmiz, ikki joy kerak. Bola yo‘lda uxlab qoladi, tinch haydaysizmi?', 'Здравствуйте! Едем с сыном, нужно два места. Малыш в дороге засыпает, поедем спокойно?', 'Hello! My son and I need two seats. The boy falls asleep on the road, will you drive gently?'],
    hint: ['Ikki joyga, har biri {0} dan bo‘lsa, kelishdik. Bolaga yarim narx demayman ham.', 'За два места, по {0} каждое — договорились. Даже полцены за ребёнка не прошу.', 'Two seats at {0} each and we have a deal. I am not even asking half price for the boy.'],
    open: ['Uka, bu mening Samandarim. Mashinada haydovchi bo‘laman, deydi. Sizga qarab o‘tiribdi.', 'Братишка, это мой Самандар. Говорит, буду водителем. Вот и смотрит на вас.', 'This is my Samandar. He says he will be a driver. He has been watching you.'],
    story: ['Buvisinikiga olib ketyapman, yozgi ta’tilga. U yerda eshak bor — bola eshakni hamma mashinadan yaxshi ko‘radi.', 'Везу к бабушке на каникулы. Там есть ослик — и он любит его больше всех машин.', 'I am taking him to his grandmother for the holidays. There is a donkey there, and he loves it more than any car.'],
    praise: ['O‘g‘lim butun yo‘l uxladi. Rahmat, uka!', 'Сын проспал всю дорогу. Спасибо, братишка!', 'My son slept the whole way. Thank you, brother!'],
    relative: ['ayoli', 'жена', 'wife'],
    budget: 1.05, patience: 2, rating: 4.8, seats: 2, child: true,
  },
];

// In Russian the names are written in Cyrillic, as the story text writes them.
const NAME_RU: Record<string, string> = {
  dilnoza: 'Дильноза опа', jasur: 'Жасур', bobur: 'Бобур ака', malika: 'Малика',
  nodira: 'Нодира хола', rustam: 'Рустам ака', kamola: 'Камола', otabek: 'Отабек ака',
};
for (const p of PERSONAS) {
  const latin = p.name;
  const name = (): string => (getLang() === 'ru' ? NAME_RU[p.id] ?? latin : latin);
  Object.defineProperty(p, 'name', { get: name, enumerable: true });
  Object.defineProperty(p, 'initials', { get: () => name()[0], enumerable: true });
}

export const personaById = (id: string): Persona => PERSONAS.find((p) => p.id === id) ?? PERSONAS[0];
