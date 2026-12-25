// Words of what the player can do at any time: the horn, the blinkers, the map, the moves, and the keys for all of it.
import { addTable } from '../shared/i18n';

addTable({
  'c.horn': ['Signal', 'Сигнал', 'Horn'],
  'c.hazard': ['Avariya chiroqlari', 'Аварийка', 'Hazard lights'],
  'c.horn.sorry': ['Kechirasiz, o‘tavering!', 'Простите, проходите!', 'Sorry, go ahead!'],
  'c.horn.kind': ['Xushmuomala haydovchi! Reyting oshdi', 'Вежливый водитель! Рейтинг вырос', 'A polite driver! Your rating went up'],

  'c.k.drive': ['Haydash, yurish', 'Езда, ходьба', 'Drive, walk'],
  'c.k.hand': ['Qo‘l tormozi, sakrash', 'Ручник, прыжок', 'Handbrake, jump'],
  'c.k.act': ['Asosiy tugma', 'Главная кнопка', 'The main button'],
  'c.k.horn': ['Signal', 'Сигнал', 'Horn'],
  'c.k.haz': ['Avariya chiroqlari', 'Аварийка', 'Hazard lights'],
  'c.k.ind': ['Burilish chiroqlari', 'Поворотники', 'Indicators'],
  'c.k.map': ['Katta xarita', 'Большая карта', 'The big map'],
  'c.k.phone': ['Telefon', 'Телефон', 'Phone'],
  'c.k.view': ['Kamera', 'Камера', 'Camera'],
  'c.k.emote': ['Raqs va harakatlar', 'Танцы и жесты', 'Dances and moves'],
  'c.k.shout': ['Gap otish', 'Высказаться', 'Speak his mind'],
  'c.k.hit': ['Musht', 'Удар', 'Punch'],
  'c.k.grab': ['Olish, otish', 'Взять, бросить', 'Pick up, throw'],
  'c.k.run': ['Yugurish', 'Бег', 'Run'],
});

/** For whoever has a keyboard: the key, and the text of what it does. */
export const KEYS: readonly (readonly [string, string])[] = [
  ['W A S D', 'c.k.drive'], ['Space', 'c.k.hand'], ['E', 'c.k.act'], ['Shift', 'c.k.run'], ['H', 'c.k.horn'], ['J', 'c.k.haz'], ['Z X', 'c.k.ind'], ['M', 'c.k.map'], ['P', 'c.k.phone'],
  ['B', 'c.k.emote'], ['C', 'c.k.view'], ['Q', 'c.k.shout'], ['F', 'c.k.hit'], ['G', 'c.k.grab'],
];
