// Voice messages from the woman who runs his Depo+ point (courier/biz.ts). The same form as in lines.ts.
import type { Line } from './lines';

export const BIZ_LINES: Record<string, Line> = {
  'bz.hi': ['bm', 'Assalomu alaykum, boshliq! Punkt ochildi, birinchi mijoz eshikda!', 'Ассалому алейкум, начальник! Пункт открыт, первый клиент у двери!', 'Assalomu alaykum, boss! The point is open and the first customer is at the door!'],
  'bz.queue': ['bm', 'Boshliq, navbat ko‘chagacha chiqdi! Yana bitta odam bering!', 'Начальник, очередь уже на улице! Дайте ещё человека!', 'Boss, the queue goes out into the street! Give me one more person!'],
  'bz.full': ['bm', 'Yacheykalar to‘lib ketdi, boshliq! Posilkalarni yerga qo‘yyapmiz.', 'Ячейки забиты, начальник! Ставим посылки на пол.', 'The cells are full, boss! We’re putting parcels on the floor.'],
  'bz.good': ['bm', 'Boshliq, bugun rekord! Hammasi joyida.', 'Начальник, сегодня рекорд! Всё отлично.', 'Boss, a record today! Everything is fine.'],
  'bz.broke': ['bm', 'Printer yana buzildi, boshliq. Usta chaqiraylikmi?', 'Принтер опять сломался, начальник. Вызвать мастера?', 'The printer is broken again, boss. Shall we call somebody?'],
};
