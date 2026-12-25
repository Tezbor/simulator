// What the walk-in shop sells: 100 products on six racks. Prices are made up for the game, close to a
// real corner shop. No brands. A line: shape | colour | price in thousands | Uzbek | Russian | English.
import { tr } from '../shared/i18n';

export type Shape = 'box' | 'bottle' | 'bag' | 'jar' | 'round';
export interface Good { rack: number; shape: Shape; color: number; price: number; cost: number; name: readonly [string, string, string] }

/** units of each product that fit on its rack */
export const DEPTH = 3;
/** how often a customer goes to each rack */
export const RACK_WEIGHT = [6, 5, 5, 4, 2, 3];

const RACKS: string[] = [
  // bread and sweets
  `round|d9974a|5|Non|Лепёшка|Flatbread
round|c9853a|7|Patir non|Патир|Patir bread
round|e0b070|4|Oq non|Белый хлеб|White bread
round|8a5a30|6|Qora non|Чёрный хлеб|Rye bread
bag|e6c58a|8|Bulochka|Булочка|Bun
round|d08a3a|7|Somsa|Самса|Samsa
bag|c98a4a|12|Pechenye|Печенье|Biscuits
box|f0b0c0|15|Vafli|Вафли|Wafers
box|6b3a20|14|Shokolad|Шоколад|Chocolate
bag|c83a50|3|Konfet|Конфеты|Sweets
box|e8c0d8|18|Zefir|Зефир|Marshmallow
bag|f5f0e0|16|Holva|Халва|Halva
bag|fafafa|10|Novvot|Нават|Rock sugar
box|b0602a|22|Tort|Торт|Cake
bag|d8a040|9|Pryanik|Пряники|Gingerbread
box|30a0d0|2|Saqich|Жвачка|Chewing gum
box|e04a3a|4|Lolipop|Леденец|Lollipop`,
  // snacks
  `bag|2b2b2b|5|Semechka|Семечки|Sunflower seeds
bag|e8d8a0|7|Qovoq urug‘i|Тыквенные семечки|Pumpkin seeds
bag|e04030|9|Chips|Чипсы|Crisps
bag|f2b31c|6|Suxarik|Сухарики|Croutons
bag|f0d040|5|Popkorn|Попкорн|Popcorn
bag|c8955a|14|Yeryong‘oq|Арахис|Peanuts
bag|a06a3a|35|Bodom|Миндаль|Almonds
bag|7fa050|40|Pista|Фисташки|Pistachios
bag|8a6038|30|Yong‘oq|Грецкий орех|Walnuts
bag|5a3020|20|Mayiz|Изюм|Raisins
bag|e88a30|24|Turshak|Курага|Dried apricots
bag|f4f0e6|6|Qurt|Курт|Qurt
bag|d8b060|6|Kreker|Крекеры|Crackers
bag|f08020|4|Makkajo‘xori tayoqchasi|Кукурузные палочки|Corn puffs
bag|b04030|18|Quritilgan go‘sht|Вяленое мясо|Dried meat
bag|6a90a0|12|Quritilgan baliq|Сушёная рыба|Dried fish
box|d06a30|10|Batonchik|Батончик|Snack bar`,
  // drinks
  `bottle|6fc3ea|3|Suv|Вода|Water
bottle|3a90c8|4|Gazli suv|Газированная вода|Sparkling water
bottle|8a2a20|9|Kola|Кола|Cola
bottle|f0a020|9|Apelsinli gazak ichimlik|Апельсиновая газировка|Orange soda
bottle|c8e060|9|Limonad|Лимонад|Lemonade
box|f08030|14|Apelsin sharbati|Апельсиновый сок|Orange juice
box|70b040|14|Olma sharbati|Яблочный сок|Apple juice
box|b02040|15|Olcha sharbati|Вишнёвый сок|Cherry juice
box|d03a50|16|Anor sharbati|Гранатовый сок|Pomegranate juice
bottle|2f8f5a|8|Sovuq ko‘k choy|Холодный зелёный чай|Iced green tea
bottle|c07830|8|Sovuq qora choy|Холодный чёрный чай|Iced black tea
bottle|1f3a90|13|Energetik|Энергетик|Energy drink
bottle|a86030|10|Kvas|Квас|Kvass
bottle|c05070|7|Kompot|Компот|Fruit drink
bottle|5a3a28|12|Sovuq qahva|Холодный кофе|Iced coffee
bottle|e8b8c8|11|Sutli kokteyl|Молочный коктейль|Milkshake
bottle|40b8b0|6|Mineral suv|Минеральная вода|Mineral water`,
  // dairy, meat, cold things
  `box|ffffff|12|Sut|Молоко|Milk
bottle|eef4fa|11|Qatiq|Катык|Katyk yoghurt
bottle|dfeefb|10|Kefir|Кефир|Kefir
jar|f4e8d8|13|Qaymoq|Каймак|Clotted cream
jar|fafafa|14|Smetana|Сметана|Sour cream
box|f6e080|28|Sariyog‘|Сливочное масло|Butter
box|f0c040|32|Pishloq|Сыр|Cheese
box|f8f4ea|18|Tvorog|Творог|Cottage cheese
jar|f4a0b8|7|Yogurt|Йогурт|Yoghurt
jar|f0eadc|12|Suzma|Сузьма|Suzma
box|e8d8c0|16|Tuxum (10 dona)|Яйца (10 шт.)|Eggs (10)
box|b84a40|38|Kolbasa|Колбаса|Sausage
bag|d87060|30|Sosiska|Сосиски|Frankfurters
bag|e8e0d0|34|Chuchvara|Пельмени|Dumplings
box|80c0f0|8|Muzqaymoq|Мороженое|Ice cream
jar|f0e4b8|15|Mayonez|Майонез|Mayonnaise`,
  // baby and home
  `box|39b3b0|50|Bolalar tagligi|Подгузники|Nappies
box|80d0c8|16|Nam salfetka|Влажные салфетки|Wet wipes
jar|f0b080|9|Bolalar pyuresi|Детское пюре|Baby purée
box|f0d0a0|45|Bolalar aralashmasi|Детская смесь|Baby formula
bag|f4f4f4|12|Hojatxona qog‘ozi|Туалетная бумага|Toilet paper
box|d0e8f0|5|Salfetka|Салфетки|Napkins
box|e8b0d0|6|Sovun|Мыло|Soap
bottle|50a0e0|24|Shampun|Шампунь|Shampoo
box|f04040|14|Tish pastasi|Зубная паста|Toothpaste
box|40c080|10|Tish cho‘tkasi|Зубная щётка|Toothbrush
bag|3060d0|28|Kir kukuni|Стиральный порошок|Washing powder
bottle|a0d840|13|Idish yuvish vositasi|Средство для посуды|Washing-up liquid
box|f0e020|4|Gubka|Губка|Sponge
box|c03020|2|Gugurt|Спички|Matches
box|404048|9|Batareyka|Батарейки|Batteries
bag|303038|11|Chiqindi paketi|Мешки для мусора|Bin bags`,
  // tea, coffee, groceries
  `box|2f7a3a|15|Ko‘k choy|Зелёный чай|Green tea
box|a02a20|15|Qora choy|Чёрный чай|Black tea
box|d8a020|18|Limonli choy|Чай с лимоном|Lemon tea
jar|4a2a18|42|Qahva|Кофе|Coffee
box|8a5030|3|3 tasi 1 da qahva|Кофе 3 в 1|3-in-1 coffee
box|6a3820|20|Kakao|Какао|Cocoa
bag|f8f8f8|13|Shakar|Сахар|Sugar
bag|d8d8e0|4|Tuz|Соль|Salt
bag|f0ece0|22|Guruch|Рис|Rice
bag|f4eee0|9|Un|Мука|Flour
bag|f0d070|11|Makaron|Макароны|Pasta
bag|8a6040|15|Grechka|Гречка|Buckwheat
bottle|f0c830|24|O‘simlik yog‘i|Растительное масло|Cooking oil
jar|d03020|14|Tomat pastasi|Томатная паста|Tomato paste
box|f09030|5|Tez tayyor lag‘mon|Лапша быстрого приготовления|Instant noodles
jar|e8a020|38|Asal|Мёд|Honey
jar|a02848|21|Murabbo|Варенье|Jam`,
];

