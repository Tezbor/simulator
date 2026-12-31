// Fargo in the city, with the others or without: a courier's day in the streets of a real city. The story (../story) is the same person.
import '../styles/controls.css';
import '../styles/courier.css';
import '../styles/derby.css';
import { persist, save, useSlot } from '../shared/store';
import { preload } from '../engine/preload';
import { cityNeed } from './need';
import { Game } from './game';
import { arrive } from './online';
import { PLACE_NAME, loadPlace } from './place';
import { carById } from './config';
import type { Trail } from './trail';
import type { Haul } from '../truck/road';
import { carry } from '../truck/loads';
import { PARCELS, wayTo } from './ways';
import type { Place } from '../../server/src/wire';
import { bootScreen } from '../shared/boot';
import { reached } from '../shared/count';
import { t, tr } from '../shared/i18n';

export function mount(root: HTMLElement, exit: () => void): () => void {
  let game: Game | null = null, trail: Trail | null = null, haul: Haul | null = null, over = false;
  useSlot('story');
  const s = save().courier;
  // whoever has worked or bought a car in the story is not asked for his first one
  if (s.shifts || s.cars.length > 1) s.chosen = true;
  // and who begins here has heard nothing about how the mark got on his car
  if (!s.shifts) s.sticker = true;
  let stop: () => void;
  const open = (tip?: string): void => {
    const c = save().courier;
    stop = preload(root, { ...cityNeed(c.car, c.city), tip }, () => {
      game = new Game(root, exit);
      // another city is another map: the old one goes before the new one comes, or a phone would have to hold both
      game.travel = (to, room = '', drive = false) => {
        game!.taken.clear();
        const g = game!, from = g.city.place.id, spec = g.armoured ? carById('cobalt') : g.spec, dress = { spec, opts: g.livery(spec) };
        const into = (): void => { trail?.dispose(); trail = null; save().courier.city = to; persist(); arrive.room = room; open(t('tw.to', tr(PLACE_NAME[to]))); };
        g.dispose(); game = null;
        if (!drive) { into(); return; }
        const way = wayTo(from, to), wait = bootScreen(root);
        // the road comes first; the map of the town follows while he drives
        void import('./trail').then(({ Trail }) => {
          wait.done();
          if (over) return;
          trail = new Trail(root, way, dress, PARCELS, (r) => {
            const s = save().courier, n = r.part >= 1 ? PARCELS : 0;
            s.money += r.sum; s.life.earned += r.sum; s.delivered += n;
            if (n) reached('courier', s.delivered >= 100 ? 8 : 5);
            into();
          });
          if (import.meta.env.DEV) (window as unknown as { __trail?: Trail }).__trail = trail;
          void loadPlace(to);
        }, () => { wait.done(); into(); });
      };
      // with a loaded lorry down the same roads: it comes out in the streets of the other town, trailer and all
      game.haul = (load, cargo) => {
        const g = game!, from = g.city.place.id, way = wayTo(from, load.to);
        const into = (to: Place): void => { haul?.dispose(); haul = null; save().courier.city = to; persist(); open(t('tw.to', tr(PLACE_NAME[to]))); };
        g.freight?.end(); g.taken.clear(); g.dispose(); game = null;
        const wait = bootScreen(root);
        void import('../truck/road').then(({ Haul }) => {
          wait.done();
          if (over) return;
          haul = new Haul(root, load, way.route, cargo, (r) => { carry.trip = { ...r, load, from, to: load.to }; into(load.to); }, () => into(from));
          if (import.meta.env.DEV || location.hostname.includes('staging')) (window as unknown as { __haul?: Haul }).__haul = haul;
          void loadPlace(load.to);
        }, () => { wait.done(); into(from); });
      };
      const g = game;
      if ((carry.trip || carry.start) && save().courier.chosen) void g.warm.then(() => { if (game === g && !over && g.mode === 'menu') g.garage.go(); });
      return game.warm;
    });
  };
  open();
  return () => { over = true; stop(); trail?.dispose(); haul?.dispose(); game?.dispose(); persist(); useSlot('main'); };
}
