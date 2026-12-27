// What is said in the missions (courier/missions.data.ts). Written first; recordings follow.
// `x.0` is what the caller says to win him for the job.
import type { Line } from './lines';

export const MISSION_NAMES: Record<string, [string, string, string]> = {
  botir: ['Botir ota · usta', 'Ботир ота · мастер', 'Botir ota · mechanic'], zokir: ['Zokir Ko‘zoynak', 'Закир Очки', 'Zokir Shades'], laylo: ['Laylo · Fargo', 'Лайло · Fargo', 'Laylo · Fargo'],
  jasur: ['Jasur Turbo', 'Жасур Турбо', 'Jasur Turbo'], nosir: ['Nasiya Nosir', 'Рассрочка Носир', 'Nosir Credit'], paxta: ['Paxta', 'Пахта', 'Paxta'], prof: ['Professor', 'Профессор', 'The Professor'],
  ogri: ['O‘g‘ri', 'Вор', 'The thief'], farhod: ['Farhod aka', 'Фарход ака', 'Farhod'], zulfiya: ['Zulfiya xola', 'Зульфия хола', 'Aunt Zulfiya'], onasi: ['Zokirning onasi', 'Мама Закира', 'Zokir’s mother'], doktor: ['Doktor', 'Доктор', 'The doctor'],
};

