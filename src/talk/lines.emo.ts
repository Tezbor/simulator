// What the courier calls out from the wheel of moves, and what the people around him make of it. The same form as in
// lines.ts. A line of the wheel has a few versions: em.<move>.<n>; the answers go by voice: er.<n>.<pm1 … pf3>.
import type { Line } from './lines';

export const EMO_LINES: Record<string, Line> = {
  'em.salom.1': ['me', 'Assalomu alaykum, yaxshi odamlar!', 'Здравствуйте, люди добрые!', 'Hello, good people!'],
  'em.salom.2': ['me', 'Salom hammaga! Posilka keldi, kayfiyat ham keldi!', 'Всем привет! Посылка приехала, и настроение тоже!', 'Hi, everybody! The parcel’s here, and so is the good mood!'],
  'em.salom.3': ['me', 'Assalomu alaykum! Ishlar zo‘rmi?', 'Здравствуйте! Как дела, отлично?', 'Hello! Life treating you well?'],
  'em.zor.1': ['me', 'Zo‘r-ku! Gap yo‘q!', 'Вот это да! Нет слов!', 'That’s great! No words!'],
  'em.zor.2': ['me', 'Qoyil! Qo‘lingiz dard ko‘rmasin!', 'Браво! Золотые руки!', 'Bravo! Bless those hands!'],
  'em.zor.3': ['me', 'Barakalla! Besh baho!', 'Молодец! Пять с плюсом!', 'Well done! Top marks!'],
  'em.ketdik.1': ['me', 'Ketdik, ketdik! Osh soviydi!', 'Поехали, поехали! Плов стынет!', 'Let’s go, let’s go! The plov’s getting cold!'],
  'em.ketdik.2': ['me', 'Qani, olg‘a! Kuryer to‘xtamaydi!', 'Вперёд! Курьер не останавливается!', 'Onward! A courier never stops!'],
  'em.ketdik.3': ['me', 'Bo‘ldi, gap tamom! Yo‘lga!', 'Всё, хватит разговоров! В путь!', 'Right, enough talk! On the road!'],
  'em.uf.1': ['me', 'Uf-f… Bitta choy ichsam, odam bo‘lardim.', 'Уф… Чашку чая бы — и снова человек.', 'Phew… One cup of tea and I’d be human again.'],
  'em.uf.2': ['me', 'Voy, belim! Muzlatgich buyurtma qilgan kim o‘zi?', 'Ой, спина! Кто вообще заказал холодильник?', 'Ouch, my back! Who ordered a fridge, anyway?'],
  'em.uf.3': ['me', 'Issiq-ey… Asfalt ham erib ketay deyapti!', 'Ну и жара… Асфальт вот-вот растает!', 'This heat… Even the asphalt’s about to melt!'],
  'em.xafa.1': ['me', 'Xafa bo‘lmang endi, bir tabassum qiling!', 'Не обижайтесь, улыбнитесь разок!', 'No hard feelings! Come on, give me a smile!'],
  'em.xafa.2': ['me', 'Kechiring, aybdorman. Choy mendan!', 'Простите, виноват. Чай с меня!', 'Sorry, my fault. The tea’s on me!'],

  'er.1.pm1': ['pm1', 'Ofarin, uka! Yana bir marta!', 'Молодец, братишка! Ещё разок!', 'Bravo, brother! One more time!'],
  'er.2.pm2': ['pm2', 'Ishing yo‘qmi, uka? Mayli, zo‘r o‘ynading!', 'Работы нет, братишка? Ладно, танцуешь здорово!', 'No work to do, brother? All right, you dance well!'],
  'er.3.pm3': ['pm3', 'Yoshligimda men ham shunaqa o‘ynardim, bolam!', 'В молодости я тоже так плясал, сынок!', 'I danced like that when I was young, my boy!'],
  'er.4.pf1': ['pf1', 'Voy, kuryer raqs tushyapti! Videoga oling!', 'Ой, курьер танцует! Снимайте на видео!', 'Oh, the courier’s dancing! Somebody film this!'],
  'er.5.pf2': ['pf2', 'Yasha! Qarsak chalib yuboringlar!', 'Молодец! Похлопайте ему!', 'Bravo! Give him a round of applause!'],
  'er.6.pf3': ['pf3', 'Iloyim to‘yingda ham shunday o‘yna, bolam!', 'Дай бог тебе так сплясать на своей свадьбе, сынок!', 'May you dance like this at your own wedding, my dear!'],
};
