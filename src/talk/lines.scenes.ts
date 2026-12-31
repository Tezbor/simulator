// More of what can happen at the police station (sta–stm) and by the road (ma–mn), and more calls and notes.
// Who does what meanwhile is in src/courier/skits.ts.
import type { Line } from './lines';

export const SCENE_LINES: Record<string, Line> = {
  // ---- at the station: his own parcel ----
  'sta.1': ['kapitan', 'Shoshmang… Fargo formasi. Familiyangiz nima?', 'Погодите… Форма Fargo. Как фамилия?', 'Hold on… A Fargo uniform. What’s your surname?'],
  'sta.2': ['kapitan', 'Men uch kundan beri kutvotgan posilka sizda ekan-ku!', 'Так это у вас моя посылка, которую я три дня жду!', 'So you’re the one with the parcel I’ve been waiting three days for!'],
  'sta.a': ['me', 'Aka, sizga olib kelayotganda ushlab qoldingiz-da!', 'Ака, так я к вам и ехал, а вы меня поймали!', 'Sir, I was on my way to you when you caught me!'],
  'sta.a2': ['kapitan', 'Demak, o‘z posilkamni o‘zim qamabman-da…', 'Выходит, я собственную посылку арестовал…', 'So I’ve arrested my own parcel…'],
  'sta.b': ['me', 'Avval kodni ayting, keyin gaplashamiz!', 'Сначала код, потом разговор!', 'The code first, then we’ll talk!'],
  'sta.b2': ['kapitan', 'Qoida qoida… To‘rt, yetti, ikki, bir. Endi bering!', 'Правила есть правила… Четыре, семь, два, один. Давайте!', 'Rules are rules… Four, seven, two, one. Hand it over!'],
  'sta.3': ['mirshab', 'Nima ekan, o‘rtoq kapitan?', 'И что там, товарищ капитан?', 'What’s in it, Captain?'],
  'sta.4': ['kapitan', 'Tapochka. Bittasi chap, ikkinchisi ham chap.', 'Тапочки. Один левый и второй левый.', 'Slippers. One left, and the other one is left too.'],

  // ---- the captain's birthday ----
  'stb.1': ['mirshab', 'Tss! Bugun kapitanning tug‘ilgan kuni. Hech kim eslamadi deb xafa.', 'Тсс! У капитана сегодня день рождения. Обиделся: думает, все забыли.', 'Shh! It’s the captain’s birthday. He’s sulking, he thinks everybody forgot.'],
  'stb.2': ['kapitan', 'Nima pichirlashvossizlar?', 'О чём шепчетесь?', 'What are you two whispering about?'],
  'stb.a': ['me', 'Tug‘ilgan kuningiz bilan, aka! Sirenani ataylab chaldirdim, salyut o‘rniga!', 'С днём рождения, ака! Сирены — это вместо салюта!', 'Happy birthday, sir! The sirens were instead of fireworks!'],
  'stb.a2': ['kapitan', 'Sirena bilan tabriklashganini birinchi ko‘rishim… Ko‘zimga nimadir tushdi.', 'С сиреной меня ещё не поздравляли… Что-то в глаз попало.', 'Nobody ever wished me happy birthday with sirens… I’ve got something in my eye.'],
  'stb.b': ['me', 'Sovg‘a kuzovda edi, sizlar mashinani urib tashladingizlar…', 'Подарок был в машине, а вы её помяли…', 'Your present was in the car, and you dented it…'],
  'stb.b2': ['kapitan', 'Serjant! Kim urdi mashinani?!', 'Сержант! Кто помял машину?!', 'Sergeant! Who dented that car?!'],
  'stb.3': ['police', 'O‘rtoq kapitan, tort keldi! Yetkazib bergan — Fargo.', 'Товарищ капитан, торт приехал! Доставка — Fargo.', 'Captain, the cake is here! Delivered by Fargo.'],
  'stb.4': ['kapitan', 'Bir bo‘lak yeb, keyin ketasiz. Bu buyruq!', 'Съедите кусок — и свободны. Это приказ!', 'Have a slice, then you may go. That’s an order!'],

  // ---- the lie detector ----
  'stc.1': ['kapitan', 'Yangi apparat keldi. Yolg‘on gapirsangiz, chiyillaydi.', 'Новый аппарат привезли. Соврёте — запищит.', 'We’ve got a new machine. Lie, and it beeps.'],
  'stc.2': ['kapitan', 'Tezligingiz necha edi?', 'С какой скоростью ехали?', 'How fast were you going?'],
  'stc.a': ['me', 'Oltmish, aka. Roppa-rosa oltmish.', 'Шестьдесят, ака. Ровно шестьдесят.', 'Sixty, sir. Exactly sixty.'],
  'stc.a2': ['kapitan', 'Ana, chiyilladi! Men esa hech qachon qoida buzmaganman.', 'Вот, пищит! А я вот никогда правил не нарушал.', 'There, it beeped! I, on the other hand, have never broken a rule.'],
  'stc.b': ['me', 'Avval o‘zingizda sinab ko‘ring, aka!', 'А вы сначала на себе проверьте, ака!', 'Try it on yourself first, sir!'],
  'stc.b2': ['kapitan', 'Marhamat! Men ishda hech qachon uxlamayman.', 'Пожалуйста! Я на работе никогда не сплю.', 'With pleasure! I never sleep on duty.'],
  'stc.3': ['mirshab', 'O‘rtoq kapitan… yana chiyillavotti.', 'Товарищ капитан… опять пищит.', 'Captain… it’s beeping again.'],
  'stc.4': ['kapitan', 'Buzuq ekan bu apparat! Olib boringlar! Uni ham, buni ham!', 'Сломанный аппарат! Уберите! И его, и этого!', 'This machine is broken! Take it away! Him as well!'],

  // ---- the photo ----
  'std.1': ['mirshab', 'Devorga qarang. Suratga olamiz.', 'Встаньте к стене. Фотографируем.', 'Stand by the wall. We’re taking your photo.'],
  'std.a': ['me', 'Chap tomonim chiroyliroq chiqadi!', 'Слева я лучше выхожу!', 'My left side is my better side!'],
  'std.a2': ['mirshab', 'To‘g‘ri aytasiz. Yana bitta! Jilmaying! Zo‘r!', 'И правда. Ещё один! Улыбочку! Класс!', 'You’re right. One more! Smile! Lovely!'],
  'std.b': ['me', 'Filtr qo‘ysa bo‘ladimi, aka? Mushukli?', 'А фильтр можно, ака? С котиком?', 'Can I have a filter, sir? The cat one?'],
  'std.b2': ['mirshab', 'Mushuklisi faqat mayorlarga.', 'С котиком — только для майоров.', 'The cat one is for majors only.'],
  'std.2': ['kapitan', 'Serjant, bu qidiruv uchunmi yoki to‘y albomigami?!', 'Сержант, это для розыска или для свадебного альбома?!', 'Sergeant, is this for the files or for a wedding album?!'],
  'std.3': ['mirshab', 'Ikki ming layk bo‘ldi, o‘rtoq kapitan!', 'Уже две тысячи лайков, товарищ капитан!', 'Two thousand likes already, Captain!'],

  // ---- the printer ----
  'ste.1': ['kapitan', 'Protokol tayyor. Faqat printer qog‘ozni yeb qo‘ydi.', 'Протокол готов. Только принтер бумагу зажевал.', 'The report is ready. But the printer has eaten the paper.'],
  'ste.2': ['kapitan', 'Tushunasizmi shu narsaga? Tuzatsangiz, gaplashamiz.', 'Разбираетесь? Почините — договоримся.', 'Do you know about these things? Fix it and we’ll talk.'],
  'ste.a': ['me', 'O‘chirib yoqdingizmi, aka?', 'Выключать и включать пробовали, ака?', 'Have you tried turning it off and on, sir?'],
  'ste.a2': ['mirshab', 'Ishladi! Uch yildan beri ustaga pul to‘lardik!', 'Заработал! А мы три года мастеру платили!', 'It works! We’ve been paying a repairman for three years!'],
  'ste.b': ['me', 'Bitta musht yetadi. Mana!', 'Тут одного кулака хватит. Вот!', 'One good thump will do. There!'],
  'ste.b2': ['mirshab', 'Voy! Kechagi hamma protokollar chiqib ketdi!', 'Ой! Все вчерашние протоколы полезли!', 'Oh no! All of yesterday’s reports are coming out!'],
  'ste.3': ['kapitan', 'Siznikini chiqarmay qo‘ya qolaylik. Qog‘oz ham tugadi.', 'Ваш, пожалуй, печатать не будем. Бумага кончилась.', 'Let’s not print yours after all. We’re out of paper.'],

  // ---- the tourist ----
  'stf.1': ['mirshab', 'O‘rtoq kapitan, bu sayyoh bir soatdan beri nimadir deyapti. Tushunmayapmiz.', 'Товарищ капитан, турист уже час что-то объясняет. Не понимаем.', 'Captain, this tourist has been telling us something for an hour. We don’t understand.'],
  'stf.2': ['sayyoh', 'Hello! My friend! Chorsu? Plov? Where?', 'Hello! My friend! Chorsu? Plov? Where?', 'Hello! My friend! Chorsu? Plov? Where?'],
  'stf.3': ['kapitan', 'Siz bilasizmi inglizcha? Tarjima qiling!', 'Английский знаете? Переводите!', 'Do you speak English? Translate!'],
  'stf.a': ['me', 'Bo‘limingiz juda chiroyli, shu yerda yashamoqchiman, deyapti.', 'Говорит, отделение очень красивое, хочет тут жить.', 'He says your station is so lovely that he wants to live here.'],
  'stf.a2': ['kapitan', 'Rostdanmi? Serjant, choy opkeling mehmonga!', 'Правда? Сержант, чаю гостю!', 'Really? Sergeant, tea for our guest!'],
  'stf.b': ['me', 'Oshni qayerda yeydi, shuni so‘rayapti. Och odam, aka.', 'Спрашивает, где поесть плов. Голодный человек, ака.', 'He’s asking where to eat plov. The man is hungry, sir.'],
  'stf.b2': ['kapitan', 'Mehmon och o‘tirsa bo‘ladimi?! Mashinani tayyorlang!', 'Гость — и голодный?! Готовьте машину!', 'A hungry guest?! Get the car ready!'],
  'stf.4': ['sayyoh', 'Rahmat! Very good police! Five stars!', 'Rahmat! Very good police! Five stars!', 'Rahmat! Very good police! Five stars!'],
  'stf.5': ['kapitan', 'Besh yulduz dedimi? Buni tushundim. Bo‘pti, siz ham boring!', 'Пять звёзд, говорит? Это я понял. Ладно, и вы идите!', 'Five stars, he said? That I understood. All right, off you go too!'],

  // ---- the grandmother ----
  'stg.1': ['police', 'O‘rtoq kapitan, bir buvijon kirib keldi, to‘xtatolmadik!', 'Товарищ капитан, бабушка прорвалась, не удержали!', 'Captain, an old lady got past us, we couldn’t stop her!'],
  'stg.2': ['pf3', 'Qani kapitan? Bolani nega ushlab o‘tiribsan, a?', 'Где капитан? Ты зачем мальчика держишь, а?', 'Where’s the captain? Why are you keeping that boy, eh?'],
  'stg.3': ['kapitan', 'Buvijon, u qoida buzdi…', 'Бабушка, он нарушил…', 'Granny, he broke the rules…'],
  'stg.4': ['pf3', 'Sen-chi? Oltinchi sinfda derazamni sindirganing esingdami?', 'А ты? Помнишь, как в шестом классе мне окно разбил?', 'And you? Remember breaking my window in sixth grade?'],
  'stg.a': ['me', 'Buvijon, aka yaxshi odam, choy ham berdi!', 'Бабушка, ака хороший, чаем угостил!', 'Granny, he’s a good man, he even gave me tea!'],
  'stg.a2': ['pf3', 'Mana, tarbiya ko‘rgan bola! O‘rgan bundan!', 'Вот, воспитанный мальчик! Учись у него!', 'See, a boy with manners! Learn from him!'],
  'stg.b': ['me', 'Buvijon, meni rosa qo‘rqitishdi!', 'Бабушка, меня так напугали!', 'Granny, they scared me so much!'],
  'stg.b2': ['pf3', 'Hozir hammangni qulog‘ingdan cho‘zaman!', 'Сейчас всем уши надеру!', 'I’ll pull everybody’s ears in a minute!'],
  'stg.5': ['kapitan', 'Tezroq oling keting buvijonni ham, o‘zingizni ham. Iltimos…', 'Забирайте скорее и бабушку, и себя. Прошу…', 'Take the old lady and yourself out of here, quickly. Please…'],

  // ---- drifting lessons ----
  'sth.1': ['kapitan', 'Eshikni yoping. Kamera o‘chiqmi, serjant?', 'Закройте дверь. Камера выключена, сержант?', 'Close the door. Is the camera off, sergeant?'],
  'sth.2': ['kapitan', 'Ayting-chi… anovi burilishda mashinani qanaqa qilib yonlatdingiz?', 'Скажите… как вы в том повороте машину боком пустили?', 'Tell me… how did you get the car to slide in that bend?'],
  'sth.a': ['me', 'Qo‘l tormozi, aka. Keyin yengil gaz.', 'Ручник, ака. И потом чуть-чуть газа.', 'Handbrake, sir. Then a touch of gas.'],
  'sth.a2': ['kapitan', 'Yozib oling, serjant! «Yengil gaz». Yo‘q, protokolga emas!', 'Записывайте, сержант! «Чуть-чуть газа». Нет, не в протокол!', 'Write that down, sergeant! “A touch of gas.” No, not in the report!'],
  'sth.b': ['me', 'O‘zi yonlab ketdi, men faqat ushlab turdim…', 'Она сама пошла боком, я только держался…', 'It slid by itself, I was only holding on…'],
  'sth.b2': ['kapitan', 'Menda ham o‘zi ketgan. Garajning devoriga.', 'У меня тоже сама пошла. В стену гаража.', 'Mine went by itself too. Into the garage wall.'],
  'sth.3': ['mirshab', 'O‘rtoq kapitan, xizmat mashinasi yana ustaxonadami?', 'Товарищ капитан, служебная опять в ремонте?', 'Captain, is the patrol car at the garage again?'],
  'sth.4': ['kapitan', 'Bu gap shu yerda qolsin! Boring, faqat to‘g‘ri yuring!', 'Этот разговор останется здесь! Езжайте, только прямо!', 'This conversation stays in this room! Go, and drive straight!'],

  // ---- the classmate ----
  'sti.1': ['mirshab', 'Shoshma! 110-maktab? Oxirgi parta?', 'Стой! 110-я школа? Последняя парта?', 'Wait! School 110? The back desk?'],
  'sti.a': ['me', 'Voy, senmi?! Matematikani mendan ko‘chirarding!', 'Ой, это ты?! Ты же у меня математику списывал!', 'No way, it’s you! You used to copy my maths!'],
  'sti.a2': ['mirshab', 'Shuning uchun jarimani noto‘g‘ri qo‘shgan ekanman…', 'Так вот почему я штрафы неправильно складываю…', 'So that’s why I add up the fines wrong…'],
  'sti.b': ['me', 'Qarzingni bermagansan hali! Bitta somsa!', 'Ты мне ещё самсу должен!', 'You still owe me a samsa!'],
  'sti.b2': ['mirshab', 'O‘n yildan beri foizi bilan ikkita bo‘pti. Mana, ol.', 'За десять лет с процентами уже две. Держи.', 'Ten years of interest makes it two. Here you are.'],
  'sti.2': ['kapitan', 'Uchrashuv kechasi emas bu! Serjant, siz ham ikkilar bilan o‘qiganmisiz?', 'Это не вечер встречи! Сержант, вы тоже на двойки учились?', 'This isn’t a school reunion! Sergeant, were you a bad pupil too?'],
  'sti.3': ['mirshab', 'Yo‘q, o‘rtoq kapitan. Uchlar bilan!', 'Никак нет, товарищ капитан. На тройки!', 'No, Captain. A mediocre one!'],

  // ---- plov time ----
  'stj.1': ['police', 'O‘rtoq kapitan, osh damlandi!', 'Товарищ капитан, плов готов!', 'Captain, the plov is ready!'],
  'stj.2': ['kapitan', 'Payshanba, soat o‘n ikki. Qonun ham to‘xtaydi. Siz qoidani bilasizmi?', 'Четверг, двенадцать часов. Даже закон отдыхает. А вы в плове разбираетесь?', 'Thursday, twelve o’clock. Even the law takes a break. Do you know your plov?'],
  'stj.3': ['kapitan', 'Sabzi to‘g‘raladimi yoki qirg‘ichdan o‘tkaziladimi?', 'Морковь режут или трут на тёрке?', 'Do you cut the carrots or grate them?'],
  'stj.a': ['me', 'Faqat to‘g‘raladi, aka! Qirg‘ich — bu jinoyat!', 'Только режут, ака! Тёрка — это преступление!', 'Only cut, sir! Grating them is a crime!'],
  'stj.a2': ['kapitan', 'Bu odam aybsiz! Unga likopcha bering!', 'Этот человек невиновен! Тарелку ему!', 'This man is innocent! Get him a plate!'],
  'stj.b': ['me', 'Qirg‘ichdan tezroq-da, aka…', 'На тёрке же быстрее, ака…', 'But grating is faster, sir…'],
  'stj.b2': ['mirshab', 'Buni protokolga alohida yozaymi, o‘rtoq kapitan?', 'Это отдельной строкой в протокол, товарищ капитан?', 'Shall I put that in the report separately, Captain?'],
  'stj.4': ['kapitan', 'Mayli, oshdan keyin hamma kechiriladi. Yeb oling, keyin boring.', 'Ладно, после плова прощают всех. Поешьте и езжайте.', 'All right, after plov everybody is forgiven. Eat, then go.'],

  // ---- the password ----
  'stk.1': ['kapitan', 'Bazaga kirolmayapman. Parolni unutdim. Jarima ham yozilmayapti.', 'Не могу войти в базу. Пароль забыл. И штраф не выписать.', 'I can’t get into the system. I forgot the password. Can’t write your fine either.'],
  'stk.a': ['me', '«parol123» qilib ko‘ring, aka.', 'Попробуйте «parol123», ака.', 'Try “parol123”, sir.'],
  'stk.a2': ['kapitan', 'Kirdi!.. Shoshmang, siz qayerdan bilasiz?!', 'Подошёл!.. Погодите, а вы откуда знаете?!', 'It worked!.. Wait, how do you know that?!'],
  'stk.b': ['me', 'Monitorning tagidagi qog‘ozga qarang.', 'Посмотрите на бумажку под монитором.', 'Look at the note under the monitor.'],
  'stk.b2': ['kapitan', 'Serjant! Kim bu yerga «maxfiy» deb yozib yopishtirgan?!', 'Сержант! Кто приклеил сюда бумажку «секретно»?!', 'Sergeant! Who stuck a note saying “secret” on here?!'],
  'stk.2': ['mirshab', 'O‘zingiz, o‘rtoq kapitan. Unutmaslik uchun.', 'Вы сами, товарищ капитан. Чтобы не забыть.', 'You did, Captain. So you wouldn’t forget.'],
  'stk.3': ['kapitan', 'Hech narsa ko‘rmadingiz, hech narsa eshitmadingiz. Xayr!', 'Вы ничего не видели и не слышали. До свидания!', 'You saw nothing, you heard nothing. Goodbye!'],

  // ---- taken for somebody famous ----
  'stl.1': ['police', 'Voy! Bu o‘sha TikTokdagi raqsga tushadigan kuryer-ku!', 'Ой! Это же тот танцующий курьер из ТикТока!', 'Oh! It’s that dancing courier from TikTok!'],
  'stl.2': ['kapitan', 'Qaysi TikTok? Qizim har kuni ko‘radigan ekan-ku o‘shani!', 'Какой ТикТок? Так моя дочь его каждый день смотрит!', 'What TikTok? My daughter watches him every day!'],
  'stl.a': ['me', 'Ha, o‘shaman. Qizingizga dastxat beraymi?', 'Да, это я. Автограф для дочери?', 'Yes, that’s me. An autograph for your daughter?'],
  'stl.a2': ['kapitan', 'Mana shu yerga yozing. Yo‘q, bu protokol! Mayli, yozavering…', 'Вот сюда. Нет, это протокол! Ладно, пишите…', 'Right here. No, that’s the report! Oh well, go on…'],
  'stl.b': ['me', 'Yo‘q, aka, men oddiy kuryerman.', 'Нет, ака, я обычный курьер.', 'No, sir, I’m just an ordinary courier.'],
  'stl.b2': ['police', 'Kamtarligini qarang! Haqiqiy yulduz!', 'Какой скромный! Настоящая звезда!', 'So modest! A true star!'],
  'stl.3': ['mirshab', 'Bitta raqs tushib bering, keyin qo‘yib yuboramiz!', 'Один танец — и отпускаем!', 'One dance and we’ll let you go!'],
  'stl.4': ['kapitan', 'Bo‘ldi, qizim meni kechirdi. Sizni ham kechirdim!', 'Всё, дочь меня простила. И я вас прощаю!', 'There, my daughter has forgiven me. And I forgive you!'],

  // ---- the cellmate ----
  'stm.1': ['aka', 'Uka, siz ham shu yerdamisiz? Men ikki soatdan beri o‘tiribman.', 'Братишка, и вы здесь? Я уже два часа сижу.', 'You’re in here too, brother? I’ve been sitting here for two hours.'],
  'stm.2': ['aka', 'Hamma aybi o‘sha kuryerda. Posilkam kelmadi, janjal qilib yubordim.', 'Всё из-за курьера. Посылка не пришла, вот я и поскандалил.', 'It’s all the courier’s fault. My parcel didn’t come, so I made a scene.'],
  'stm.a': ['me', 'Aka… posilka mashinamda. Hozir olib chiqaman.', 'Ака… посылка у меня в машине. Сейчас принесу.', 'Sir… your parcel is in my car. I’ll get it right away.'],
  'stm.a2': ['aka', 'Voy, baraka topgur! Kapitan, bu bolani ham qo‘yib yuboring!', 'Ай, молодец! Капитан, отпустите и этого парня!', 'Bless you! Captain, let this boy go as well!'],
  'stm.b': ['me', 'Voy, qanaqa yomon kuryerlar bor-a…', 'Ай-яй, какие бывают курьеры…', 'Dear me, what some couriers are like…'],
  'stm.b2': ['aka', 'Ismi formasida yozilgan bo‘ladi, dedi… Shoshma. Formangizga qaray-chi?', 'Сказали, имя у него на форме… Стоп. А ну, покажите форму?', 'They said his name is on his uniform… Wait. Let me see yours?'],
  'stm.3': ['kapitan', 'Bo‘ldi, bo‘ldi! Ikkovingiz ham boring, uyda janjallashasizlar!', 'Всё, всё! Оба свободны, дома доругаетесь!', 'Enough, enough! Off you go, both of you, argue at home!'],

  // ---- by the road: an interview ----
  'ma.1': ['bloger', 'Okam, bir daqiqa! Efirdamiz! Eng yaxshi haydovchi kim?', 'Братан, минутку! Мы в эфире! Кто лучший водитель?', 'Hey, one minute! We’re live! Who’s the best driver?'],
  'ma.a': ['me', 'Men! Ikkinchi o‘rinda ham men!', 'Я! И на втором месте тоже я!', 'Me! And second place is me too!'],
  'ma.a2': ['bloger', 'Zo‘r! Chat yonvotti! Kapitan ham layk bosdi!', 'Огонь! Чат горит! Даже капитан лайкнул!', 'Brilliant! The chat is on fire! Even a police captain liked it!'],
  'ma.b': ['me', 'Onam. U mashina haydamaydi, lekin hammaga yo‘l ko‘rsatadi.', 'Моя мама. Она не водит, но всем показывает дорогу.', 'My mum. She doesn’t drive, but she tells everyone how to.'],
  'ma.b2': ['bloger', 'Ha-ha! Bu gap sizdan, reklama puli mandan!', 'Ха-ха! С вас шутка, с меня деньги за рекламу!', 'Ha ha! You gave me a joke, here’s some of the advertising money!'],
  // ---- a tourist looks for Registan ----
  'mb.1': ['sayyoh', 'Hello! Registon? Which way? I walk!', 'Hello! Registon? Which way? I walk!', 'Hello! Registon? Which way? I walk!'],
  'mb.a': ['me', 'Registon Samarqandda, my friend! Uch yuz kilometr!', 'Регистан в Самарканде, my friend! Триста километров!', 'Registan is in Samarkand, my friend! Three hundred kilometres!'],
  'mb.a2': ['sayyoh', 'Three hundred?! Okay… I need new shoes.', 'Three hundred?! Okay… I need new shoes.', 'Three hundred?! Okay… I need new shoes.'],
  'mb.b': ['me', 'Vokzal anavi tomonda. Poyezd, choo-choo!', 'Вокзал вон там. Поезд, choo-choo!', 'The station is over there. Train, choo-choo!'],
  'mb.b2': ['sayyoh', 'Choo-choo! Rahmat! You are my hero! Take!', 'Choo-choo! Rahmat! You are my hero! Take!', 'Choo-choo! Rahmat! You are my hero! Take!'],
  // ---- the car that will not start ----
  'mc.1': ['pm1', 'Okam, akkumulyator o‘tirib qoldi! Bitta itarib yuboring!', 'Братан, аккумулятор сел! Толкни разок!', 'Bro, my battery is flat! Give me a push!'],
  'mc.a': ['me', 'Bir, ikki… Itardik! Vitesda turibdimi?', 'Раз, два… Толкаем! Передача включена?', 'One, two… Push! Is it in gear?'],
  'mc.a2': ['pm1', 'Voy… qo‘l tormozi tortilgan ekan. Uzr, okam!', 'Ой… ручник был затянут. Извини, братан!', 'Oops… the handbrake was on. Sorry, bro!'],
  'mc.b': ['me', 'Belim og‘rivotti, aka, lekin dalda beraman: olg‘a!', 'Спина болит, ака, но морально поддержу: вперёд!', 'My back hurts, but I’ll cheer you on: go, go, go!'],
  'mc.b2': ['pm1', 'Qarang, dalda bilan ham yurib ketdi!', 'Смотри, и от поддержки завелась!', 'Look at that, cheering started it too!'],
  // ---- the fortune teller ----
  'md.1': ['xola', 'To‘xta, bolam! Yuzingda katta yo‘l ko‘rvomman!', 'Стой, сынок! Вижу на лице дальнюю дорогу!', 'Stop, my son! I see a long road in your face!'],
  'md.a': ['me', 'Men kuryerman, xola. Har kuni katta yo‘l.', 'Я курьер, хола. У меня каждый день дорога.', 'I’m a courier, auntie. Every day is a long road.'],
  'md.a2': ['xola', 'Voy, zo‘rman-a! Yana aytaman: bugun bitta eshik ochilmaydi!', 'Вот я даю! Ещё скажу: сегодня одна дверь не откроется!', 'I’m good! And another thing: today one door will stay closed!'],
  'md.b': ['me', 'Qachon Mercedes minaman, shuni ayting!', 'Скажите лучше, когда на «Мерседес» пересяду!', 'Just tell me when I’ll be driving a Mercedes!'],
  'md.b2': ['xola', 'Mercedes ko‘rinyapti… lekin yoningda o‘tiribsan, bolam.', 'Вижу «Мерседес»… но сидишь ты пассажиром, сынок.', 'I do see a Mercedes… but you’re in the passenger seat, my son.'],
  // ---- the ring ----
  'me.1': ['pm2', 'Aka, qutqaring! Bugun taklif qilaman, uzuk esa posilkada qolib ketibdi!', 'Ака, спасайте! Сегодня делаю предложение, а кольцо застряло в посылке!', 'Help! I’m proposing today, and the ring is stuck in a parcel!'],
  'me.a': ['me', 'Mana, shu qutichadir? Fargo sevgini kechiktirmaydi!', 'Не эта коробочка? Fargo с любовью не опаздывает!', 'Is it this little box? Fargo is never late for love!'],
  'me.a2': ['pm2', 'Shu! To‘yga aytaman, albatta kelasiz!', 'Она! На свадьбу позову, приходите обязательно!', 'That’s it! You’re invited to the wedding!'],
  'me.b': ['me', 'Uzuk bo‘lmasa, gayka bilan taklif qiling!', 'Нет кольца — делайте предложение с гайкой!', 'No ring? Propose with a nut from my car!'],
  'me.b2': ['pm2', 'U avtomexanik-ku… Bilasizmi, bu zo‘r fikr!', 'А она же автомеханик… Знаете, это идея!', 'Well, she is a car mechanic… You know, that’s a great idea!'],
  // ---- the survey ----
  'mf.1': ['qiz', 'So‘rovnoma! Bitta savol: tirbandlikda nima qilasiz?', 'Опрос! Один вопрос: что вы делаете в пробке?', 'A survey! One question: what do you do in a traffic jam?'],
  'mf.a': ['me', 'Qo‘shiq aytaman. Yonimdagilar oynasini yopadi.', 'Пою. Соседи закрывают окна.', 'I sing. The cars next to me close their windows.'],
  'mf.a2': ['qiz', 'Yozdim: «Shovqin manbai». Rahmat!', 'Записала: «Источник шума». Спасибо!', 'I’ve put down: “source of noise”. Thank you!'],
  'mf.b': ['me', 'Uxlayman. Orqadagilar signal bilan uyg‘otadi.', 'Сплю. Задние сигналом будят.', 'I sleep. The ones behind wake me with their horns.'],
  'mf.b2': ['qiz', 'Siz o‘ninchi odamsiz shunaqa degan. Qo‘rqinchli…', 'Вы уже десятый, кто так говорит. Страшно…', 'You’re the tenth person to say that. It’s scary…'],
  // ---- a blessing and an apple ----
  'mg.1': ['pm3', 'Bolam, shu og‘ir sumkani yo‘lning narigi betiga o‘tkazib ber.', 'Сынок, перенеси тяжёлую сумку через дорогу.', 'My son, carry this heavy bag across the road for me.'],
  'mg.a': ['me', 'Xo‘p bo‘ladi, otaxon! Voy, nima bor ichida, g‘ishtmi?', 'Конечно, отец! Ого, что там, кирпичи?', 'Of course, grandad! Oof, what’s in it, bricks?'],
  'mg.a2': ['pm3', 'Olma, bolam. Mana, ol. Baraka top, yo‘ling oq bo‘lsin!', 'Яблоки, сынок. На, возьми. Дай бог, светлой дороги!', 'Apples, my son. Here, have one. Bless you, may your road be bright!'],
  'mg.b': ['me', 'Otaxon, keling, ikkovimiz bitta-bitta dastasidan!', 'Отец, давайте вдвоём, каждый за свою ручку!', 'Grandad, let’s take one handle each!'],
  'mg.b2': ['pm3', 'Ha-ha, to‘g‘ri! Hali kuchim bor mening!', 'Ха-ха, верно! Есть ещё силы!', 'Ha ha, quite right! I’ve still got it!'],
  // ---- the ball ----
  'mh.1': ['futbol', 'Mashinangiz tagida to‘pim qoldi! Penalti edi!', 'Мой мяч под вашей машиной! Был пенальти!', 'My ball is under your car! It was a penalty!'],
  'mh.a': ['me', 'Mana to‘ping. Endi menga uzat, darvozaga uraman!', 'Держи мяч. Давай пас, забью!', 'Here’s your ball. Now pass it, I’ll score!'],
  'mh.a2': ['futbol', 'Gooool! …Qo‘shnining derazasiga. Qochdik!', 'Гооол! …Соседу в окно. Бежим!', 'Goooal! …Through the neighbour’s window. Run!'],
  'mh.b': ['me', 'Mashina himoyachi ekan, golni saqlab qoldi!', 'Машина у меня защитник, спасла ворота!', 'My car is a defender, it saved a goal!'],
  'mh.b2': ['futbol', 'Uni terma jamoaga olish kerak!', 'Её в сборную надо!', 'It should play for the national team!'],
  // ---- the hidden camera ----
  'mi.1': ['aka', 'Uka! Hamyoningiz tushib qoldi! Ichida bir million!', 'Братишка! Кошелёк уронили! Там миллион!', 'Brother! You dropped your wallet! There’s a million in it!'],
  'mi.a': ['me', 'Bu meniki emas, aka. Egasini topaylik.', 'Это не мой, ака. Давайте хозяина найдём.', 'It isn’t mine, sir. Let’s find the owner.'],
  'mi.a2': ['aka', 'Yashirin kamera! Siz bugungi yettinchi odamsiz va birinchi halol!', 'Скрытая камера! Вы сегодня седьмой и первый честный!', 'Hidden camera! You’re the seventh today, and the first honest one!'],
  'mi.b': ['me', 'Ha, meniki! Rangi… qanaqa edi?', 'Да, мой! Цвет… какой он там?', 'Yes, it’s mine! It’s… what colour is it?'],
  'mi.b2': ['aka', 'Yashirin kamera! Onangiz ham ko‘ryapti!', 'Скрытая камера! И ваша мама смотрит!', 'Hidden camera! Your mum is watching too!'],
  // ---- the melon ----
  'mj.1': ['xola', 'Qovun olmaysizmi, aylanay? Asal! Kesib ko‘rsataymi?', 'Дыню не возьмёте, дорогой? Мёд! Разрезать?', 'A melon, dear? Sweet as honey! Shall I cut it for you?'],
  'mj.a': ['me', 'Bir tilim tatib ko‘ray-chi, xola… Voy, asal ekan!', 'Дайте ломтик попробовать… Ой, и правда мёд!', 'Let me try a slice, auntie… Oh, it is honey!'],
  'mj.a2': ['xola', 'Ko‘rdingizmi! Oling, yo‘lda yeysiz. Kuryerga tekin!', 'Вот видите! Берите в дорогу. Курьерам бесплатно!', 'You see! Take some for the road. Free for couriers!'],
  'mj.b': ['me', 'Qovunni eshitish kerak, xola. Tuk-tuk… Pishgan!', 'Дыню слушать надо, хола. Тук-тук… Спелая!', 'You have to listen to a melon, auntie. Knock knock… Ripe!'],
  'mj.b2': ['xola', 'Voy, ustasi ekan! Yonimda ishlang, uka!', 'Ой, да вы мастер! Идите ко мне работать!', 'Oh, an expert! Come and work with me!'],
  // ---- chess ----
  'mk.1': ['shaxmat', 'Bitta yurish yetishmayapti! Ot bilan yuraymi yoki fil bilan?', 'Одного хода не хватает! Конём ходить или слоном?', 'I’m one move short! Knight or bishop?'],
  'mk.a': ['me', 'Ot! U svetofordan ham sakrab o‘tadi!', 'Конём! Он и светофор перепрыгнет!', 'Knight! It can jump over traffic lights!'],
  'mk.a2': ['shaxmat', 'Mot! Raqibim telefonni yopib qo‘ydi. Mana, sizning ulushingiz!', 'Мат! Соперник отключился. Вот ваша доля!', 'Checkmate! He’s hung up on me. Here’s your share!'],
  'mk.b': ['me', 'Durang so‘rang, keyin osh yegani boring!', 'Просите ничью и идите есть плов!', 'Offer a draw and go and eat plov!'],
  'mk.b2': ['shaxmat', 'Eng yaxshi strategiya shu ekan. Rahmat, ustoz!', 'Лучшая стратегия! Спасибо, учитель!', 'The best strategy of all. Thank you, master!'],
  // ---- the parking man ----
  'ml.1': ['pm2', 'Orqaga, orqaga! Chapga ol! Kelaver, kelaver… Bo‘ldi!', 'Назад, назад! Левее! Давай, давай… Стоп!', 'Back, back! To the left! Come on, come on… Stop!'],
  'ml.a': ['me', 'Aka, men umuman orqaga yurmayapman-ku!', 'Ака, я вообще-то назад не еду!', 'Sir, I’m not even reversing!'],
  'ml.a2': ['pm2', 'Shuning uchun ham zo‘r chiqdi-da! Hech narsaga urilmadik!', 'Потому так хорошо и вышло! Ни во что не врезались!', 'That’s why it went so well! We didn’t hit a thing!'],
  'ml.b': ['me', 'Rahmat, aka! Sizsiz adashib qolardim!', 'Спасибо, ака! Без вас бы пропал!', 'Thank you! I’d be lost without you!'],
  'ml.b2': ['pm2', 'Endi bitta savol: chiqib ketishda ham yordam beraymi?', 'Один вопрос: помочь выехать?', 'One question: shall I help you out again too?'],
  // ---- the goose of grandmother ----
  'mm.1': ['pf3', 'Bolam, nevaram telefonimga nimadir qildi. Hammasi teskari!', 'Сынок, внук что-то с телефоном сделал. Всё вверх ногами!', 'My son, my grandson did something to my phone. Everything is upside down!'],
  'mm.a': ['me', 'Buvijon, telefonni teskari ushlab turibsiz…', 'Бабушка, вы телефон вверх ногами держите…', 'Granny, you’re holding the phone upside down…'],
  'mm.a2': ['pf3', 'Voy, dasturchi ekansan-ku! Mana, issiq non ol!', 'Ой, да ты программист! На, горячая лепёшка!', 'Oh, you’re a programmer! Here, have some warm bread!'],
  'mm.b': ['me', 'Mana, tuzatdim! Shriftni ham kattalashtirdim.', 'Готово! И шрифт побольше сделал.', 'There, fixed! And I made the letters bigger.'],
  'mm.b2': ['pf3', 'Endi qo‘shnining rasmlarini ham ko‘raman! Umringdan baraka top!', 'Теперь и фотки соседки разгляжу! Дай бог здоровья!', 'Now I can see the neighbour’s photos too! Bless you!'],
  // ---- the dance ----
  'mn.1': ['bek', 'Kuryer! Raqs jangi! Kim yutqazsa, somsa oladi!', 'Курьер! Танцевальный баттл! Проигравший покупает самсу!', 'Courier! Dance battle! The loser buys the samsa!'],
  'mn.a': ['me', 'Ushla! Lazgini posilka bilan ko‘rganmisan?', 'Держись! Лазги с посылкой видел?', 'Watch this! Ever seen Lazgi with a parcel?'],
  'mn.a2': ['bek', 'Yutqazdim… Posilka ham o‘ynadi-ku! Mana, somsa puli.', 'Проиграл… У тебя и посылка танцует! Вот на самсу.', 'I lost… Even the parcel was dancing! Here’s the samsa money.'],
  'mn.b': ['me', 'Bugun sen yutding, okam. Belim haydovchi beli!', 'Сегодня ты победил, братан. Спина-то водительская!', 'You win today, bro. This is a driver’s back!'],
  'mn.b2': ['bek', 'Hurmat! Baribir somsa mendan!', 'Уважение! Самса всё равно с меня!', 'Respect! The samsa is on me anyway!'],

  // ---- let off, in other words ----
  'pm.5': ['me', 'Aka, spidometrim kilometrda emas, orzularda ko‘rsatadi!', 'Ака, мой спидометр показывает не километры, а мечты!', 'Sir, my speedometer doesn’t show kilometres, it shows dreams!'],
  'pm.6': ['me', 'Aka, posilkada muzqaymoq bor! Erib ketsa, bolalar yig‘laydi!', 'Ака, в посылке мороженое! Растает — дети заплачут!', 'Sir, there’s ice cream in the parcel! If it melts, children will cry!'],
  'pm.7': ['me', 'Aka, formangiz juda yarashibdi! Yangimi?', 'Ака, форма вам очень идёт! Новая?', 'Sir, that uniform really suits you! Is it new?'],
  'pm.8': ['me', 'Aka, navigator «tezroq» dedi, men quloqli bolaman!', 'Ака, навигатор сказал «быстрее», а я послушный!', 'Sir, the navigator said “faster”, and I do as I’m told!'],
};
// what the inspector says to those
Object.assign(SCENE_LINES, {
  'po.5': ['pl', 'Orzularingiz tez ekan… Boring, lekin sekinroq orzu qiling!', 'Быстрые у вас мечты… Езжайте, но мечтайте помедленнее!', 'Your dreams are fast… Off you go, but dream more slowly!'],
  'po.6': ['pt', 'Muzqaymoq? Unda tezroq! Yo‘q, sekinroq! Voy, chalg‘itdingiz!', 'Мороженое? Тогда быстрее! Нет, медленнее! Ой, запутали!', 'Ice cream? Then hurry! No, slow down! Oh, you’ve confused me!'],
  'po.7': ['pn', 'Xotinim ham sezmagan edi buni… Boring, boring!', 'Даже жена не заметила… Езжайте, езжайте!', 'Not even my wife noticed… Go on, go on!'],
  'po.8': ['ps', 'Navigatorga ayting: keyingi safar jarimani u to‘laydi!', 'Передайте навигатору: в следующий раз штраф платит он!', 'Tell your navigator that next time it pays the fine!'],
} satisfies Record<string, Line>);
/** Customers who ring after a visit to the station. */
export const MORE_CALLS = ['fl.6', 'fl.7', 'fl.8', 'fl.9', 'fl.10', 'fl.11', 'fl.12'];
Object.assign(SCENE_LINES, {
  'fl.6': ['pf1', 'Kuryer, xaritada mashinangiz politsiyada turibdi. U yerda ham mijoz bormi?', 'Курьер, на карте ваша машина в полиции. Там тоже клиент?', 'Courier, the map shows your car at the police. Is there a customer there too?'],
  'fl.7': ['pm1', 'Okam, posilkamni kapitan ochib ko‘rmadimi? U sovg‘a edi!', 'Братан, капитан мою посылку не открывал? Это подарок!', 'Bro, the captain didn’t open my parcel, did he? It’s a present!'],
  'fl.8': ['pf2', 'Telegramda videongizni ko‘rdim. Zo‘r haydarkansiz! Posilkam qani?', 'Видела вас в Телеграме. Классно ездите! А посылка где?', 'I saw your video on Telegram. Great driving! Where’s my parcel?'],
  'fl.9': ['pm3', 'Bolam, shoshilma. Men sakson yil kutganman, yana kutaman.', 'Сынок, не спеши. Я восемьдесят лет ждал, ещё подожду.', 'Don’t hurry, my son. I’ve waited eighty years, I can wait a bit more.'],
  'fl.10': ['pm2', 'Aka, posilka kerakmas endi. Hazil! Tezroq keling!', 'Ака, посылка уже не нужна. Шутка! Приезжайте скорее!', 'I don’t need the parcel any more. Only joking! Hurry up!'],
  'fl.11': ['pf3', 'Bolam, osh damladim. Posilkani ham, o‘zingni ham kutvomman.', 'Сынок, я плов поставила. Жду и посылку, и тебя.', 'My son, I’ve made plov. I’m waiting for the parcel and for you.'],
  'fl.12': ['aka', 'Uka, qamoqdan chiqqaningiz bilan! Endi menga ham bir chiqing.', 'Братишка, с выходом на свободу! Теперь и ко мне заезжайте.', 'Congratulations on your freedom, brother! Now come round to me too.'],
} satisfies Record<string, Line>);
