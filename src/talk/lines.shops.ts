// What is said in the supermarket and the bakery café (courier/indoor.ts). Not recorded yet: shown as text.
import type { Line } from './lines';

export const SHOP_LINES: Record<string, Line> = {
  'im.till.0': ['kassir', 'Assalomu alaykum! Paket kerakmi?', 'Здравствуйте! Пакет нужен?', 'Hello! Do you need a bag?'],
  'im.till.1': ['kassir', 'Rahmat, yana keling!', 'Спасибо, приходите ещё!', 'Thank you, come again!'],
  'im.till.2': ['kassir', 'Pulingiz yetmadi-ku, aka. Yarmini qaytarib qo‘yaylikmi?', 'Не хватает денег, ака. Может, половину вернём?', 'That is not enough money, aka. Shall we put half of it back?'],
  'im.run': ['qorovul', 'Hoy! Pulini kim to‘laydi?! Militsiya!', 'Эй! А платить кто будет?! Милиция!', 'Hey! Who is going to pay for that?! Police!'],
  'im.q.0': ['xaridor', 'Uka, yuqoridagi guruchni olib bering, bo‘yim yetmayapti.', 'Братишка, достаньте рис с верхней полки, не дотягиваюсь.', 'Brother, could you get me the rice from the top shelf? I can’t reach it.'],
  'im.q.a': ['me', 'Mana, opa! Yana nima kerak?', 'Держите, опа! Что ещё достать?', 'Here you are, opa! Anything else?'],
  'im.q.b': ['me', 'Shoshib turibman, opa, uzr.', 'Спешу, опа, извините.', 'I’m in a hurry, opa, sorry.'],
  'im.q.1': ['xaridor', 'Umringdan baraka top! Mana, choychaqa.', 'Дай бог здоровья! Вот, на чай.', 'God bless you! Here, a little something for tea.'],
  'cf.in.0': ['shirinchi', 'Xush kelibsiz! Napoleon hozirgina tayyor bo‘ldi.', 'Добро пожаловать! «Наполеон» только что готов.', 'Welcome! The Napoleon cake has just been made.'],
  'cf.in.1': ['shirinchi', 'Yoqimli ishtaha! Xohlagan stolga o‘tiring.', 'Приятного аппетита! Садитесь за любой столик.', 'Enjoy! Sit wherever you like.'],
  'cf.t1.0': ['hamroh', 'O‘tiring, joy bo‘sh! Kuryermisiz? Mening buyurtmam ham sizdami?', 'Садитесь, свободно! Вы курьер? Мой заказ случайно не у вас?', 'Sit down, it’s free! Are you a courier? Is my order with you, by any chance?'],
  'cf.t1.a': ['me', 'Balki! Avval choy ichib olay.', 'Может быть! Только сначала чай допью.', 'Maybe! Let me finish my tea first.'],
  'cf.t1.b': ['me', 'Sizniki kecha yetib borgan!', 'Ваш ещё вчера доставили!', 'Yours was delivered yesterday!'],
  'cf.t1.1': ['hamroh', 'Ha-ha! Gapga ustasiz. Tortim sizdan, choyi mendan!', 'Ха-ха! За словом в карман не лезете. Чай с меня!', 'Ha-ha! Quick with words. The tea is on me!'],
  'cf.t2.0': ['hamroh', 'Eshitdingizmi, bitta kuryer vertolyot sotib olibdi!', 'Слышали, один курьер вертолёт купил!', 'Have you heard? A courier has bought a helicopter!'],
  'cf.t2.a': ['me', 'U men-ku!', 'Так это же я!', 'That was me!'],
  'cf.t2.b': ['me', 'Qayerdan pul topibdi, a?', 'И откуда только деньги, а?', 'Where did he get the money, eh?'],
  'cf.t2.1': ['hamroh', 'Voy, bo‘lmagan gap! Baribir omad sizga!', 'Да не может быть! Ну, удачи вам!', 'No way! Well, good luck to you anyway!'],
  'cf.t3.0': ['hamroh', 'Qor yog‘yapti, choy issiq. Yana nima kerak odamga?', 'Снег идёт, чай горячий. Что ещё человеку надо?', 'It’s snowing and the tea is hot. What more does one need?'],
  'cf.t3.a': ['me', 'Bitta ekler ham kerak-da.', 'Ещё один эклер не помешал бы.', 'One more éclair would not hurt.'],
  'cf.t3.b': ['me', 'Probkasiz ko‘cha!', 'Улицу без пробок!', 'A street with no traffic jam!'],
  'cf.t3.1': ['hamroh', 'To‘g‘ri aytasiz! Mana, mendan ekler.', 'И то верно! Держите, эклер от меня.', 'True enough! Here, an éclair from me.'],
};
export const SHOP_NAMES: Record<string, [string, string, string]> = { kassir: ['Kassir', 'Кассир', 'Cashier'], qorovul: ['Qorovul', 'Охранник', 'Guard'], xaridor: ['Xaridor opa', 'Покупательница', 'Shopper'], shirinchi: ['Sotuvchi', 'Продавец', 'Baker'], hamroh: ['Mehmon', 'Гость', 'Guest'] };