export const GOODS: readonly Good[] = RACKS.flatMap((text, rack) => text.split('\n').map((row) => {
  const [shape, color, k, uz, ru, en] = row.split('|');
  const price = Number(k) * 1000;
  return { rack, shape: shape as Shape, color: parseInt(color, 16), price, cost: Math.round((price * 0.8) / 500) * 500, name: [uz, ru, en] as const };
}));
/** the products of each rack, as numbers in GOODS */
export const ON_RACK: readonly number[][] = RACKS.map((_, r) => GOODS.flatMap((g, i) => (g.rack === r ? [i] : [])));
export const goodName = (i: number): string => tr(GOODS[i].name);

/** What Depo+ pays the shop for each parcel handed out or accepted. */
export const FEES3D = { storage: 3500 };

/**
 * A busy corner shop on a good day. The owner serves a few customers himself; the team serves the rest,
 * and the till shows it all the time. `customers` and `parcels` are for a service of 1.
 */
export const TRADE = { customers: 700, basket: 64_000, margin: 0.215, parcels: 380, team: 3, wage: 190_000, rent: 420_000, bills: 130_000 };
export const SERVICE = { min: 0.5, max: 1.25, served: 0.02, quick: 0.01, left: -0.05, wrong: -0.02, change: -0.03, soldout: -0.008 };
/** How service reads as stars. */
export const starsOf = (service: number): number => Math.min(5, 1.25 + service * 3);
