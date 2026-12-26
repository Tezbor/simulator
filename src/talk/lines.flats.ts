// In a block of flats: over the entry phone, on the stairs, behind the wrong door and at the right one.
import type { Line } from './lines';

export const FLAT_LINES: Record<string, Line> = {
  'f.me.up': ['me', 'Qani, ketdik! Zina — sog‘liq garovi!', 'Ну, пошли! Лестница — залог здоровья!', 'Right, off we go! Stairs keep you healthy!'],
  'f.me.lift': ['me', 'Lift yana buzuq! Mayli, oyoq bor-ku.', 'Лифт опять сломан! Ладно, ноги-то есть.', 'The lift is broken again! Never mind, I’ve got legs.'],
  'f.me.osh': ['me', 'Obbo, osh hidi! Qaysi xonadondan ekan-a?', 'Ого, пловом пахнет! Из какой же квартиры?', 'Mmm, somebody’s cooking plov! Which flat is it?'],
  'f.me.puff': ['me', 'Uf-f... Assalomu alaykum... Posilka... keldi!', 'Уф-ф... Здравствуйте... Посылка... приехала!', 'Phew... Hello... Your parcel... is here!'],
  'f.me.down': ['me', 'Alo, Fargo kuryer! Posilkangiz keldi, pastga tushib berolasizmi?', 'Алло, курьер Fargo! Посылка приехала, сможете спуститься?', 'Hello, Fargo courier! Your parcel is here, could you come down?'],
  'f.me.ok': ['me', 'Arzimaydi! Xizmatimiz shu-da.', 'Не за что! Работа такая.', 'Don’t mention it! That’s what we’re here for.'],
  'f.me.slide': ['me', 'Voh-o-o! Maktabdan beri bunaqa uchmagandim!', 'У-у-ух! Со школы так не летал!', 'Wheee! I haven’t flown like this since school!'],
  'f.me.oops': ['me', 'Uzr, eshikni adashtiribman!', 'Извините, дверью ошибся!', 'Sorry, wrong door!'],

  'f.dx.no': ['dx', 'Voy bolam, oyog‘im og‘riyapti-da. Ko‘tarilib bera qoling, jon bolam!', 'Ой, сынок, нога болит. Поднимитесь сами, родной!', 'Oh dear, my leg hurts. Do come up, there’s a good lad!'],
  'f.dx.yes': ['dx', 'Hozir tushaman, bolam! Shippagimni topib olay!', 'Сейчас спущусь, сынок! Только тапочки найду!', 'I’m coming down, dear! Just let me find my slippers!'],
  'f.dy.yes': ['dy', 'Bo‘ldi, ikki minutda pastdaman!', 'Всё, через две минуты внизу!', 'OK, down in two minutes!'],
  'f.da.yes': ['da', 'Xo‘p, tushaman. Televizorda futbol ketvotti-da...', 'Ладно, спускаюсь. А тут по телевизору футбол...', 'All right, coming. There’s football on TV, though...'],
  'f.dq.yes': ['dq', 'Voy, hozir! Faqat ustimni almashtirib olay!', 'Ой, сейчас! Только переоденусь!', 'Oh, one moment! I’ll just get changed!'],

  'f.dx.1': ['dx', 'Voy, bolam-ey! Shuncha zinani chiqib kepsiz-a!', 'Ой, сынок! По стольким ступенькам поднялись!', 'Oh, my dear! You climbed all those stairs!'],
  'f.dx.2': ['dx', 'Umringizdan baraka toping, iloyim kam bo‘lmang!', 'Дай вам бог долгих лет, ни в чём не нуждайтесь!', 'May you live long and never want for anything!'],
  'f.dx.3': ['dx', 'Boshqalar pastda tashlab ketardi. Mana, suvga bo‘lsayam oling!', 'Другие внизу бросали. Вот, возьмите хоть на водичку!', 'The others just left it downstairs. Here, buy yourself a drink!'],
  'f.dx.4': ['dx', 'To‘xtang, quruq ketmang! Issiqqina somsa, yo‘lda yeysiz.', 'Стойте, с пустыми руками не отпущу! Горячая самса, в дороге съедите.', 'Wait, not empty-handed! Hot somsa, eat it on the way.'],
  'f.dx.5': ['dx', 'Nevaramga aytaman: ana, haqiqiy yigit shunaqa bo‘ladi!', 'Внучке скажу: вот какие бывают настоящие джигиты!', 'I’ll tell my granddaughter: that’s what a real gentleman looks like!'],
  'f.dy.1': ['dy', 'O‘ziz chiqibsiz-da! Sizga haykal qo‘yish kerak!', 'Сами поднялись! Вам памятник надо поставить!', 'You came all the way up! They should build you a statue!'],
  'f.da.1': ['da', 'Barakalla, yigit! Yoshligimda men ham shunaqa uchib chiqardim.', 'Молодец, парень! В молодости и я так взлетал.', 'Well done, lad! I used to fly up these stairs too when I was young.'],
  'f.dq.1': ['dq', 'Voy, rahmat! Yettinchi buyurtmam, birinchi marta eshikkacha!', 'Ой, спасибо! Седьмой заказ, и впервые до двери!', 'Oh, thank you! My seventh order, and the first one brought to the door!'],

  'f.pm1': ['pm1', 'Yana posilkami? Qo‘shnim butun internetni sotib oldi-ku!', 'Опять посылка? Соседи весь интернет скупили!', 'Another parcel? My neighbour has bought up the whole internet!'],
  'f.db.1': ['db', 'Amaki, liftga chiqmang! Kecha ukam ikki soat o‘tirdi!', 'Дядя, не садитесь в лифт! Вчера братик два часа просидел!', 'Don’t take the lift! My little brother was stuck in it for two hours yesterday!'],
  'f.db.2': ['db', 'Amaki, menga ham posilka bormi?', 'Дядя, а мне тоже есть посылка?', 'Mister, is there a parcel for me too?'],
  'f.wrong.1': ['pm2', 'Kim u? Bu yer emas, birodar, tungi smenadan keldim!', 'Кто там? Не сюда, братан, я с ночной смены!', 'Who is it? Wrong flat, pal, I’ve just come off the night shift!'],
  'f.wrong.2': ['pf1', 'Adashdingiz! Lekin posilka bo‘lsa, menga beravering!', 'Ошиблись! Но если посылка, давайте мне!', 'Wrong door! But if it’s a parcel, I’ll take it!'],
  'f.slide': ['pf2', 'Hoy! Panjara sizga attraksionmi?!', 'Эй! Перила вам что, аттракцион?!', 'Hey! Is that railing a fairground ride to you?!'],
};
