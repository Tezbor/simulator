// What he does for a living (save().courier.work). Fargo stays in his pocket whatever it is. Small enough to be always there;
// the jobs of the city are in trades.ts, the highway in ../truck.
import { reached } from '../shared/count';
import { btn, h } from '../shared/dom';
import { addTable, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { persist, save } from '../shared/store';
import { sheet, toast, type Sheet, type SheetOpts } from '../shared/ui';

export type Work = 'fargo' | 'taxi' | 'tow' | 'truck';
export const WORKS: readonly Work[] = ['fargo', 'taxi', 'tow', 'truck'];
export const WORK_ICON: Record<Work, string> = { fargo: '📦', taxi: '🚕', tow: '🛻', truck: '🚛' };
/** how far somebody has come with other jobs: STEPS.work in server/src/steps.ts */
export const LADDER_AT = (j: { taxi: number; tow: number; truck: number }): number => { const n = j.taxi + j.tow + j.truck; return n >= 50 ? 5 : n >= 20 ? 4 : n >= 5 ? 3 : n >= 1 ? 2 : 1; };

addTable({
  'wk.title': ['Asosiy ish', 'Основная работа', 'Main job'],
  'wk.short': ['Ish', 'Работа', 'Job'],
  'wk.sub': ['Fargo ilovasi cho‘ntagingizda qoladi: posilkani yo‘l-yo‘lakay yetkazasiz.', 'Приложение Fargo остаётся в кармане: посылки по пути.', 'The Fargo app stays in your pocket: deliver parcels along the way.'],
  'wk.fargo': ['Fargo kuryeri', 'Курьер Fargo', 'Fargo courier'], 'wk.fargo.s': ['To‘liq kun: posilkalar ketma-ket', 'Полный день: посылка за посылкой', 'Full time: one parcel after another'],
  'wk.taxi': ['Taksi', 'Такси', 'Taxi'], 'wk.taxi.s': ['O‘z mashinangizda. Yo‘lovchilar gapni yaxshi ko‘radi', 'На своей машине. Пассажиры любят поговорить', 'In your own car. The passengers love to talk'],
  'wk.tow': ['Evakuator', 'Эвакуатор', 'Tow truck'], 'wk.tow.s': ['Sariq evakuator beriladi. Hamma sizdan xursand emas', 'Дают жёлтый эвакуатор. Рады вам не все', 'You get a yellow tow truck. Not everybody is glad to see you'],
  'wk.truck': ['Fura haydovchisi', 'Дальнобойщик', 'Long-distance driver'], 'wk.truck.s': ['Toshkent – Samarqand. Raqib, banditlar va qovunlar', 'Ташкент – Самарканд. Соперник, бандиты и дыни', 'Tashkent – Samarkand. A rival, bandits and melons'],
  'wk.change': ['O‘zgartirish', 'Сменить', 'Change'], 'wk.busy': ['Avval qo‘lingizdagi ishni tugating va mashinaga o‘tiring', 'Сначала закончите начатое и сядьте в машину', 'Finish what you are doing first, and get into the car'], 'wk.n': ['{0} ta bajarildi', 'сделано: {0}', '{0} done'],
  'wk.flex': ['Fargo: yo‘lingizda posilka bor, +{0}. Olasizmi?', 'Fargo: посылка по пути, +{0}. Берёте?', 'Fargo: a parcel is on your way, +{0}. Take it?'],
  'wk.flex.n': ['Bo‘sh vaqtda Fargo', 'Fargo в свободное время', 'Fargo in your spare time'],
});

export interface Desk { choose(w: 'fargo' | 'taxi' | 'tow'): void; /** to the depot, for one trip with the long lorry */ truck(): void }
/** The four jobs in a sheet. `busy` says why it cannot be done just now. */
export function openWork(desk: Desk, busy: () => string, open: (c: (Node | string)[], o: SheetOpts) => Sheet = sheet, done: () => void = () => undefined): void {
  const c = save().courier, now = c.work;
  const s = open([h('p', { class: 'wk-sub' }, t('wk.sub')), ...WORKS.map((w) => btn(h('span', { class: 'wk-in' }, h('i', null, WORK_ICON[w]), h('span', null, h('b', null, t('wk.' + w)), h('small', null, t(`wk.${w}.s`)),
    w !== 'fargo' && c.jobs[w] ? h('em', null, t('wk.n', c.jobs[w])) : null), w === now ? h('u', null, '✓') : null), () => {
    const no = busy();
    if (no && w !== now) { sfx.bad(); toast(t(no), 'info', 3400); return; }
    sfx.ok(); s.close();
    if (w === 'truck') { reached('work', LADDER_AT(c.jobs)); persist(); desk.truck(); return; }
    desk.choose(w); done();
  }, 'wk-row' + (w === now ? ' on' : '')))], { title: t('wk.title'), dismissable: true, cls: 'wk-sheet' });
}
/** One line in the phone: what he does now, and a way to something else. */
export function workRow(desk: Desk, busy: () => string, close: () => void): HTMLElement {
  const w = save().courier.work;
  return btn(h('span', { class: 'wk-in' }, h('i', null, WORK_ICON[w]), h('span', null, h('small', null, t('wk.title')), h('b', null, t('wk.' + w))), h('u', null, t('wk.change'))), () => { sfx.tap(); close(); window.setTimeout(() => openWork(desk, busy), 80); }, 'wk-row wk-line');
}
