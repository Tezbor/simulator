// The moves of the emote wheel: what there is, what it is called, and what opens it. How they look is in engine/moves.ts,
// what is said in talk/lines.ts, and the songs in shared/song.ts.
import { addTable, num, t } from './i18n';
import type { SongId } from './song';
import { save, type CourierSave } from './store';

export type EmoteKind = 'dance' | 'say' | 'sing' | 'move';
export type Need = 'delivered' | 'kind' | 'weddings' | 'shifts' | 'sights' | 'drift' | 'caught';
export interface Emote { id: string; kind: EmoteKind; sign: string; name: readonly [string, string, string]; need?: readonly [Need, number]; /** what is sung, for a song */ song?: SongId }

export const EMOTES: readonly Emote[] = [
  { id: 'salom', kind: 'say', sign: '🙏', name: ['Salom', 'Привет', 'Hello'] },
  { id: 'davra', kind: 'dance', sign: '🕺', name: ['Davra', 'Давра', 'The circle'] },
  { id: 'qoshiq', kind: 'sing', sign: '🎤', name: ['Eshigingda', 'У твоей двери', 'At your door'], song: 'eshik' },
  { id: 'qarsak', kind: 'move', sign: '👏', name: ['Qarsak', 'Хлопки', 'Clap'] },
  { id: 'zor', kind: 'say', sign: '👍', name: ['Zo‘r!', 'Класс!', 'Great!'] },
  { id: 'yelka', kind: 'dance', sign: '💃', name: ['Yelka', 'Плечи', 'Shoulders'] },
  { id: 'ketdik', kind: 'say', sign: '👉', name: ['Ketdik!', 'Поехали!', 'Let’s go!'] },
  { id: 'uf', kind: 'say', sign: '😮‍💨', name: ['Uf-f', 'Уф', 'Phew'] },
  { id: 'lazgi', kind: 'dance', sign: '🔥', name: ['Olov', 'Огонь', 'Fire'], need: ['delivered', 25] },
  { id: 'shopir', kind: 'dance', sign: '🚗', name: ['Shopir', 'Шофёр', 'The driver'], need: ['drift', 25] },
  { id: 'somsa', kind: 'dance', sign: '🥟', name: ['Somsapaz', 'Самсапаз', 'The baker'], need: ['shifts', 2] },
  { id: 'pul', kind: 'move', sign: '💸', name: ['Pul sochish', 'Дождь из денег', 'Money rain'], need: ['weddings', 1] },
  { id: 'polka', kind: 'dance', sign: '🥁', name: ['Vodiy polkasi', 'Полька', 'Valley polka'], need: ['delivered', 80] },
  { id: 'xafa', kind: 'say', sign: '🤝', name: ['Xafa bo‘lmang', 'Не обижайтесь', 'No hard feelings'], need: ['kind', 10] },
  { id: 'robot', kind: 'dance', sign: '🤖', name: ['Robot kuryer', 'Робот-курьер', 'Robot courier'], need: ['caught', 3] },
  { id: 'yor', kind: 'sing', sign: '🎶', name: ['Yo‘l bo‘lsin', 'Счастливого пути', 'Safe roads'], need: ['shifts', 3], song: 'yol' },
];

addTable({
  'emo.need.delivered': ['{0} ta posilka topshiring', 'Вручите {0} посылок', 'Deliver {0} parcels'],
  'emo.need.kind': ['{0} ta yaxshilik qiling', 'Сделайте {0} добрых дел', 'Do {0} kind deeds'],
  'emo.need.weddings': ['To‘yga boring', 'Побывайте на свадьбе', 'Go to a wedding'],
  'emo.need.shifts': ['{0} ta smena ishlang', 'Отработайте {0} смены', 'Work {0} shifts'],
  'emo.need.sights': ['{0} ta diqqatga sazovor joyni toping', 'Найдите {0} достопримечательности', 'Find {0} sights'],
  'emo.need.drift': ['{0} metr drift qiling', 'Дрифт на {0} м', 'Drift for {0} m'],
  'emo.need.caught': ['Posilkani {0} marta otib tuttiring', 'Бросьте посылку так, чтобы её поймали: {0} раза', 'Have {0} thrown parcels caught'],
  'emo.new': ['Yangi harakat ochildi: {0}', 'Открыто новое движение: {0}', 'A new move: {0}'],
});

const have = (s: CourierSave, what: Need): number => (what === 'sights' ? s.sights.length : what === 'drift' ? s.bestDrift : s[what]);
/** Can he do it already? Whatever was given to him by a code stays his. */
export function open(e: Emote): boolean {
  const d = save();
  return !e.need || d.emotes.includes(e.id) || have(d.courier, e.need[0]) >= e.need[1];
}
export const needText = (e: Emote): string => (e.need ? t('emo.need.' + e.need[0], num(e.need[1])) : '');
