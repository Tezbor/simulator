// Good fortune: an officer who lets it pass, and a director who phones with money. The jokes to the police are pm.1–3 and what
// he says to them po.1–3; po.4 is for whoever tries it a fourth time. b25 … b300 are the calls for so many parcels.
import type { Line } from './lines';

export const LUCK_LINES: Record<string, Line> = {
  'pm.1': ['me', 'Uzr, aka, boshqa qaytarilmaydi! Kamerangiz ham o‘chiq ekan, yozmang, iltimos.', 'Простите, ака, больше не повторится! У вас и камера выключена, не пишите, пожалуйста.', 'I’m so sorry, it won’t happen again! Your camera isn’t even on, please don’t write it down.'],
  'pm.2': ['me', 'Aka, onam eshitsa, meni uydan haydaydi! Bitta kechiring, jon aka!', 'Ака, если мама узнает, она меня из дома выгонит! Простите разок, ака, дорогой!', 'If my mum hears of this, she’ll throw me out! Just this once, please!'],
  'pm.3': ['me', 'Aka, mashinada osh bor, sovib qoladi! Kechiring, endi toshbaqadek yuraman!', 'Ака, в машине плов, остынет! Простите, теперь поеду как черепаха!', 'There’s plov in the car, it’s getting cold! Forgive me, I’ll drive like a tortoise from now on!'],
  'po.1': ['pl', 'Voy, kamera o‘chiq ekan-a… Mayli, boravering. Boshqa qaytarmang!', 'Ой, и правда выключена… Ладно, езжайте. Больше так не делайте!', 'Oh, it really is off… All right, off you go. Don’t do it again!'],
  'po.2': ['pt', 'Onangizga salom ayting. Keyingi safar yozaman!', 'Маме привет. В следующий раз выпишу!', 'Give your mum my regards. Next time I’ll write it down!'],
  'po.3': ['pn', 'Osh sovimasin, boring! Lekin bu oxirgisi!', 'Пусть плов не остынет, езжайте! Но это последний раз!', 'Don’t let the plov get cold, go! But this is the last time!'],
  'po.4': ['ps', 'Bugun uch marta kechirdik. Endi yozaman!', 'Сегодня вас уже трижды простили. Теперь выписываю!', 'We’ve let you off three times today. Now I’m writing it down!'],

  'b25.1': ['azamat', 'Tabriklayman, uka! Yigirma beshta posilka! Bir million so‘m bonus sizniki!', 'Поздравляю, братишка! Двадцать пять посылок! Миллион сумов бонуса — ваш!', 'Congratulations, brother! Twenty-five parcels! A bonus of one million so‘m is yours!'],
  'b50.1': ['azamat', 'Ellikta posilka, uka! Uch million so‘m bonus! Onangizga sovg‘a oling!', 'Пятьдесят посылок, братишка! Три миллиона сумов бонуса! Купите маме подарок!', 'Fifty parcels, brother! A bonus of three million so‘m! Buy your mum a present!'],
  'b100.1': ['azamat', 'Yuzta posilka! O‘n million so‘m bonus! Siz bizning faxrimizsiz, uka!', 'Сто посылок! Десять миллионов сумов бонуса! Вы наша гордость, братишка!', 'A hundred parcels! A bonus of ten million so‘m! We’re proud of you, brother!'],
  'b200.1': ['azamat', 'Ikki yuzta posilka! Yigirma million! Man ham kuryer bo‘lsammikan?', 'Двести посылок! Двадцать миллионов! Может, и мне пойти в курьеры?', 'Two hundred parcels! Twenty million! Maybe I should become a courier too?'],
  'b300.1': ['azamat', 'Yana yuzta posilka! O‘n million so‘m bonus, uka! Charchamang!', 'Ещё сто посылок! Десять миллионов сумов бонуса, братишка! Так держать!', 'Another hundred parcels! A bonus of ten million so‘m, brother! Keep it up!'],
  'b.me': ['me', 'Voy, rahmat, aka! Tush emasmi bu? Ketdim, yana olib kelaman!', 'Ой, спасибо, ака! Это не сон? Поехал, привезу ещё!', 'Wow, thank you! Am I dreaming? I’m off to deliver some more!'],
};
