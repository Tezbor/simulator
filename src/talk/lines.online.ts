// Between couriers who share a city: hello, sorry, and a word after the race. Every player has the courier's voice.
import type { Line } from './lines';

export const TOGETHER_LINES: Record<string, Line> = {
  'tg.hi.1': ['me', 'Salom, hamkasb! Posilkalar ko‘pmi bugun?', 'Привет, коллега! Много сегодня посылок?', 'Hello, colleague! Lots of parcels today?'],
  'tg.hi.2': ['me', 'Assalomu alaykum, kuryer! Choyga tushmaysizmi?', 'Здравствуй, курьер! На чай не заедешь?', 'Greetings, courier! Fancy a tea?'],
  'tg.hi.3': ['me', 'O-o, bizdan ekan! Yo‘lingiz ochiq bo‘lsin!', 'О-о, наши люди! Зелёной вам улицы!', 'Oh, one of us! May all your lights be green!'],
  'tg.re.1': ['me', 'Vaalaykum assalom! Ish ko‘p, vaqt kam!', 'Ваалейкум ассалом! Работы много, времени мало!', 'And hello to you! So much work, so little time!'],
  'tg.re.2': ['me', 'Salom, salom! Orqada yana o‘nta posilka bor!', 'Привет-привет! Сзади ещё десять посылок!', 'Hello, hello! There are ten more parcels in the back!'],
  'tg.re.3': ['me', 'Salom! Choy sizdan bo‘lsa, albatta boraman!', 'Привет! Если чай за вами, обязательно приеду!', 'Hello! If the tea’s on you, I’ll be there!'],
  'tg.oops.1': ['me', 'Voy, uzr, hamkasb! Tormozni qidirayotgandim!', 'Ой, прости, коллега! Я тормоз искал!', 'Oops, sorry, colleague! I was looking for the brake!'],
  'tg.oops.2': ['me', 'Sekinroq, hamkasb! Orqada tuxum bor!', 'Потише, коллега! У меня сзади яйца!', 'Easy, colleague! I’ve got eggs in the back!'],
  'tg.oops.3': ['me', 'Obbo, shuncha yo‘l turib-a, mengami?', 'Ну вот, столько места, и прямо в меня?', 'Oh come on, all this road and you pick me?'],
  'tg.win.1': ['me', 'Birinchi o‘rin! Kuryer degani mana bunaqa bo‘ladi!', 'Первое место! Вот это я понимаю, курьер!', 'First place! Now that’s what I call a courier!'],
  'tg.lose.1': ['me', 'Mayli, keyingi safar. Bugun svetoforlar menga qarshi edi.', 'Ладно, в другой раз. Сегодня все светофоры были против меня.', 'Never mind, next time. The traffic lights were against me today.'],
};
