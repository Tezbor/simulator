// The page with everything that is played together outside the streets: pick a game, then against bots at once or against
// whoever is in the city.
import { addTable, t } from '../shared/i18n';
import { btn, h } from '../shared/dom';
import { sfx } from '../shared/audio';
import { toast, type Sheet } from '../shared/ui';
import { FIELDS, type Kind } from '../../server/src/wire';
import type { Game } from './game';
import './strings.arena';
import './strings.field';
import '../styles/field.css';

addTable({
  'gm.war': ['Pomidor, raketa va qovun-mina bilan jang', 'Бой помидорами, ракетами и дынями-минами', 'A battle with tomatoes, rockets and melon mines'],
  'gm.ball': ['Ikki jamoa, bitta katta to‘p', 'Две команды и один большой мяч', 'Two teams and one big ball'],
  'gm.cops': ['Tutilgan o‘g‘ri militsiya bo‘ladi', 'Пойманный вор сам становится милицией', 'A caught thief joins the police'],
  'gm.sumo': ['Raqiblarni hovuzga itaring', 'Столкните соперников в бассейн', 'Push the others into the pool'],
  'gm.paint': ['Piyoda, ikki jamoa bo‘yoq otadi', 'Пешком, две команды стреляют краской', 'On foot, two teams shoot paint'],
  'gm.race': ['Yopiq trekda ikki aylana', 'Два круга по закрытой трассе', 'Two laps of the closed track'],
  'gm.tank': ['Hammaga bittadan tank', 'Каждому по танку', 'A tank for everybody'],
});
export const GAME_ICON: Record<string, string> = { race: '🏁', war: '🍅', ball: '⚽', cops: '🚓', sumo: '🏊', paint: '🎨', tank: '💥' };

export function openGames(g: Game): void {
  if (g.blocking) return;
  sfx.tap();
  const on = g.online, some = !!on?.others, busy = (): boolean => { const no = !!g.derby || g.blocking > 0 || !!g.stage || g.works.on || (g.mode !== 'drive' && g.mode !== 'foot'); if (no) toast(t('ta.busy'), 'info', 3000); return no; };
  const away = (f: () => void): void => { s.close(); window.setTimeout(() => { if (!busy()) f(); }, 90); };
  const bots = (k: Kind): void => away(() => {
    if (k === 'race') void import('./robots').then((m) => m.robotRace(g));
    else if (k === 'tank') void import('./arena').then(({ Arena, alone }) => { if (!g.derby && !g.blocking) g.derby = new Arena(g, alone()); });
    else void import('./field').then(({ Field, alone }) => { if (!g.derby && !g.blocking) g.derby = new Field(g, k as 'war', alone(k as 'war')); });
  });
  const body = h('div', null), pick = (k: Kind): void => {
    sfx.tap();
    body.replaceChildren(h('p', { class: 'goal-note' }, GAME_ICON[k] + ' ' + t('gm.' + k)), btn(t('fd.bots'), () => bots(k), 'btn btn-go btn-lg btn-block'), some ? btn(t('fd.all'), () => away(() => on!.gather.call(k)), 'btn btn-primary btn-lg btn-block') : h('p', { class: 'goal-note' }, t('ta.nobody')));
    s.el.querySelector('h2')!.textContent = t('cb.k.' + k);
  };
  body.append(h('p', { class: 'goal-note' }, t('fd.about')), h('div', { class: 'fd-games' }, ...['race' as Kind, ...FIELDS, 'tank' as Kind].map((k) => h('button', { type: 'button', onclick: () => pick(k) }, h('span', null, GAME_ICON[k]), t('cb.k.' + k)))));
  const s: Sheet = g.modal([body], { title: t('fd.title'), dismissable: true, cls: 'crew-sheet' });
}