export const MISSION_LINES: Record<string, Line> = {
  // ---- 1: the first parcel ----
  'm1.0': ['sodiq', 'Uka, tez! Bir bola Matizda posilkamizni olib qochdi. Shundoq oldingda ketyapti!', 'Братишка, быстрее! Какой-то парень на «Матизе» увёз нашу посылку. Он прямо перед тобой!', 'Quick, brother! A guy in a Matiz has run off with our parcel. He is right in front of you!'],
  'm1.1': ['sodiq', 'Orqasidan bor va mashinasiga ur! To‘xtamaguncha qo‘yma!', 'Догоняй и бей ему в бампер! Не отпускай, пока не встанет!', 'Catch up and ram him! Don’t let go until he stops!'],
  'm1.2': ['ogri', 'Bo‘ldi, bo‘ldi! Olaqol! Men ichida palov bor deb o‘ylabman.', 'Всё, всё! Забирай! Я думал, там плов.', 'All right, all right! Take it! I thought there was plov inside.'],
  'm1.3': ['me', 'Ustida “poyabzal” deb yozilgan-ku, okam!', 'На ней же написано «обувь», братан!', 'It says “shoes” on the box, bro!'],
  'm1.4': ['ogri', 'O‘qishni bilsam, o‘g‘ri bo‘larmidim? Senga bir gap: buyurtmani Zokir Ko‘zoynak bergan.', 'Умел бы читать — был бы я вором? Скажу одно: заказал её Закир Очки.', 'If I could read, would I be a thief? One thing though: Zokir Shades ordered it.'],
  'm1.5': ['sodiq', 'Barakalla! Endi egasiga yetkaz, kutib o‘tiribdi.', 'Молодец! Теперь отвези хозяину, он ждёт.', 'Well done! Now take it to the owner, they are waiting.'],
  'm1.6': ['aka', 'Voy, topildimi? Rahmat, uka! Bular to‘y uchun edi. Senga gap yo‘q!', 'Ого, нашлась? Спасибо, братишка! Это на свадьбу. Ты лучший!', 'You found it? Thank you, brother! They are for a wedding. You are the best!'],
  // ---- 2: the ring ----
  'm2.0': ['laylo', 'Salom, men Laylo, Fargodanman. Nikoh yarim soatdan keyin, uzuk esa do‘konda qolib ketibdi!', 'Привет, я Лайло из Fargo. Свадьба через полчаса, а кольцо осталось в магазине!', 'Hi, I’m Laylo from Fargo. The wedding is in half an hour and the ring is still at the shop!'],
  'm2.1': ['laylo', 'Uzukni ol, keyin to‘yxonaga uch. Kuyov asabdan bodring yeyapti.', 'Забери кольцо и лети в тойхону. Жених от нервов ест огурцы.', 'Get the ring and fly to the wedding hall. The groom is eating cucumbers out of nerves.'],
  'm2.2': ['aka', 'Mana uzuk. Yo‘qotma, uyimdan qimmat turadi!', 'Вот кольцо. Не потеряй, оно дороже моего дома!', 'Here is the ring. Don’t lose it, it costs more than my house!'],
  'm2.3': ['laylo', 'Voy, to‘xta! Kuyov boshqa to‘yxonaga borib qopti! Hozir navigatorga yangi manzil tushadi.', 'Ой, стой! Жених уехал не в ту тойхону! Сейчас пришлю новый адрес.', 'Wait! The groom has gone to the wrong hall! New address coming up.'],
  'm2.4': ['kuyov', 'Uka, jonimni qutqarding! Osh ye, somsa ye, hammasini ye!', 'Братан, ты мне жизнь спас! Ешь плов, ешь самсу, ешь всё!', 'Brother, you saved my life! Have plov, have samsa, have everything!'],
  'm2.5': ['me', 'Avval barmog‘ingizga taqing, okam. Yana yo‘qolmasin.', 'Сначала наденьте на палец, а то опять потеряется.', 'Put it on your finger first, before it gets lost again.'],
  // ---- 3: medicine at night ----
  'm3.0': ['ramil', 'Tun yarmi, lekin gap jiddiy: Zulfiya xolaga dori kerak. Ichi shisha, qattiq urilma!', 'Полночь, но дело серьёзное: Зульфие холе нужно лекарство. Внутри стекло, не бейся!', 'It is midnight, but this is serious: aunt Zulfiya needs medicine. It is glass, so no bumps!'],
  'm3.1': ['ramil', 'Dorixonadan ol. Keyin sekin, lekin tez. Tushunding-ku?', 'Забери в аптеке. Потом медленно, но быстро. Ты понял.', 'Pick it up at the pharmacy. Then slowly, but fast. You know what I mean.'],
  'm3.2': ['doktor', 'Uchta shisha. Bittasi sinsa, qolgan ikkitasi xafa bo‘ladi.', 'Три флакона. Разобьётся один — двое других обидятся.', 'Three bottles. If one breaks, the other two will be upset.'],
  'm3.3': ['zulfiya', 'Keldingmi, bolam? Dori mushugimga edi. O‘zim soppa-sog‘man!', 'Приехал, сынок? Лекарство-то кошке. Сама я здорова!', 'You came, dear? The medicine is for my cat. I am perfectly well!'],
  'm3.4': ['me', 'Mushukka?! Xola, tunning yarmi-ku!', 'Кошке?! Хола, ночь на дворе!', 'For the cat?! Auntie, it is the middle of the night!'],
  'm3.5': ['zulfiya', 'Mushuk ham jon-da! Ma, somsa ol. Aytgancha, ko‘chada qora ko‘zoynakli bolalar aylanib yuribdi.', 'Кошка тоже человек! На, самсу возьми. Кстати, по улице ходят парни в чёрных очках.', 'A cat has a soul too! Here, have a samsa. By the way, there are boys in dark glasses about.'],
  // ---- 4: the tail ----
  'm4.0': ['sodiq', 'Tunda qora ko‘zoynakdagilar yana posilka o‘g‘irladi. Bitta Damas chiqib ketyapti. Bildirmasdan ergash!', 'Ночью ребята в чёрных очках снова украли посылки. Выезжает «Дамас». Следи за ним, но тихо!', 'The boys in dark glasses stole more parcels last night. A Damas is leaving now. Follow it, quietly!'],
  'm4.1': ['sodiq', 'Yaqin borma, sezib qoladi. Uzoqlashma ham, yo‘qotasan.', 'Близко не подъезжай — заметит. И не отставай — потеряешь.', 'Not too close or they will notice. Not too far or you will lose them.'],
  'm4.2': ['me', 'Sodiq aka, ular eski omborga kirdi. Darvozada katta ko‘zoynak chizilgan.', 'Содик ака, они заехали на старый склад. На воротах нарисованы огромные очки.', 'Sodiq, they went into an old warehouse. There is a huge pair of glasses painted on the gate.'],
  'm4.3': ['sodiq', 'Demak, bu Zokir Ko‘zoynakning to‘dasi. Ular uxlaganda ham ko‘zoynakni yechmaydi.', 'Значит, это банда Закира Очки. Они даже спят в очках.', 'So it is Zokir Shades’ gang. They wear those glasses even in their sleep.'],
  // ---- 5: the first crate ----
  'm5.0': ['laylo', 'Zokirning omborida bir temir quti bor, ustida Fargo yozuvi! Kirib olib chiqasan. Qo‘rqma, men aloqadaman.', 'На складе Закира стоит железный ящик с надписью Fargo! Зайдёшь и вынесешь. Не бойся, я на связи.', 'There is an iron crate in Zokir’s warehouse with Fargo on it! You go in and get it. Don’t worry, I’m on the line.'],
  'm5.1': ['me', 'Voy, buncha og‘ir! Ichida nima bor, choyxonami?', 'Ого, какой тяжёлый! Что внутри, чайхана?', 'So heavy! What is inside, a teahouse?'],
  'm5.2': ['laylo', 'Ko‘rib qolishdi! Gazga bos!', 'Тебя заметили! Жми на газ!', 'They have seen you! Step on it!'],
  'm5.3': ['zokir', 'Hoy, Fargo! Qutimni qaytar! Men uni halol o‘g‘irlaganman!', 'Эй, Fargo! Верни ящик! Я его честно украл!', 'Hey, Fargo! Give me back my crate! I stole it fair and square!'],
  'm5.4': ['laylo', 'Zo‘r! Endi Botir otaning ustaxonasiga olib bor. U eski temirni tushunadi.', 'Отлично! Теперь вези в мастерскую Ботира ота. Он разбирается в старом железе.', 'Great! Now take it to Botir ota’s workshop. He knows old iron.'],
  'm5.5': ['botir', 'Obbo... Bu zanjir-ku, bolam. Tank zanjiri! Qirq yildan beri ko‘rmagandim.', 'Обба... Это же гусеница, сынок. Танковая! Сорок лет такой не видел.', 'Well, well... These are tracks, son. Tank tracks! I haven’t seen any for forty years.'],
  'm5.6': ['me', 'Tank?! Ota, men kuryerman, general emasman!', 'Танк?! Ота, я курьер, а не генерал!', 'A tank?! Ota, I am a courier, not a general!'],
  'm5.7': ['botir', 'Zokir muzeydagi tankni bo‘laklab o‘g‘irlagan. Qolganini top, men yig‘ib beraman.', 'Закир украл танк из музея по частям. Найди остальное, а я соберу.', 'Zokir stole the museum’s tank piece by piece. Find the rest and I will put it together.'],
  // ---- 6: the cake ----
  'm6.0': ['ramil', 'Uch qavatli tort! Ustida shakardan oqqush. Oqqushning boshi uzilsa, mijoz ham boshimizni uzadi.', 'Торт в три этажа! Сверху сахарный лебедь. Если лебедь потеряет голову — мы тоже.', 'A cake with three floors and a sugar swan on top. If the swan loses its head, so do we.'],
  'm6.1': ['ramil', 'Silliq hayda. Chuqurdan ham, politsiyadan ham ehtiyot bo‘l.', 'Веди плавно. Береги от ям и от полиции.', 'Drive smoothly. Mind the potholes, and the police.'],
  'm6.2': ['onasi', 'Voy, oqqushi tirik-ku! Barakalla, o‘g‘lim. Bugun yetmishga kirdim.', 'Ой, лебедь-то целый! Молодец, сынок. Мне сегодня семьдесят.', 'Oh, the swan is alive! Well done, son. I am seventy today.'],
  'm6.3': ['me', 'Tug‘ilgan kuningiz bilan, xola! Yuz yil yashang!', 'С днём рождения, хола! Живите сто лет!', 'Happy birthday, auntie! May you live to a hundred!'],
  'm6.4': ['onasi', 'O‘g‘lim Zokir ham kelmoqchi edi. Doim ko‘zoynakda yuradi, bechora, oftobdan qo‘rqadi.', 'Мой сын Закир тоже обещал приехать. Всё в очках ходит, бедный, солнца боится.', 'My son Zokir was going to come too. Always in dark glasses, poor boy, afraid of the sun.'],
  'm6.5': ['me', 'Zokir?.. Ha, eshitganmiz, xola. Mashhur bola.', 'Закир?.. Да, слышали, хола. Известный парень.', 'Zokir?.. Yes, we have heard of him, auntie. A famous boy.'],
  // ---- 7: Jasur Turbo ----
  'm7.0': ['jasur', 'Men Jasur Turbo, shaharda eng tez kuryerman! Sen esa eng sekin toshbaqasan. Teleminoragacha poyga!', 'Я Жасур Турбо, самый быстрый курьер города! А ты самая медленная черепаха. Гонка до телебашни!', 'I am Jasur Turbo, the fastest courier in town! You are the slowest tortoise. Race you to the TV tower!'],
  'm7.1': ['jasur', 'Orqamda chang yutib qol, Fargo!', 'Глотай мою пыль, Fargo!', 'Eat my dust, Fargo!'],
  'm7.2': ['jasur', 'Bo‘lishi mumkin emas! Shinam... shamol... oy ham noto‘g‘ri turgan edi!', 'Не может быть! Шина... ветер... и луна не так стояла!', 'Impossible! My tyre... the wind... even the moon was in the wrong place!'],
  'm7.3': ['me', 'Turboni choynakka taqqan ekansan, okam.', 'Ты, похоже, турбину на чайник поставил, братан.', 'Looks like you put your turbo on a teapot, bro.'],
  'm7.4': ['jasur', 'Mayli, yutding. Hurmat! Biror kun kerak bo‘lsam, qo‘ng‘iroq qil.', 'Ладно, ты выиграл. Уважаю! Понадоблюсь — звони.', 'Fine, you won. Respect! If you ever need me, call.'],
  // ---- 8: Farhod's lorry ----
  'm8.0': ['sodiq', 'Farhod akaning yuk mashinasi yuzta posilka bilan chiqdi. Zokirning bolalari yo‘lda kutyapti. Uni himoya qil!', 'Грузовик Фархода ака вышел со ста посылками. Ребята Закира ждут по дороге. Прикрой его!', 'Farhod’s lorry has left with a hundred parcels. Zokir’s boys are waiting on the way. Protect it!'],
  'm8.1': ['farhod', 'Uka, yonimda yur. Kim yaqinlashsa, urib yubor!', 'Братишка, держись рядом. Кто подъедет — тарань!', 'Stay close, brother. Ram anybody who comes near!'],
  'm8.2': ['farhod', 'Yetib keldik! Bitta posilka ham tushmadi. Choy mendan!', 'Доехали! Ни одной посылки не потеряли. Чай с меня!', 'We made it! Not one parcel lost. The tea is on me!'],
  // ---- 9: the phone thief ----
  'm9.0': ['bloger', 'Yordam bering! Telefonimni o‘g‘irlab qochdi! Ichida ikki million obunachim bor!', 'Помогите! Украли телефон! А в нём два миллиона подписчиков!', 'Help! Somebody stole my phone! I have two million followers in there!'],
  'm9.1': ['bloger', 'Piyoda qochyapti! Mashinada yaqin bor, keyin tushib ushla!', 'Он убегает пешком! Подъезжай ближе, выходи и лови!', 'He is on foot! Drive up close, get out and grab him!'],
  'm9.2': ['ogri', 'Yana senmi?! Matizdagi men edim. Nega doim menga duch kelasan?', 'Опять ты?! Это я был в «Матизе». Почему всегда ты?', 'You again?! I was the one in the Matiz. Why is it always you?'],
  'm9.3': ['me', 'Toshkent katta, lekin kuryer hamma joyda bor. Telefonni ber!', 'Ташкент большой, но курьеры везде. Давай телефон!', 'Tashkent is big, but couriers are everywhere. Hand over the phone!'],
  'm9.4': ['ogri', 'Ma... Paroli ham yo‘q ekan. Uka, Fargoga ishga olarmikan meni?', 'На... Даже пароля нет. Слушай, а меня в Fargo возьмут?', 'Here... It doesn’t even have a password. Say, would Fargo give me a job?'],
  // ---- 10: the ticking parcel ----
  'm10.0': ['laylo', 'G‘alati posilka keldi: ichida nimadir chiqillayapti! Xatida yozilgan: “Mashina sekinlashsa, portlayman”.', 'Странная посылка: внутри что-то тикает! И записка: «Замедлишься — взорвусь».', 'A strange parcel has come in: it is ticking! And a note: “Slow down and I explode”.'],
  'm10.1': ['laylo', 'Tezlikni tushirma! Botir otaga yetkaz, u biladi!', 'Не сбавляй скорость! Вези к Ботиру ота, он разберётся!', 'Don’t slow down! Get it to Botir ota, he will know what to do!'],
  'm10.2': ['botir', 'Ber-chi... Ha-ha-ha! Bu oddiy budilnik-ku, bolam. Lekin tagida... tank g‘ildiraklari!', 'Дай-ка... Ха-ха-ха! Это же обычный будильник, сынок. А вот под ним... катки от танка!', 'Let me see... Ha-ha-ha! It is only an alarm clock, son. But underneath... tank wheels!'],
  'm10.3': ['me', 'Budilnik?! Men yetti marta vasiyat qildim-ku yo‘lda!', 'Будильник?! Я по дороге семь раз завещание составил!', 'An alarm clock?! I wrote my will seven times on the way!'],
  'm10.4': ['botir', 'Zokir shunday yashirgan ekan. Ikkinchi quti ham bizda. Tank yig‘ilyapti!', 'Так Закир их и прятал. Второй ящик наш. Танк собирается!', 'That is how Zokir was hiding them. The second crate is ours. The tank is coming together!'],
  // ---- 11: lost and found ----
  'm11.0': ['ramil', 'Yangi kuryerimiz uchta posilkani sirk atrofida “qayergadir” qo‘yib ketibdi. Qayerligini eslolmayapti!', 'Наш новенький оставил три посылки «где-то» возле цирка. Где — не помнит!', 'Our new courier left three parcels “somewhere” around the circus. He can’t remember where!'],
  'm11.1': ['ramil', 'Belgilangan joylarni tekshir. Vaqt oz, farrosh kelib qoladi!', 'Проверь отмеченные места. Времени мало, скоро придёт дворник!', 'Check the marked places. Hurry, the street cleaner is coming!'],
  'm11.2': ['ramil', 'Hammasi topildi! Bittasining ichida maymunga banan bor ekan. Sirk rahmat aytyapti.', 'Всё нашлось! В одной были бананы для обезьяны. Цирк благодарит.', 'All found! One had bananas for the monkey. The circus says thank you.'],
  // ---- 12: the bride is late ----
  'm12.0': ['kelin', 'Alo, Fargo? Meni ZAGSga yetkazib berasizmi? Kortej tiqilinchda qoldi, kuyov esa kutyapti!', 'Алло, Fargo? Доставите меня в ЗАГС? Кортеж застрял в пробке, а жених ждёт!', 'Hello, Fargo? Do you deliver brides? My motorcade is stuck in traffic and the groom is waiting!'],
  'm12.1': ['rich', 'Uka, qizim uchun hamma narsaga tayyorman. Mening mashinamni ol. Faqat tirnama!', 'Братишка, для дочки ничего не жалко. Бери мою машину. Только не поцарапай!', 'Brother, anything for my daughter. Take my car. Just don’t scratch it!'],
  'm12.2': ['kelin', 'Gazga bosing! Fatam bilan ham yuz yigirma ketaveradi!', 'Жмите! Фата и сто двадцать выдержит!', 'Step on it! My veil can take a hundred and twenty!'],
  'm12.3': ['kelin', 'Yetib keldik! Kuyovni ko‘ryapsizmi? Yo‘q... u yana boshqa ZAGSga boribdi!', 'Успели! Видите жениха? Нет... он опять уехал не в тот ЗАГС!', 'We made it! Do you see the groom? No... he went to the wrong place again!'],
  'm12.4': ['me', 'Opa, bu kuyovga navigator sovg‘a qiling.', 'Сестра, подарите этому жениху навигатор.', 'Sister, give that groom a sat nav for a present.'],
  // ---- 13: two at once ----
  'm13.0': ['sodiq', 'Zokirning ikki yugurdagi posilkalarni bo‘lishib olib qochyapti. Ikkalasini ham to‘xtat!', 'Двое подручных Закира поделили посылки и удирают. Останови обоих!', 'Two of Zokir’s runners have split our parcels and are getting away. Stop them both!'],
  'm13.1': ['sodiq', 'Birinchisi oldingda. Yo‘lda jahl qilma, bampering bor!', 'Первый впереди. Не нервничай, у тебя есть бампер!', 'The first is right ahead. Don’t get angry, you have a bumper!'],
  'm13.2': ['sodiq', 'Bittasi tayyor! Ikkinchisi kuchliroq mashinada, ko‘zingni och!', 'Один готов! У второго машина помощнее, смотри в оба!', 'One down! The second one has a stronger car, look sharp!'],
  'm13.3': ['ogri', 'Senga aytsam, Zokirda uchinchi qutini katta karvon bilan olib o‘tish rejasi bor. Men aytganim yo‘q!', 'Слушай, Закир повезёт третий ящик большим караваном. Я тебе этого не говорил!', 'Listen, Zokir will move the third crate with a big convoy. You didn’t hear it from me!'],
  // ---- 14: the doctor ----
  'm14.0': ['doktor', 'Operatsiya o‘n daqiqadan keyin, mashinam esa yurmayapti! Tez yordam ham band. Fargo, yordam!', 'Операция через десять минут, а моя машина не заводится! Скорая занята. Fargo, выручай!', 'Surgery in ten minutes and my car won’t start! The ambulances are all out. Fargo, help!'],
  'm14.1': ['doktor', 'Qizil chiroqda ham ketaver, mas’uliyat menda. Qo‘limni silkitma, u oltin qo‘l!', 'Езжай и на красный, под мою ответственность. Только руки мне не тряси, они золотые!', 'Drive through the red ones, I take the blame. But don’t shake my hands, they are golden!'],
  'm14.2': ['doktor', 'Yetdik! Bemor kim, bilasanmi? Qora ko‘zoynakli bola. Ko‘zoynagi qulog‘iga yopishib qolibdi!', 'Успели! Знаешь, кто пациент? Парень в чёрных очках. Очки к ушам приросли!', 'We made it! Know who the patient is? A boy in dark glasses. They have grown onto his ears!'],
  // ---- 15: the convoy ----
  'm15.0': ['sodiq', 'Bu safar o‘zimizning karvon: Farhod aka uchinchi qutini olib kelyapti. Zokir hamma bolasini yuborgan. Tayyormisan?', 'Теперь наш караван: Фарход ака везёт третий ящик. Закир выслал всех своих. Готов?', 'This time the convoy is ours: Farhod has the third crate. Zokir has sent all his boys. Ready?'],
  'm15.1': ['farhod', 'Orqada chang ko‘ryapman... Uka, bular ko‘p-ku!', 'Вижу пыль сзади... Братишка, их много!', 'I see dust behind us... Brother, there are a lot of them!'],
  'm15.2': ['farhod', 'Yana kelyapti! Fargo sharafi uchun, ur!', 'Ещё едут! За честь Fargo, тарань!', 'More are coming! For the honour of Fargo, ram them!'],
  'm15.3': ['botir', 'Ofarin! Uchinchi qutida dvigatelning yarmi. Qolgan yarmini ham topamiz.', 'Браво! В третьем ящике половина двигателя. Найдём и вторую.', 'Bravo! Half an engine in the third crate. We will find the other half too.'],
  'm15.4': ['farhod', 'Botir aka, tank uchun texosmotr kerakmi?', 'Ботир ака, а на танк нужен техосмотр?', 'Botir, does a tank need an MOT?'],
  // ---- 16: the false courier ----
  'm16.0': ['ramil', 'Shaharda soxta kuryer paydo bo‘ldi: Fargo jiletida pul yig‘ib, posilka bermayapti. Uni ushla!', 'В городе объявился фальшивый курьер: в жилете Fargo собирает деньги и не отдаёт посылки. Поймай его!', 'There is a false courier in town: he wears a Fargo vest, takes the money and gives nobody a parcel. Catch him!'],
  'm16.1': ['ramil', 'Ana u! Piyoda. Qochib ketmasin!', 'Вон он! Пешком. Не упусти!', 'There he is! On foot. Don’t let him get away!'],
  'm16.2': ['jasur', 'Bo‘ldi, bo‘ldi! Menman, Jasur... Jiletni kirda adashtiribman.', 'Всё, всё! Это я, Жасур... Перепутал жилет в стирке.', 'All right! It’s me, Jasur... The vests got mixed up in the laundry.'],
  'm16.3': ['me', 'Jasur?! Nima qilyapsan o‘zi?', 'Жасур?! Ты что творишь?', 'Jasur?! What are you doing?'],
  'm16.4': ['jasur', 'Nosirdan qarzim bor. Zokir “ishlab ber” dedi. Keyin hammasini aytaman, va’da!', 'Я должен Носиру. Закир сказал: «Отработаешь». Потом всё расскажу, обещаю!', 'I owe Nosir money. Zokir said I could work it off. I will tell you everything later, I promise!'],
  // ---- 17: the captain asks ----
  'm17.0': ['kapitan', 'Kuryer, bu kapitan. Uyalaman, lekin patrul mashinam ishdan chiqdi. Qochoqni sen ushlab bersang-chi?', 'Курьер, это капитан. Стыдно, но патрульная сломалась. Может, догонишь беглеца ты?', 'Courier, this is the captain. It’s embarrassing, but my patrol car broke down. Could you catch a runaway for me?'],
  'm17.1': ['kapitan', 'Bugun senga hamma narsa mumkin. Lekin faqat bugun!', 'Сегодня тебе можно всё. Но только сегодня!', 'Today you may do anything. But only today!'],
  'm17.2': ['kapitan', 'Rahmat, uka! Endi seni to‘xtatganda birinchi bo‘lib salom beraman.', 'Спасибо, братишка! Теперь, когда остановлю, поздороваюсь первым.', 'Thank you! From now on, when I stop you, I will say hello first.'],
  'm17.3': ['me', 'Balki, umuman to‘xtatmassiz, kapitan?', 'Может, вообще не останавливать, капитан?', 'Maybe don’t stop me at all, captain?'],
  // ---- 18: hot plov ----
  'm18.0': ['oshpaz', 'Uka, osh damlandi! Uchta xonadon kutyapti. Sovib qolsa, meni qozonga solishadi!', 'Братишка, плов готов! Ждут три дома. Остынет — меня самого в казан посадят!', 'Brother, the plov is ready! Three homes are waiting. If it gets cold they will put me in the kazan!'],
  'm18.1': ['oshpaz', 'Uchta manzil, bitta qozon. Ketdik!', 'Три адреса, один казан. Поехали!', 'Three addresses, one kazan. Go!'],
  'm18.2': ['xola', 'Issiqqina! Guruchi donador! Rahmat, bolam!', 'Горячий! Рис рассыпчатый! Спасибо, сынок!', 'Piping hot! Every grain on its own! Thank you, dear!'],
  'm18.3': ['ota', 'Osh keldi — bayram keldi. O‘tir, uka!', 'Плов пришёл — праздник пришёл. Садись, братишка!', 'Where there is plov there is a feast. Sit down, brother!'],
  'm18.4': ['oshpaz', 'Uchalasi ham issiq yetibdi! Bugundan sen mening o‘ng qo‘limsan.', 'Все три доехали горячими! Отныне ты моя правая рука.', 'All three arrived hot! From today you are my right hand.'],
  // ---- 19: who is it ----
  'm19.0': ['laylo', 'Kimdir Zokirga bizning yo‘llarimizni aytib turibdi. Oq Nexia hozir chiqdi. Ergash, lekin sezdirma.', 'Кто-то сливает Закиру наши маршруты. Белая «Нексия» только что выехала. Следи, но незаметно.', 'Somebody is telling Zokir our routes. A white Nexia has just left. Follow it, but don’t be seen.'],
  'm19.1': ['me', 'Laylo... Bu Jasur Turbo ekan.', 'Лайло... Это Жасур Турбо.', 'Laylo... It is Jasur Turbo.'],
  'm19.2': ['jasur', 'Bilaman, xiyonat qildim. Qarzim ellik million, uxlolmayman. Meni kechira olasanmi?', 'Знаю, я предал вас. Долг пятьдесят миллионов, спать не могу. Простишь?', 'I know, I betrayed you. I owe fifty million, I can’t sleep. Can you forgive me?'],
  'm19.a1': ['me', 'Kechirdim. Lekin endi biz tomondasan.', 'Прощаю. Но теперь ты на нашей стороне.', 'I forgive you. But from now on you are on our side.'],
  'm19.a2': ['jasur', 'Rahmat, okam! To‘rtinchi quti qayerda, bilaman. Ertaga olib chiqamiz!', 'Спасибо, братан! Я знаю, где четвёртый ящик. Завтра вытащим!', 'Thank you, bro! I know where the fourth crate is. We will get it tomorrow!'],
  'm19.b1': ['me', 'Avval ishing bilan isbotla.', 'Сначала докажи делом.', 'Prove it first.'],
  'm19.b2': ['jasur', 'To‘g‘ri aytasan. To‘rtinchi quti qayerda, ko‘rsataman. Isbotim shu.', 'Справедливо. Покажу, где четвёртый ящик. Вот и доказательство.', 'Fair enough. I will show you where the fourth crate is. That is my proof.'],
  // ---- 20: the barrel ----
  'm20.0': ['jasur', 'Quti Zokirning yangi omborida. Lekin uzun narsa, mashinadan chiqib turadi. Uchta qorovul bor. Boramizmi?', 'Ящик на новом складе Закира. Но штука длинная, торчит из машины. Три охранника. Едем?', 'The crate is in Zokir’s new warehouse. It is a long thing, it will stick out of the car. Three guards. Shall we?'],
  'm20.1': ['me', 'Bu nima, suv quvurimi?', 'Это что, водопроводная труба?', 'What is this, a water pipe?'],
  'm20.2': ['jasur', 'Suv quvuri emas... to‘p! Qoch, kelishyapti!', 'Какая труба... это пушка! Беги, едут!', 'That is no pipe... it is a gun barrel! Run, they are coming!'],
  'm20.3': ['zokir', 'Naysamni qaytar! U bilan choy damlamoqchi edim!', 'Верни мою трубочку! Я хотел через неё чай пить!', 'Give me back my little pipe! I was going to make tea with it!'],
  'm20.4': ['botir', 'To‘p! Vaqtida men bu bilan yong‘oq chaqardim. Bitta quti qoldi, bolam.', 'Пушка! Я в своё время ею орехи колол. Остался один ящик, сынок.', 'The gun! In my day I cracked nuts with it. One more crate, son.'],
  // ---- 21: the cat ----
  'm21.0': ['zulfiya', 'Bolam, mushugim yo‘qoldi! Doridan keyin juda tezlashib ketgan edi. Topib ber, jonim!', 'Сынок, кошка пропала! После лекарства такая быстрая стала. Найди, родной!', 'My cat is gone, dear! She has been so fast since the medicine. Please find her!'],
  'm21.1': ['zulfiya', 'Ismi Do‘mboq. Kolbasa desang, keladi.', 'Зовут Думбок. Скажешь «колбаса» — придёт.', 'Her name is Dumpling. Say “sausage” and she will come.'],
  'm21.2': ['zulfiya', 'Do‘mbog‘im! Voy, bo‘ynida qora ko‘zoynak-ku! Kim taqdi buni?', 'Думбок моя! Ой, а на шее чёрные очки! Кто это надел?', 'My Dumpling! Oh, she has dark glasses round her neck! Who did that?'],
  'm21.3': ['me', 'Xola, mushugingiz bandaga ishga kirgan ekan.', 'Хола, ваша кошка устроилась в банду.', 'Auntie, your cat has joined a gang.'],
  // ---- 22: the great race ----
  'm22.0': ['zokir', 'Fargo! Sen bilan poyga. Yutsang, bitta sirni aytaman. Yutqazsang, qutilarimni qaytarasan!', 'Fargo! Гонка со мной. Выиграешь — открою тайну. Проиграешь — вернёшь ящики!', 'Fargo! Race me. If you win, I tell you a secret. If you lose, you give back my crates!'],
  'm22.1': ['rich', 'Uka, to‘yda qizimni yetkazgansan. Mening emkamni ol va o‘shani yengib kel!', 'Братишка, ты дочку на свадьбу довёз. Бери мою «эмку» и обойди его!', 'You got my daughter to her wedding, brother. Take my M5 and beat him!'],
  'm22.2': ['zokir', 'Ko‘zoynagim terlab, yo‘lni ko‘rmay qoldim! Mayli: beshinchi quti temiryo‘l bilan emas, yuk mashinasida keladi.', 'Очки запотели, дороги не видел! Ладно: пятый ящик приедет не поездом, а грузовиком.', 'My glasses fogged up and I couldn’t see! All right: the fifth crate comes by lorry, not by train.'],
  // ---- 23: mother ----
  'm23.0': ['onasi', 'O‘g‘lim, sen tortni olib kelgan bola-ku? Zokirim o‘g‘rilik qilyapti deyishdi. Meni uning oldiga olib bor!', 'Сынок, это ты торт привозил? Говорят, мой Закир ворует. Вези меня к нему!', 'Son, you brought the cake, didn’t you? They say my Zokir is stealing. Take me to him!'],
  'm23.1': ['onasi', 'Tez hayda. Shippagim issiqligida yetib borishim kerak!', 'Быстрее. Надо успеть, пока тапок горячий!', 'Faster. I must get there while my slipper is still hot!'],
  'm23.2': ['onasi', 'Zokir! Ko‘zoynagingni yech! Odamlarning posilkasida nima ishing bor?!', 'Закир! Сними очки! Что ты забыл в чужих посылках?!', 'Zokir! Take off those glasses! What do you want with other people’s parcels?!'],
  'm23.3': ['zokir', 'Oyi... odamlar oldida uyaltirmang... Bo‘pti, ertadan boshlab o‘g‘irlamayman. Indindan!', 'Мам... не при людях... Ладно, с завтрашнего дня не ворую. С послезавтрашнего!', 'Mum... not in front of people... All right, no more stealing from tomorrow. From the day after!'],
  'm23.4': ['onasi', 'Rahmat, bolam. Shippak ham posilka: egasiga yetib bordi.', 'Спасибо, сынок. Тапок — тоже посылка: дошёл до адресата.', 'Thank you, dear. A slipper is a parcel too: it reached the addressee.'],
  // ---- 24: Sodiq is gone ----
  'm24.0': ['laylo', 'Yomon xabar: Sodiq akani Zokirning bolalari olib ketdi! Mashinasini ko‘ryapman, ergash!', 'Плохие новости: ребята Закира увезли Содика ака! Вижу их машину, езжай следом!', 'Bad news: Zokir’s boys have taken Sodiq! I can see their car, follow it!'],
  'm24.1': ['sodiq', 'Nihoyat! Uch soatdan beri menga faqat choy berishdi. Shakarsiz!', 'Наконец-то! Три часа поят одним чаем. Без сахара!', 'At last! For three hours they gave me nothing but tea. Without sugar!'],
  'm24.2': ['sodiq', 'Bizni ko‘rishdi! Hayda, uka, hayda! Kelasi oy premiya beraman!', 'Нас увидели! Гони, братишка, гони! В следующем месяце премию дам!', 'They have seen us! Drive, brother, drive! I will give you a bonus next month!'],
  'm24.3': ['sodiq', 'Qutuldik! Men doim aytardim: eng yaxshi kuryerim sen.', 'Ушли! Я всегда говорил: ты мой лучший курьер.', 'We got away! I always said you were my best courier.'],
  'm24.4': ['me', 'Kecha “eng sekini” degandingiz, Sodiq aka.', 'Вчера вы говорили «самый медленный», Содик ака.', 'Yesterday you said “the slowest”, Sodiq.'],
  // ---- 25: the engine ----
  'm25.0': ['farhod', 'Beshinchi qutini oldim! Ichi to‘la dvigatel. Endi butun shahar orqamdan tushdi. Yonimda bo‘l!', 'Пятый ящик у меня! Полный двигатель. Теперь за мной гонится весь город. Будь рядом!', 'I have the fifth crate! A whole engine in it. Now the entire town is after me. Stay with me!'],
  'm25.1': ['farhod', 'Chapda ikkita, o‘ngda bitta! Yoki teskarisi, men qo‘rqib ketdim!', 'Слева двое, справа один! Или наоборот, я запутался от страха!', 'Two on the left, one on the right! Or the other way round, I am too scared to tell!'],
  'm25.2': ['botir', 'Hammasi joyida! Bir kechada yig‘aman. Ertaga ertalab kel, bolam. Quloqchin olib kel!', 'Всё на месте! За ночь соберу. Приходи завтра утром, сынок. Возьми беруши!', 'It is all here! I will put it together tonight. Come in the morning, son. Bring ear plugs!'],
  // ---- 26: Botir's secret ----
  'm26.0': ['botir', 'Bolam, tank yurishdan oldin bir joyga borishim kerak. Kechasi. Hech kimga aytma.', 'Сынок, прежде чем танк поедет, мне надо в одно место. Ночью. Никому не говори.', 'Son, before the tank rolls I have to go somewhere. At night. Tell nobody.'],
  'm26.1': ['botir', 'Qirq yil oldin shu maydonda paradda tank haydaganman. Tribunada bir qiz gul otgan edi.', 'Сорок лет назад я вёл танк на параде по этой площади. С трибуны девушка бросила мне цветок.', 'Forty years ago I drove a tank on parade across this square. A girl threw me a flower.'],
  'm26.2': ['me', 'Keyin nima bo‘ldi, ota?', 'И что потом, ота?', 'And then, ota?'],
  'm26.3': ['botir', 'Gulga qarab, tribunani urib yubordim. Meni haydashdi. Qizga esa uylandim!', 'Засмотрелся на цветок и врезался в трибуну. Меня выгнали. А на девушке я женился!', 'I looked at the flower and hit the grandstand. They threw me out. But I married the girl!'],
  'm26.4': ['botir', 'Tankning kaliti butun umr cho‘ntagimda turgan. Ma, endi seniki.', 'Ключ от танка всю жизнь лежал у меня в кармане. Держи, теперь он твой.', 'I have carried the key of that tank all my life. Here, it is yours now.'],
  // ---- 27: the first ride ----
  'm27.0': ['botir', 'Tayyor! Qizil, chiroyli, o‘n olti tonna. O‘tir, sinab ko‘ramiz. Mashinalardan qo‘rqma, ular sendan qo‘rqsin!', 'Готов! Красный, красивый, шестнадцать тонн. Садись, испытаем. Не бойся машин — пусть они боятся!', 'It is ready! Red, beautiful, sixteen tons. Get in, let’s try it. Don’t fear the cars, let them fear you!'],
  'm27.1': ['botir', 'Zokirning eski mashinalarini ko‘chaga qo‘yibmiz. Ustidan yur! To‘p tugmasi ham bor.', 'Мы расставили по улицам старые машины. Дави! И кнопка пушки есть.', 'We have old wrecks standing in the streets. Drive over them! There is a button for the gun too.'],
  'm27.2': ['botir', 'Ha-ha! Qirq yilga yosharib ketdim! Lekin bu hali mashq edi, xolos.', 'Ха-ха! На сорок лет помолодел! Но это была только разминка.', 'Ha-ha! I feel forty years younger! But that was only practice.'],
  // ---- 28: road blocks ----
  'm28.0': ['laylo', 'Zokir shaharning uchta yo‘lini to‘sib qo‘ydi! Birorta posilka o‘tolmayapti. Tank bilan ochib ber!', 'Закир перекрыл три дороги! Ни одна посылка не проходит. Расчисти на танке!', 'Zokir has blocked three roads! Not one parcel gets through. Clear them with the tank!'],
  'm28.1': ['laylo', 'Birinchi to‘siq ochildi! Kuryerlar chapak chalyapti!', 'Первый затор снят! Курьеры аплодируют!', 'The first block is gone! The couriers are cheering!'],
  'm28.2': ['laylo', 'Ikkinchisi ham! Yana bitta qoldi!', 'И второй! Остался один!', 'The second too! One more to go!'],
  'm28.3': ['laylo', 'Shahar ochiq! Uch ming posilka yo‘lga chiqdi. Sen afsonasan!', 'Город открыт! Три тысячи посылок в пути. Ты легенда!', 'The city is open! Three thousand parcels are on their way. You are a legend!'],
  // ---- 29: the false fleet ----
  'm29.0': ['jasur', 'Zokir o‘nta mashinani Fargo rangiga bo‘yab, posilkalarni aldab olyapti. Tank bilan to‘xtat, okam!', 'Закир перекрасил машины под Fargo и выманивает посылки. Останови на танке, братан!', 'Zokir has painted cars in Fargo colours and tricks people out of their parcels. Stop them with the tank, bro!'],
  'm29.1': ['jasur', 'Qochyapti! To‘pdan foydalan!', 'Удирают! Используй пушку!', 'They are getting away! Use the gun!'],
  'm29.2': ['jasur', 'Hammasi tamom! Endi faqat bitta joy qoldi: saralash markazi. Zokir o‘sha yerda.', 'Готово! Осталось одно место: сортировочный центр. Закир там.', 'All done! Only one place is left: the sorting centre. Zokir is there.'],
  // ---- 30: freedom ----
  'm30.0': ['azamat', 'Uka, bu Azamat aka. Zokir saralash markazimizni egallab oldi. Butun Fargo senga qarab turibdi. Tankni ol!', 'Братишка, это Азамат ака. Закир захватил наш сортировочный центр. Весь Fargo смотрит на тебя. Бери танк!', 'Brother, this is Azamat. Zokir has taken our sorting centre. All of Fargo is looking to you. Take the tank!'],
  'm30.1': ['zokir', 'Kelding-a, Fargo! Bolalar, tanki bor ekan... Bolalar? Qayoqqa ketyapsizlar?!', 'Явился, Fargo! Ребята, у него танк... Ребята? Вы куда?!', 'So you came, Fargo! Boys, he has a tank... Boys? Where are you going?!'],
  'm30.2': ['azamat', 'Birinchi to‘lqin yengildi! Yana kelyapti, bo‘shashma!', 'Первая волна отбита! Идут ещё, держись!', 'The first wave is beaten! More are coming, hold on!'],
  'm30.3': ['zokir', 'Mening zirhli Gelendvagenim bor! Qani, ot-chi!', 'А у меня бронированный «Гелендваген»! Ну, стреляй!', 'I have an armoured G-Wagen! Go on, shoot!'],
  'm30.4': ['zokir', 'Bo‘ldi! Taslimman! Ko‘zoynagim ham sindi. Oyimga aytmanglar!', 'Всё! Сдаюсь! Даже очки разбились. Маме не говорите!', 'Enough! I give up! Even my glasses are broken. Don’t tell my mother!'],
  'm30.5': ['azamat', 'Fargo ozod! Zokirni ham ishga oldik: endi posilkani o‘g‘irlamaydi, yetkazadi.', 'Fargo свободен! Закира взяли на работу: теперь он посылки не ворует, а развозит.', 'Fargo is free! We gave Zokir a job: he no longer steals parcels, he delivers them.'],
  'm30.6': ['zokir', 'Birinchi kunim. Baho qo‘yib keting, iltimos. Beshta yulduz...', 'Мой первый день. Оставьте оценку, пожалуйста. Пять звёзд...', 'It is my first day. Please leave a rating. Five stars...'],
  'm30.7': ['botir', 'Tank endi seniki, bolam. Tirbandlikda juda qulay!', 'Танк теперь твой, сынок. В пробках очень удобно!', 'The tank is yours now, son. Very handy in traffic!'],
  // ---- contracts that keep coming ----
  'mx.ram': ['ogri', 'Okam, endi men Fargo uchun ishlayman! Bir mashina posilka bilan qochyapti, ushla!', 'Братан, я теперь работаю на Fargo! Машина удирает с посылками, лови!', 'Bro, I work for Fargo now! A car is getting away with parcels, catch it!'],
  'mx.go': ['laylo', 'Shoshilinch posilka! Vaqt juda oz, faqat sen ulgurasan.', 'Срочная посылка! Времени в обрез, успеешь только ты.', 'An urgent parcel! Hardly any time, only you can make it.'],
  'mx.gentle': ['ramil', 'Yana mo‘rt narsa: chinni choynak, ming yillik. Ehtiyot bo‘l!', 'Опять хрупкое: фарфоровый чайник, тысяча лет. Осторожно!', 'Something fragile again: a china teapot, a thousand years old. Careful!'],
  'mx.haul': ['farhod', 'Uka, yana yo‘lga chiqdim. Yonimda bo‘lsang, qo‘rqmayman.', 'Братишка, я снова в рейсе. Рядом с тобой не страшно.', 'Brother, I am on the road again. With you beside me I am not afraid.'],
  'mx.race': ['jasur', 'Yangi turbo qo‘ydim! Bu safar yutaman. Poyga!', 'Поставил новую турбину! Теперь точно выиграю. Гонка!', 'I have a new turbo! This time I will win. Race!'],
  'mx.lose': ['zokir', 'Yangi to‘da paydo bo‘ldi, mening usullarimni o‘g‘irlashibdi! Yukni ulardan olib qoch!', 'Появилась новая банда, украли мои методы! Увези от них груз!', 'There is a new gang, they stole my methods! Get the cargo away from them!'],
  'mx.catch': ['kapitan', 'Kuryer, yana sen kerak. Cho‘ntakkesar piyoda qochyapti!', 'Курьер, опять нужен ты. Карманник убегает пешком!', 'Courier, I need you again. A pickpocket is running away on foot!'],
  'mx.tank': ['botir', 'Bolam, ko‘chada tashlab ketilgan mashinalar ko‘payibdi. Tankni aylantirib kel!', 'Сынок, на улицах полно брошенных машин. Прокати танк!', 'Son, there are abandoned cars all over the place. Take the tank for a ride!'],
  'mx.ok': ['sodiq', 'Yana uddalading! Keyingisi qiyinroq bo‘ladi.', 'Снова справился! Следующее будет сложнее.', 'You did it again! The next one will be harder.'],
  // ---- the man who lends cars ----
  'ns.1': ['nosir', 'Assalomu alaykum, aziz mijozim! Bugun to‘lov kuni edi. Hamyon bo‘sh ekan. Bir marta kechiraman, foizsiz!', 'Ассаляму алейкум, дорогой клиент! Сегодня день платежа. А кошелёк пуст. Один раз прощаю, без процентов!', 'Hello, my dear customer! Today was the day to pay. Your purse is empty. I forgive you once, no interest!'],
  'ns.2': ['nosir', 'Aziz mijozim, yana to‘lamadingiz. Yigitlarimni yubordim. Ular juda muloyim. Biri.', 'Дорогой клиент, вы снова не заплатили. Высылаю ребят. Они очень вежливые. Один из них.', 'My dear customer, you did not pay again. I have sent my boys. They are very polite. One of them is.'],
  'ns.3': ['prof', 'Hurmatli haydovchi! Navoiy aytganidek: qarz olgan, qaytarishni ham bilsin!', 'Уважаемый водитель! Как сказал бы поэт: взял в долг — умей вернуть!', 'Dear driver! As the poet would say: who borrows must learn to give back!'],
  'ns.4': ['paxta', 'Kalitni ber.', 'Ключ давай.', 'Key. Now.'],
  'ns.5': ['nosir', 'Mashinangiz menda dam oladi. Qaytarib olmoqchi bo‘lsangiz, bitta topshirig‘im bor...', 'Ваша машина отдохнёт у меня. Хотите вернуть — есть одно поручение...', 'Your car will have a rest at my place. If you want it back, there is one little errand...'],
  'ns.6': ['nosir', 'Aziz mijozim! Mashinangizni qaytarish oson: mendan qochgan qarzdorni ushlab bering.', 'Дорогой клиент! Вернуть машину просто: догоните должника, который от меня сбежал.', 'My dear customer! Getting your car back is easy: catch a debtor who ran away from me.'],
  'ns.7': ['nosir', 'Barakalla! Mashina sizniki, qarzning yarmi ham kechildi. Menda yurak ham bor, buxgalteriyada.', 'Молодец! Машина ваша, и половина долга прощена. Сердце у меня есть, лежит в бухгалтерии.', 'Well done! The car is yours and half the debt is forgiven. I do have a heart, it is kept in accounting.'],
};
