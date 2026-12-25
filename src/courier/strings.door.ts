// What the buttons say at a door, and what comes of it. The words of the people are in talk/lines.door.ts.
import { addTable } from '../shared/i18n';

addTable({
  'c.d.later': ['{0} daqiqadan keyin', 'Через {0} минут', '{0} minutes later'],
  'c.d.hour': ['Yarim soatdan keyin', 'Через полчаса', 'Half an hour later'],
  'c.d.nobody': ['Avval eshikni taqillating', 'Сначала постучите в дверь', 'Knock at the door first'],
  // the stars a customer gives
  'c.d.rate': ['{0} · {1}', '{0} · {1}', '{0} · {1}'],
  'c.d.r5a': ['Zo‘r kuryer!', 'Отличный курьер!', 'A great courier!'],
  'c.d.r5b': ['Tez va muomalasi shirin', 'Быстро и очень вежливо', 'Fast and very kind'],
  'c.d.r5c': ['Yana shu kuryer kelsin!', 'Хочу снова этого курьера!', 'Send this courier again!'],
  'c.d.r4': ['Yaxshi, rahmat', 'Хорошо, спасибо', 'Good, thank you'],
  'c.d.r3': ['Bo‘ladi', 'Нормально', 'It was OK'],
  'c.d.r2': ['Muomalasi qo‘polroq', 'Грубовато', 'Rather rude'],
  'c.d.r1': ['Boshqa kelmasin!', 'Чтоб больше не приезжал!', 'Never again!'],
  'c.d.avg': ['Yulduzlar: {0}', 'Звёзды: {0}', 'Stars: {0}'],
  'c.d.avgHow': ['Mijozlar bahosi 4,8 dan yuqori bo‘lsa, har posilkaga +10% to‘lanadi', 'Если оценка выше 4,8, за каждую посылку платят +10%', 'Above 4.8 stars every parcel pays 10% more'],
  // no money
  'c.d.pul.a': ['Kartaga o‘tkazsin, kutaman', 'Пусть переведёт на карту, подожду', 'Let them send it to the card, I’ll wait'],
  'c.d.pul.b': ['Ertaga bersin, ishonaman', 'Пусть отдаст завтра, я верю', 'They can pay tomorrow, I trust them'],
  'c.d.pul.c': ['Pulsiz berolmayman', 'Без денег не отдам', 'No money, no parcel'],
  'c.d.pul.paid': ['{0} pulni o‘tkazdi, ustiga rahmat ham: +{1}', '{0}: деньги пришли, и сверху спасибо: +{1}', '{0} has paid, with a thank-you on top: +{1}'],
  'c.d.pul.lost': ['{0} pulni bermadi: −{1}', '{0}: деньги так и не отдали: −{1}', '{0} never paid: −{1}'],
  // refuses
  'c.d.rad.a': ['Yorlig‘ini ko‘rsataman', 'Показать наклейку', 'Show the label'],
  'c.d.rad.b': ['Qo‘ng‘iroq qilib aniqlaymiz', 'Позвонить и выяснить', 'Ring and find out'],
  'c.d.rad.c': ['Qaytarib olib ketaman', 'Увезти обратно', 'Take it back'],
  // forgot the code
  'c.d.kod.a': ['SMSni qayta yuboraman', 'Отправить СМС ещё раз', 'Send the text again'],
  'c.d.kod.b': ['Kodsiz berib yuboraman', 'Отдать без кода', 'Hand it over without the code'],
  'c.d.kod.c': ['Kodsiz berolmayman', 'Без кода не отдам', 'Not without the code'],
  'c.d.kod.fine': ['Fargo: kodsiz berilgan posilka uchun jarima −{0}', 'Fargo: штраф за выдачу без кода −{0}', 'Fargo: a fine for handing over without the code −{0}'],
  // the wrong colour
  'c.d.niz.a': ['Buyurtmani birga ko‘ramiz', 'Посмотреть заказ вместе', 'Look at the order together'],
  'c.d.niz.b': ['Olib ketib, almashtirib beramiz', 'Увезти и поменять', 'Take it back and exchange it'],
  'c.d.niz.c': ['«Rangini men bo‘yamaganman!»', '«Это не я красил!»', '“I didn’t paint it!”'],
  // a child at the door
  'c.d.uy.a': ['Dadasini aldab chaqiraman', 'Хитростью позвать папу', 'Trick dad into coming out'],
  'c.d.uy.b': ['Kattalarni kutaman', 'Подождать взрослых', 'Wait for the grown-ups'],
  'c.d.uy.c': ['Bolaga berib ketaman', 'Отдать ребёнку', 'Give it to the child'],
  'c.d.uy.open': ['Bola sovg‘ani o‘zi ochib qo‘yibdi', 'Ребёнок сам открыл чужой подарок', 'The child has opened somebody’s present'],
  // guests
  'c.d.key.a': ['Keyinroq kelaman', 'Заеду позже', 'I’ll come later'],
  'c.d.key.b': ['Bir daqiqada berib ketaman', 'Отдам за минуту', 'It’ll take a minute'],
  'c.d.key.c': ['Depo+ ga qoldiraman', 'Оставлю в Depo+', 'I’ll leave it at Depo+'],
  'c.d.key.last': ['Bu manzil oxiriga qo‘yildi', 'Этот адрес теперь последний', 'This address is now the last one'],
  // the wrong house
  'c.d.ada.a': ['Mijozga qo‘ng‘iroq qilaman', 'Позвонить клиенту', 'Ring the customer'],
  'c.d.ada.b': ['Shu odamga qoldiraman', 'Оставить у этого человека', 'Leave it with this person'],
  'c.d.ada.new': ['Yangi manzil: {0}', 'Новый адрес: {0}', 'New address: {0}'],
  'c.d.ada.lost': ['Egasi posilkasini ololmadi', 'Хозяин так и не получил посылку', 'The owner never got the parcel'],
  // a dented box
  'c.d.ez.a': ['Aybimni bo‘ynimga olaman', 'Признать вину', 'Own up'],
  'c.d.ez.b': ['Birga ochib ko‘ramiz', 'Открыть и проверить вместе', 'Open it and check together'],
  'c.d.ez.c': ['«Menga shunaqa berishgan»', '«Мне так и отдали»', '“That’s how I got it”'],
  'c.d.ez.cost': ['Zararni qopladingiz: −{0}', 'Вы возместили ущерб: −{0}', 'You paid for the damage: −{0}'],
  // in the bath
  'c.d.du.a': ['Kutaman', 'Подождать', 'Wait'],
  'c.d.du.b': ['Eshik tagiga qo‘yib ketaman', 'Оставить у двери', 'Leave it at the door'],
  'c.d.du.c': ['Tezroq chiqishini so‘rayman', 'Попросить побыстрее', 'Ask them to hurry'],
  'c.d.du.lost': ['Eshik oldidan posilkani kimdir olib ketibdi', 'Посылку у двери кто-то унёс', 'Somebody took the parcel from the door'],
  // help
  'c.d.yo.a': ['Oshxonagacha olib kiraman', 'Занести на кухню', 'Carry it to the kitchen'],
  'c.d.yo.b': ['Vaqtim yo‘q', 'Нет времени', 'No time'],
  // the dog
  'c.d.it.a': ['Kiraman', 'Зайти', 'Go in'],
  'c.d.it.b': ['Avval itni bog‘lasin', 'Пусть привяжет собаку', 'The dog must be tied up first'],
  'c.d.it.c': ['Otib beraman', 'Бросить посылку', 'Throw it over'],
  'c.d.it.pay': ['Tishlangan shim uchun: +{0}', 'За прокушенные штаны: +{0}', 'For the bitten trousers: +{0}'],
  // a birthday
  'c.d.tug.a': ['Raqsga tushaman', 'Станцевать', 'Dance'],
  'c.d.tug.b': ['Tabriklayman', 'Поздравить', 'Say happy birthday'],
  'c.d.tug.c': ['Shoshib turibman', 'Я спешу', 'I’m in a hurry'],
  // trying on
  'c.d.kiy.a': ['Mayli, kiyib ko‘rsin', 'Пусть примерит', 'Let him try it on'],
  'c.d.kiy.b': ['Avval to‘lasin', 'Сначала пусть заплатит', 'Pay first'],
  // a bargain
  'c.d.sav.a': ['Narxni men qo‘ymayman', 'Цену не я ставлю', 'I don’t set the price'],
  'c.d.sav.b': ['Besh ming mandan', 'Пять тысяч с меня', 'Five thousand is on me'],
  'c.d.sav.c': ['«Bu Chorsu emas!»', '«Это вам не Чорсу!»', '“This isn’t Chorsu!”'],
  // on the phone
  'c.d.tel.a': ['Jim kutaman', 'Молча подождать', 'Wait quietly'],
  'c.d.tel.b': ['«Man ham sizni!»', '«И я вас!»', '“I love you too!”'],
  'c.d.tel.c': ['Telefonni qo‘ysin', 'Пусть положит трубку', 'Tell him to hang up'],
  // somebody in a rage
  'c.d.ja.a': ['Uzr so‘rayman', 'Извиниться', 'Apologise'],
  'c.d.ja.b': ['Gap qaytaraman', 'Огрызнуться', 'Talk back'],
  // greetings
  'c.d.gr.a': ['Odob bilan salomlashaman', 'Вежливо поздороваться', 'Greet politely'],
  'c.d.gr.b': ['Do‘stona salom', 'По-дружески', 'A friendly hi'],
  'c.d.gr.c': ['Gapni cho‘zmayman', 'Без лишних слов', 'Get to the point'],
  // throwing
  'c.t.act': ['Otib berish', 'Бросить посылку', 'Throw it over'],
  'c.t.now': ['OTISH!', 'БРОСОК!', 'THROW!'],
  'c.t.hint': ['Halqa odam ustiga kelganda oting', 'Бросайте, когда круг окажется на человеке', 'Throw when the ring is on the person'],
  'c.t.caught': ['Ushladi! {0} metrdan!', 'Поймано! С {0} метров!', 'Caught! From {0} metres!'],
  'c.t.fell': ['Yerga tushdi, lekin butun', 'Упала, но цела', 'It fell, but it’s whole'],
  'c.t.broke': ['Ichidagi sindi: −{0}', 'Внутри разбилось: −{0}', 'It broke inside: −{0}'],
  'c.t.hit': ['Odamga tegdi! Ishonchlilik −4%', 'Попали в человека! Надёжность −4%', 'You hit a person! Reliability −4%'],
  'c.t.far': ['Uzoqqa ketdi. Olib, qayta urinib ko‘ring', 'Далеко улетела. Поднимите и попробуйте ещё', 'Too far. Pick it up and try again'],
});
