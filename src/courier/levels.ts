// How far a courier has come, in ten steps. The badge is a parcel with a face; whoever has delivered more wears more. It
// hangs over his car, stands beside his name in the city and in the chat, and stays when he changes the car.
import { addTable, tr } from '../shared/i18n';

type Names = [string, string, string];
export const LEVELS: readonly { at: number; name: Names; ring: string }[] = [
  { at: 0, name: ['Yangi kuryer', 'Новичок', 'Newcomer'], ring: '#9aa3ab' },
  { at: 1, name: ['Shogird', 'Ученик', 'Apprentice'], ring: '#6fa8dc' },
  { at: 10, name: ['Chaqqon', 'Шустрый', 'Quick one'], ring: '#3fae6a' },
  { at: 30, name: ['Mahalla kuryeri', 'Курьер махалли', 'Neighbourhood courier'], ring: '#1f8fd6' },
  { at: 60, name: ['Usta', 'Мастер', 'Master'], ring: '#7a5af0' },
  { at: 100, name: ['Yo‘l sheri', 'Лев дорог', 'Road lion'], ring: '#f08a1c' },
  { at: 200, name: ['Yulduz', 'Звезда', 'Star'], ring: '#ed1f2b' },
  { at: 400, name: ['Sulton', 'Султан', 'Sultan'], ring: '#0fa3a3' },
  { at: 800, name: ['Qahramon', 'Герой', 'Hero'], ring: '#d62fa0' },
  { at: 1500, name: ['Afsona', 'Легенда', 'Legend'], ring: '#f2b90c' },
];
addTable({
  'lv.new': ['Yangi daraja: {0}!', 'Новый уровень: {0}!', 'New level: {0}!'],
  'lv.next': ['«{1}» darajasigacha {0} ta posilka', 'До уровня «{1}» посылок: {0}', '{0} parcels to “{1}”'],
  'lv.top': ['Eng yuqori daraja', 'Высший уровень', 'The highest level'],
  'lv.title': ['Darajalar', 'Уровни', 'Levels'],
  'lv.text': ['Daraja faqat yetkazilgan posilkalar bilan o‘sadi. Belgingizni boshqa o‘yinchilar ham ko‘radi.', 'Уровень растёт только за доставленные посылки. Ваш значок видят и другие игроки.', 'Only delivered parcels raise the level. Other players see your badge too.'],
  'lv.at': ['{0} ta posilka', 'посылок: {0}', '{0} parcels'],
});

export function levelOf(parcels: number): number { let r = 0; for (let i = 0; i < LEVELS.length; i++) if (parcels >= LEVELS[i].at) r = i; return r; }
export const levelName = (i: number): string => tr((LEVELS[i] ?? LEVELS[0]).name);

