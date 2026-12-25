// Words of what the player can do at any time: the horn, the blinkers, the map, the moves, and the keys for all of it.
import { addTable } from '../shared/i18n';

addTable({
  'c.horn': ['Signal', 'Сигнал', 'Horn'],
  'c.hazard': ['Avariya chiroqlari', 'Аварийка', 'Hazard lights'],
  'c.horn.sorry': ['Kechirasiz, o‘tavering!', 'Простите, проходите!', 'Sorry, go ahead!'],
  'c.horn.kind': ['Xushmuomala haydovchi! Reyting oshdi', 'Вежливый водитель! Рейтинг вырос', 'A polite driver! Your rating went up'],

  'c.map.title': ['Xarita', 'Карта', 'Map'],
  'c.map.open': ['Katta xaritani ochish', 'Открыть большую карту', 'Open the big map'],
  'c.map.hint': ['Xaritani suring va kattalashtiring. Istalgan joyni bosing: yo‘l ko‘rsatamiz.', 'Двигайте и увеличивайте карту. Нажмите на любое место: мы проложим маршрут.', 'Drag and zoom the map. Tap any place and we will show the way.'],
  'c.map.go': ['Yo‘l ko‘rsat', 'Проложить путь', 'Show the way'],
  'c.map.stop': ['Belgini olib tashlash', 'Убрать метку', 'Remove the pin'],
  'c.map.leading': ['Yo‘l ko‘rsatilyapti', 'Ведём туда', 'On the way'],
  'c.map.job': ['Buyurtma manzili', 'Адрес заказа', 'Where the job is'],
  'c.map.pin': ['Tanlangan joy', 'Выбранная точка', 'Your pin'],
  'c.map.there': ['Yetib keldingiz: {0}', 'Вы на месте: {0}', 'You are there: {0}'],
  'c.map.in': ['Kattalashtirish', 'Приблизить', 'Zoom in'],
  'c.map.out': ['Kichiklashtirish', 'Отдалить', 'Zoom out'],
  'c.map.me': ['Men qayerdaman', 'Где я', 'Where am I'],
  'c.map.sight': ['Diqqatga sazovor joy', 'Достопримечательность', 'Sight'],
  'c.map.fuel': ['Yoqilg‘i', 'Топливо', 'Fuel'],
  'c.map.methane': ['Metan', 'Метан', 'Methane'],
  'c.map.petrol': ['Benzin', 'Бензин', 'Petrol'],
  'c.map.charger': ['Quvvatlash', 'Зарядка', 'Charger'],
  'c.map.usta': ['Usta', 'Автосервис', 'Mechanic'],
  'c.map.choyxona': ['Choyxona', 'Чайхана', 'Teahouse'],
  'c.map.wash': ['Moyka', 'Мойка', 'Car wash'],
  'c.map.wc': ['Hojatxona', 'Туалет', 'Toilet'],
  'c.map.shop': ['Do‘kon', 'Магазин', 'Shop'],
  'c.map.home': ['Uyim', 'Мой дом', 'My home'],
  'c.map.hub': ['Fargo ombori', 'Склад Fargo', 'Fargo depot'],
  'c.map.depo': ['Depo+', 'Depo+', 'Depo+'],
  'c.map.hall': ['To‘yxona', 'Тўйхона', 'Wedding hall'],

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
