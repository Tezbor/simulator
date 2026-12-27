// The games of the field: car battle, car football, police against thieves, last car standing, paintball.
import { addTable } from '../shared/i18n';

addTable({
  'cb.k.war': ['Mashina jangi', 'Битва машин', 'Car battle'], 'cb.k.ball': ['Mashina futboli', 'Автофутбол', 'Car football'], 'cb.k.cops': ['Militsiya va o‘g‘ri', 'Казаки-разбойники', 'Cops and robbers'], 'cb.k.sumo': ['Oxirgi mashina', 'Последняя машина', 'Last car standing'], 'cb.k.paint': ['Peyntbol', 'Пейнтбол', 'Paintball'],
  'fd.war.how': ['Pomidor oting! Qutilardan raketa, qovun-mina va qalqon oling', 'Стреляйте помидорами! В ящиках ракеты, дыни-мины и щиты', 'Fire tomatoes! The boxes hold rockets, melon mines and shields'],
  'fd.ball.how': ['To‘pni {0} darvozaga uring!', 'Забейте мяч в {0} ворота!', 'Knock the ball into the {0} goal!'],
  'fd.cop.how': ['Siz militsiyasiz! O‘g‘rilarga yetib, urib tuting', 'Вы милиция! Догоните воров и коснитесь их машиной', 'You are the police! Catch the thieves by touching their cars'],
  'fd.thief.how': ['Siz o‘g‘risiz! Qoching, tutilsangiz militsiya bo‘lasiz', 'Вы вор! Убегайте: пойманный сам становится милицией', 'You are a thief! Run: whoever is caught joins the police'],
  'fd.sumo.how': ['Raqiblarni hovuzga itaring! Maydon torayib boradi', 'Столкните соперников в бассейн! Площадка сужается', 'Push the others into the pool! The platform shrinks'],
  'fd.paint.how': ['{0} jamoaga bo‘yoq oting! 3 ta zarba bitta ochko', 'Стреляйте краской по {0} команде! Три попадания: очко', 'Paint the {0} team! Three hits make a point'],
  'fd.red': ['qizil', 'красные', 'red'], 'fd.blue': ['ko‘k', 'синие', 'blue'], 'fd.redA': ['qizil', 'красной', 'red'], 'fd.blueA': ['ko‘k', 'синей', 'blue'],
  'fd.fire': ['Otish', 'Огонь', 'Fire'], 'fd.goal': ['GO‘O‘OL!', 'ГО-О-ОЛ!', 'GOOOAL!'], 'fd.own': ['Bizga gol…', 'Нам забили…', 'They scored…'],
  'fd.got.1': ['+3 raketa!', '+3 ракеты!', '+3 rockets!'], 'fd.got.2': ['+3 qovun-mina!', '+3 дыни-мины!', '+3 melon mines!'], 'fd.got.3': ['Qalqon oldingiz!', 'Щит ваш!', 'You have a shield!'], 'fd.got.4': ['Mashina tuzaldi!', 'Машина починена!', 'Your car is mended!'],
  'fd.kill': ['{0} portladi! +5', '{0} взорван! +5', '{0} blown up! +5'], 'fd.dead': ['Portladingiz! Hozir yangi mashina…', 'Вас взорвали! Сейчас будет новая машина…', 'Blown up! A new car is coming…'], 'fd.wet': ['Bo‘yaldingiz! Bir oz kuting…', 'Вас закрасили! Подождите немного…', 'You are painted all over! Wait a moment…'], 'fd.paint.kill': ['{0} bo‘yaldi! +1', '{0} закрашен! +1', '{0} is painted! +1'],
  'fd.caught': ['Tutdingiz: {0}! +15', 'Пойман: {0}! +15', 'Caught: {0}! +15'], 'fd.me': ['Sizni tutishdi! Endi siz militsiyasiz', 'Вас поймали! Теперь вы милиция', 'You are caught! Now you are the police'], 'fd.other': ['{0} tutildi', 'Поймали: {0}', '{0} is caught'], 'fd.thieves': ['O‘g‘rilar: {0}', 'Воров: {0}', 'Thieves: {0}'],
  'fd.hide': ['Qoching! Militsiya {0} soniyada chiqadi', 'Прячьтесь! Милиция выедет через {0} с', 'Hide! The police start in {0} s'], 'fd.go': ['Militsiya yo‘lga chiqdi!', 'Милиция выехала!', 'The police are coming!'],
  'fd.splash': ['{0} hovuzga tushdi!', '{0} в бассейне!', '{0} is in the pool!'], 'fd.mewet': ['Shalop! Endi tomosha qiling', 'Бултых! Теперь смотрите', 'Splash! Now watch the others'], 'fd.left': ['Qoldi: {0}', 'Осталось: {0}', 'Left: {0}'],
  'fd.won': ['Siz yutdingiz!', 'Вы победили!', 'You have won!'], 'fd.team': ['Jamoangiz yutdi!', 'Ваша команда победила!', 'Your team has won!'], 'fd.lost': ['Bu safar raqiblar yutdi', 'В этот раз победили соперники', 'The others have won this time'], 'fd.draw': ['Durang!', 'Ничья!', 'A draw!'],
  'fd.over': ['O‘yin tugadi', 'Игра окончена', 'The game is over'], 'fd.again': ['Yana o‘ynash', 'Ещё раз', 'Play again'],
  'fd.ask': ['{0}?', '{0}?', '{0}?'], 'fd.note': ['{0}: kamida bir kishi qo‘shilsa, boshlaymiz.', '{0}: начнём, как только кто-нибудь присоединится.', '{0}: we start as soon as somebody joins.'], 'fd.call': ['{1}: {0} chaqiryapti! Qo‘shilasizmi?', '{1}: зовёт {0}! Участвуете?', '{1}: {0} is calling! Are you in?'],
  'fd.mine': ['Hammani chaqirdik! Kamida bir kishi qo‘shilsa, boshlaymiz.', 'Всех позвали! Начнём, как только кто-нибудь присоединится.', 'Everybody has been called! We start as soon as somebody joins.'], 'fd.off': ['Hech kim qo‘shilmadi. Botlar bilan o‘ynab ko‘ring!', 'Никто не пришёл. Попробуйте с ботами!', 'Nobody joined. Try it with the bots!'],
  'fd.join': ['qo‘shilish', 'участвовать', 'join in'],
  'fd.title': ['O‘yinlar', 'Игры', 'Games'], 'fd.about': ['Shahardagilar bilan yoki botlar bilan', 'С игроками города или с ботами', 'With the players of the city, or with bots'], 'fd.bots': ['Botlar bilan', 'С ботами', 'With bots'], 'fd.all': ['Hammani chaqirish', 'Позвать всех', 'Call everyone'], 'fd.play': ['O‘yinlar', 'Игры', 'Games'],
});
