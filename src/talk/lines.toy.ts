// At a wedding in the evening (courier/bazm.ts): the hungry groom, the aunt who marries everybody off, and people who
// are famous in this game only (courier/stars.ts). Invented, every one of them. The same form as in lines.ts.
import type { Line } from './lines';

export const TOY_LINES: Record<string, Line> = {
  'wb.1': ['me', 'To‘ylar muborak! Qo‘sha qaringlar!', 'Поздравляю! Живите долго и счастливо!', 'Congratulations! May you grow old together!'],
  'wb.2': ['kuyov', 'Rahmat, aka… Sekin ayting: yoningizda non yo‘qmi? Ertalabdan beri ochman!', 'Спасибо, ака… Только тихо: хлеба с собой нет? Я с утра голодный!', 'Thank you… Quietly now: have you got any bread on you? I’ve been hungry since morning!'],
  'wb.a1': ['me', 'Mana, somsa. Hech kim ko‘rmasin!', 'Вот, самса. Чтобы никто не видел!', 'Here, a samsa. Don’t let anybody see!'],
  'wb.a2': ['kelin', 'Men ko‘rdim. Yarmi meniki!', 'А я видела. Половина моя!', 'I saw that. Half of it is mine!'],
  'wb.b1': ['me', 'Chidang, kuyov, hamma sizga qarab o‘tiribdi.', 'Терпите, жених, все на вас смотрят.', 'Hold on, groom, everybody’s looking at you.'],
  'wb.b2': ['kelin', 'Menga chidaydigan odam ochlikkayam chidaydi!', 'Кто терпит меня, тот и голод вытерпит!', 'A man who can put up with me can put up with hunger!'],
  'wb.c1': ['me', 'Kelin, kuyov birinchi idishni qachon yuvadi?', 'Невеста, когда жених вымоет первую тарелку?', 'So when does the groom wash his first dish?'],
  'wb.c2': ['kelin', 'Ertaga! U buni hali bilmaydi.', 'Завтра! Он об этом ещё не знает.', 'Tomorrow! He doesn’t know it yet.'],

  'wx.1': ['xola', 'Bolam, o‘zingiz kimning farzandisiz? Uylanganmisiz?', 'Сынок, ты чей будешь? Женат?', 'Whose son are you, my dear? Are you married?'],
  'wx.a1': ['me', 'Hali yo‘q, xola.', 'Ещё нет, хола.', 'Not yet, auntie.'],
  'wx.a2': ['xola', 'Voy, shunday yigit-a! Jiyanim bor, ovqatiyam zo‘r, haydashiyam!', 'Ой, такой парень! У меня племянница есть: и готовит отлично, и водит!', 'Oh, such a fine lad! I have a niece: great cook, and a great driver, too!'],
  'wx.b1': ['me', 'Men ishga uylanganman, xola.', 'Я женат на работе, хола.', 'I’m married to my job, auntie.'],
  'wx.b2': ['xola', 'Voy sho‘rim! Ish osh pishirib bermaydi-ku, bolam!', 'Ой, горе! Работа тебе плов не сварит, сынок!', 'Oh dear! Your job won’t cook you plov, my dear!'],
  'wx.c1': ['me', 'Xola, avval osh, keyin kelin.', 'Хола, сначала плов, потом невеста.', 'Plov first, auntie. Then a bride.'],
  'wx.c2': ['xola', 'Ana, gapni biladi! Eying, eying, to‘ymaguncha turmaysiz!', 'Вот это по-нашему! Ешь, ешь, пока не наешься, не встанешь!', 'Now he knows what matters! Eat, eat, you’re not getting up until you’re full!'],

  'wd.1': ['pm2', 'Qani, kuryer, o‘rtaga! Raqsga tushmaganga osh yo‘q!', 'Ну-ка, курьер, в круг! Кто не танцует, тому плова нет!', 'Come on, courier, into the middle! No dance, no plov!'],
  'wd.2': ['pf2', 'Voy, beliga qarang! Qarsak, qarsak!', 'Ой, вы посмотрите на него! Хлопаем, хлопаем!', 'Oh, just look at him go! Clap, everybody, clap!'],
  'wd.3': ['pm2', 'Mana, do‘ppiga! Yasha!', 'Вот, в тюбетейку! Молодец!', 'Here, for your do‘ppi! Bravo!'],

  'ww.1': ['me', 'Uka, uyga ozgina osh bo‘ladimi?', 'Братишка, можно немного плова домой?', 'Brother, could I take a little plov home?'],
  'ww.2': ['xizmatchi', '«Uyga» deganlar o‘ttiz kishi bo‘ldi, aka! Mayli, mana, sekin chiqing!', 'Таких «домой» уже тридцать человек, ака! Ладно, вот, выходите тихонько!', 'You’re the thirtieth to say “home”, brother! All right, here, and leave quietly!'],

  'wz.1': ['me', 'Bitta selfi mumkinmi?', 'Можно одно селфи?', 'Could I get a selfie?'],

  'sh.1': ['shaxmat', 'O‘tiring. To‘y ham shaxmat: shoh jim, hamma gapni farzin aytadi.', 'Садитесь. Свадьба — те же шахматы: король молчит, всё решает ферзь.', 'Sit down. A wedding is chess: the king keeps quiet, the queen decides everything.'],
  'sh.a1': ['me', 'Bir qo‘l o‘ynaymizmi?', 'Сыграем партию?', 'Shall we play a game?'],
  'sh.a2': ['shaxmat', 'O‘n yurishda mot bo‘lasiz. Keling, savol: qaysi dona boshqalarning ustidan sakraydi?', 'Мат в десять ходов. Лучше вопрос: какая фигура перепрыгивает через другие?', 'I’d mate you in ten. A question instead: which piece jumps over the others?'],
  'sh.a3': ['shaxmat', 'To‘g‘ri, ot! Men undan qo‘rqaman.', 'Верно, конь! Я его боюсь.', 'Right, the knight! It scares me.'],
  'sh.a4': ['shaxmat', 'Yo‘q, ot! Bekatingizdan o‘tib ketdingiz.', 'Нет, конь! Вы проехали свою остановку.', 'No, the knight! You’ve gone past your stop.'],
  'sh.b1': ['me', 'Rostdan trolleybus haydaganmisiz?', 'Вы правда водили троллейбус?', 'Did you really drive a trolleybus?'],
  'sh.b2': ['shaxmat', 'Yigirma yil! Piyoda faqat oldinga yuradi, shuni o‘sha yerda o‘rgandim.', 'Двадцать лет! Пешка ходит только вперёд — там я это и понял.', 'Twenty years! A pawn only ever goes forward. That’s where I learned it.'],

  'fu.1': ['futbol', 'Oshxona eshigini man qo‘riqlayapman. Go‘sht o‘tmaydi!', 'Дверь на кухню охраняю я. Мясо не пройдёт!', 'I’m guarding the kitchen door. No meat gets past me!'],
  'fu.a1': ['me', 'Penalti tepishaylik!', 'Давайте пробьём пенальти!', 'Let’s take a penalty!'],
  'fu.a2': ['futbol', 'Go-o-ol! Buni hech kimga aytma, uka!', 'Го-о-ол! Никому не говори, братишка!', 'Go-o-oal! Don’t tell anybody, brother!'],
  'fu.a3': ['futbol', 'Ushladim! Himoyachiman-u, lekin ushladim!', 'Поймал! Я хоть и защитник, а поймал!', 'Got it! I’m only a defender, but I got it!'],
  'fu.b1': ['me', 'Umringizda nechta gol urgansiz?', 'Сколько голов вы забили за карьеру?', 'How many goals have you scored in your life?'],
  'fu.b2': ['futbol', 'Bitta. Chiroyli gol edi. Faqat o‘zimiznikiga.', 'Один. Красивый был гол. Только в свои ворота.', 'One. A beautiful goal. Only it was an own goal.'],

  'bl.1': ['bloger', 'Do‘stlar, kuryer ham shu yerda! Aka, bu oshga necha ball?', 'Друзья, курьер тоже тут! Ака, сколько баллов этому плову?', 'Friends, the courier’s here, too! How many points for this plov?'],
  'bl.a1': ['me', 'O‘n ball! Guruchi dona-dona!', 'Десять! Рис рассыпчатый!', 'Ten! Every grain of rice stands on its own!'],
  'bl.a2': ['bloger', 'O‘n ball! Oshpaz yig‘lavotti, do‘stlar!', 'Десять! Повар плачет, друзья!', 'Ten! The cook’s in tears, friends!'],
  'bl.b1': ['me', 'Olti. Go‘shtini topolmadim.', 'Шесть. Мяса я не нашёл.', 'Six. I couldn’t find the meat.'],
  'bl.b2': ['bloger', 'Voy, oshpaz kelvotti! Kapgir bilan! Qoching!', 'Ой, повар идёт! С шумовкой! Бегите!', 'Uh-oh, here comes the cook! With the big ladle! Run!'],

  'bx.1': ['polvon', 'Sekin, uka, gullarga tegib ketma. Hammasini o‘zim o‘stirganman.', 'Осторожно, братишка, не задень цветы. Все сам вырастил.', 'Careful, brother, mind the flowers. I grew every one of them.'],
  'bx.a1': ['me', 'Siz bokschi emasmidingiz?', 'Вы же были боксёром?', 'Weren’t you a boxer?'],
  'bx.a2': ['polvon', 'Ringda qirq marta yutganman. Gulzorda har kuni qo‘ng‘izga yutqazaman.', 'На ринге выиграл сорок раз. А в цветнике каждый день проигрываю жукам.', 'I won forty fights in the ring. In my garden the beetles beat me every day.'],
  'bx.b1': ['me', 'Zarbangizni ko‘rsating, aka!', 'Покажите удар, ака!', 'Show me your punch!'],
  'bx.b2': ['polvon', 'Yo‘q, stol qimmat. Ma, gul ol, oyingga berasan.', 'Нет, стол дорогой. На, возьми цветок, маме отдашь.', 'No, that table’s expensive. Here, take a flower for your mum.'],

  'xo.1': ['xonanda', 'Uch ming to‘yda kuyladim, hali ham yor-yorda yig‘layman. Ovozingiz bormi, kuryer?', 'Я пела на трёх тысячах свадеб и до сих пор плачу на «Ёр-ёр». А у вас голос есть, курьер?', 'I’ve sung at three thousand weddings, and “Yor-yor” still makes me cry. Can you sing, courier?'],
  'xo.a1': ['me', 'Bor, lekin qo‘shnilar shikoyat qiladi.', 'Есть, но соседи жалуются.', 'I can, but the neighbours complain.'],
  'xo.a2': ['xonanda', 'Bu yerda qo‘shni yo‘q. Mikrofon sizniki!', 'Здесь соседей нет. Микрофон ваш!', 'No neighbours here. The microphone’s yours!'],
  'xo.b1': ['me', 'Siz kuylang, men qarsak chalaman.', 'Вы пойте, а я похлопаю.', 'You sing, I’ll clap.'],
  'xo.b2': ['xonanda', 'Aqlli yigit. Qarsak ham san’at!', 'Умный парень. Хлопать тоже искусство!', 'Clever lad. Clapping’s an art, too!'],

  'sb.1': ['sabohat', 'Qo‘lingizni bering! Kuniga qirq kilo xamir qoraman. Kuch sinashamizmi?', 'Дайте руку! Я каждый день мешу сорок кило теста. Померимся силой?', 'Give me your hand! I knead forty kilos of dough a day. Shall we see who’s stronger?'],
  'sb.a1': ['me', 'Qani, boshladik!', 'Ну, начали!', 'All right, let’s go!'],
  'sb.a2': ['sabohat', 'Voy! Posilka tashib chiniqib ketibsiz!', 'Ого! Закалились на посылках!', 'Wow! All those parcels made you strong!'],
  'sb.a3': ['sabohat', 'Hechqisi yo‘q, uka. Mana, issiq non!', 'Ничего, братишка. Вот вам горячая лепёшка!', 'Never mind, brother. Here’s some hot bread!'],
  'sb.b1': ['me', 'Yo‘q, opa, bu qo‘l menga ishga kerak.', 'Нет, опа, эта рука мне нужна для работы.', 'No thanks, I need this arm for work.'],
  'sb.b2': ['sabohat', 'Aqlli yigit! Mana, non oling, issiq.', 'Умный парень! Вот, берите лепёшку, горячая.', 'Clever lad! Here, have some bread, it’s hot.'],
};
