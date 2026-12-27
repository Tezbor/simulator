// Fargo in the city, with the others or without: a courier's day in the streets of a real city. The story (../story) is the same person.
import '../styles/controls.css';
import '../styles/courier.css';
import '../styles/derby.css';
import { persist, save, useSlot } from '../shared/store';
import { preload } from '../engine/preload';
import { cityNeed } from './need';
import { Game } from './game';
import { arrive } from './online';
import { PLACE_NAME } from './place';
import { t, tr } from '../shared/i18n';

export function mount(root: HTMLElement, exit: () => void): () => void {
  let game: Game | null = null;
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
      game.travel = (to, room = '') => { save().courier.city = to; persist(); arrive.room = room; game?.dispose(); game = null; open(t('tw.to', tr(PLACE_NAME[to]))); };
      return game.warm;
    });
  };
  open();
  return () => { stop(); game?.dispose(); persist(); useSlot('main'); };
}