const star = (x: number, y: number, r: number, c: string): string => { let d = ''; for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1); } return `<path d="${d}Z" fill="${c}"/>`; };
const EYES = '<circle cx="25" cy="37" r="4.6" fill="#fff"/><circle cx="39" cy="37" r="4.600" fill="#fff"/><circle cx="26" cy="37.600" r="2.500" fill="#17120f"/><circle cx="40" cy="37.600" r="2.500" fill="#17120f"/>';
const SMILE = '<path d="M26 45q6 5 12 0" fill="none" stroke="#17120f" stroke-width="2.400" stroke-linecap="round"/>', GRIN = '<path d="M24.500 43.500h15q-1.500 7-7.500 7t-7.500-7z" fill="#17120f"/><path d="M26 43.500h12v2.200H26z" fill="#fff"/>';
/** what is behind the parcel, the colour of the parcel, its face, and what it wears */
const LOOKS: [string, string, string, string][] = [
  ['', '#d9ad72', EYES, '<ellipse cx="32" cy="46.500" rx="6.500" ry="3.800" fill="#8fd0ff"/><circle cx="32" cy="46.500" r="2.200" fill="#fff"/>'],
  ['', '#d9ad72', EYES + SMILE, '<path d="M17 27q0-11 15-11t15 11z" fill="#ed1f2b"/><path d="M40 24h15q2 4-3 4H40z" fill="#b51520"/>'],
  ['', '#dcb27a', EYES + SMILE, '<path d="M19 27l3-12q10-4 20 0l3 12z" fill="#17120f"/><path d="M24 24q2-7 4 0M36 24q2-7 4 0M30 24q2-7 4 0" fill="none" stroke="#fff" stroke-width="1.800"/>'],
  ['', '#dcb27a', EYES + GRIN, '<path d="M14 38V32a18 17 0 0 1 36 0v6" fill="none" stroke="#1f2a3a" stroke-width="4"/><rect x="9.500" y="33" width="8" height="13" rx="4" fill="#1f8fd6"/><rect x="46.500" y="33" width="8" height="13" rx="4" fill="#1f8fd6"/>'],
  ['', '#e2b77c', GRIN, '<path d="M16 32h32v4q-1 7-7.500 7T33 37h-2q-1 6-7.500 6T16 36z" fill="#17120f"/><path d="M20 34.500l5 5M37 34.500l5 5" stroke="#8fa9c4" stroke-width="2"/>'],
  ['<path d="M32 8l5 5 7-2 2 7 7 2-1 7 5 6-5 6 1 7-7 2-2 7-7-1-5 5-5-5-7 1-2-7-7-2 1-7-5-6 5-6-1-7 7-2 2-7 7 2z" fill="#c4560e"/>', '#f0b35a', EYES + GRIN, '<path d="M29.500 41h5L32 44z" fill="#6b2d0a"/><path d="M15 42l7 1M15 47l7-1M49 42l-7 1M49 47l-7-1" stroke="#6b2d0a" stroke-width="1.600"/>'],
  [star(32, 31, 29, '#ffd23f'), '#e9bd80', star(25, 37, 6, '#17120f') + star(39, 37, 6, '#17120f') + GRIN, ''],
  ['', '#e9bd80', EYES + SMILE, '<path d="M15 29q-2-15 17-17 19 2 17 17-17-8-34 0z" fill="#f7f3ea"/><path d="M17 23q15-9 30 1M20 17q13-5 25 2" fill="none" stroke="#cfc6b4" stroke-width="1.800"/><path d="M32 3q7 6 0 12-7-6 0-12z" fill="#17c3a8"/><circle cx="32" cy="18" r="4" fill="#ed1f2b" stroke="#ffd23f" stroke-width="2"/>'],
  ['<path d="M14 24L5 58q12-5 27-1 15-4 27 1L50 24z" fill="#a3127a"/>', '#e9bd80', GRIN, '<path d="M15 31q17-5 34 0v7q-6 6-12 2l-5-3-5 3q-6 4-12-2z" fill="#d62fa0"/><circle cx="25" cy="36" r="3.200" fill="#fff"/><circle cx="39" cy="36" r="3.200" fill="#fff"/>' + star(32, 53, 5, '#ffd23f')],
  ['<g stroke="#ffd23f" stroke-width="3.400" stroke-linecap="round"><path d="M32 2v5M10 10l4 4M54 10l-4 4M2 32h5M57 32h5M8 54l4-4M56 54l-4-4"/></g>', '#ffd968', GRIN, '<path d="M16 32h32v4q-1 7-7.500 7T33 37h-2q-1 6-7.500 6T16 36z" fill="#17120f"/><path d="M20 34.500l5 5M37 34.500l5 5" stroke="#ffd23f" stroke-width="2"/><path d="M15 27l-1-17 9 7 9-12 9 12 9-7-1 17z" fill="#f2b90c" stroke="#a87400" stroke-width="1.500"/><circle cx="32" cy="20" r="3" fill="#ed1f2b"/><circle cx="21" cy="22" r="2" fill="#17c3a8"/><circle cx="43" cy="22" r="2" fill="#17c3a8"/>'],
];
/** The badge of a level as a picture. */
export function badge(i: number): string {
  const [back, box, face, on] = LOOKS[i] ?? LOOKS[0], ring = (LEVELS[i] ?? LEVELS[0]).ring;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#fff" stroke="${ring}" stroke-width="4"/><g transform="translate(32 33) scale(.82) translate(-32 -33)">${back}<rect x="14" y="24" width="36" height="32" rx="6" fill="${box}" stroke="#6b4a22" stroke-width="1.600"/><path d="M29 24h6v5h-6zM29 51h6v5h-6z" fill="#a87b3f"/>${face}${on}</g></svg>`.replace(/(\.\d)00\b/g, '$1');
}
