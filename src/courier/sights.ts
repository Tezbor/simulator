// The sights of Tashkent, where they really stand (metres from the Amir Temur statue).
// Positions come from OpenStreetMap; `rot` is the heading the front of the model faces.

export interface SightDef {
  id: string;
  /** model in landmarks.ts; without one the mapped building itself is the sight */
  model?: string;
  name: [string, string, string];
  x: number;
  z: number;
  /** look for the street to pass it on from here, relative to the sight */
  vx?: number;
  vz?: number;
  rot: number;
}

export const SIGHTS: SightDef[] = [
  { id: 'timur', model: 'square', name: ['Amir Temur haykali', 'Памятник Амиру Темуру', 'Amir Temur statue'], x: 5, z: 14, vx: -120, rot: Math.PI / 2 },
  { id: 'uzhotel', model: 'hotel', name: ['“O‘zbekiston” mehmonxonasi', 'Гостиница «Узбекистан»', 'Hotel Uzbekistan'], x: 252, z: -8, vx: -70, rot: -Math.PI / 2 },
  { id: 'chimes', model: 'chimes', name: ['Toshkent kurantlari', 'Ташкентские куранты', 'Tashkent Chimes'], x: 26, z: 196, vz: -45, rot: Math.PI },
  { id: 'forums', model: 'forums', name: ['Xalqaro forumlar saroyi', 'Дворец международных форумов', 'Palace of International Forums'], x: 241, z: 195, vx: -60, vz: -90, rot: -2.21 },
  { id: 'temurids', model: 'museum', name: ['Temuriylar tarixi muzeyi', 'Музей истории Темуридов', 'Museum of Temurid History'], x: -60, z: -263, vz: 90, rot: 0 },
  { id: 'navoi', model: 'theatre', name: ['Navoiy teatri', 'Театр имени Навои', 'Navoi Theatre'], x: -726, z: 215, vz: 60, rot: -1.96 },
  { id: 'mustaqillik', model: 'independence', name: ['Mustaqillik maydoni', 'Площадь Независимости', 'Independence Square'], x: -935, z: -470, vx: 90, vz: 30, rot: 1.246 },
  { id: 'romanov', name: ['Knyaz Romanov saroyi', 'Дворец князя Романова', 'Romanov Palace'], x: -765, z: -338, rot: 0 },
  { id: 'history', name: ['O‘zbekiston tarixi muzeyi', 'Музей истории Узбекистана', 'History Museum of Uzbekistan'], x: -857, z: -59, rot: 0 },
  { id: 'cosmonauts', name: ['Kosmonavtlar maydoni', 'Площадь Космонавтов', 'Cosmonauts Square'], x: -1268, z: 680, rot: 0 },
  { id: 'kirche', name: ['Lyuteran cherkovi', 'Лютеранская кирха', 'Lutheran church'], x: 1057, z: 45, rot: 0 },
  // farther out, to the west
  { id: 'bazaar', model: 'bazaar', name: ['Chorsu bozori', 'Базар Чорсу', 'Chorsu Bazaar'], x: -3610, z: -1650, vx: 90, vz: 60, rot: 0 },
  { id: 'madrasah', model: 'madrasah', name: ['Ko‘kaldosh madrasasi', 'Медресе Кукельдаш', 'Kukeldash Madrasah'], x: -3631, z: -1338, vz: 60, rot: 0 },
  { id: 'circus', model: 'circus', name: ['Toshkent sirki', 'Ташкентский цирк', 'Tashkent Circus'], x: -3065, z: -1487, vz: 80, rot: 0 },
  { id: 'friendship', model: 'friendship', name: ['Xalqlar do‘stligi saroyi', 'Дворец Дружбы народов', 'Palace of Peoples’ Friendship'], x: -3208, z: 294, vz: -120, rot: Math.PI },
  { id: 'towers', model: 'towers', name: ['Tashkent City', 'Ташкент Сити', 'Tashkent City'], x: -2562, z: -235, vz: 100, rot: 0 },
  { id: 'funpark', model: 'funpark', name: ['Magic City bog‘i', 'Парк Magic City', 'Magic City Park'], x: -2883, z: 820, vz: -130, rot: Math.PI },
];
