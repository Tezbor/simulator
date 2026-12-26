// Fargo in the city, with the others or without: a courier's day in a small Tashkent. The story (../story) is the same person.
import '../styles/controls.css';
import '../styles/courier.css';
import '../styles/derby.css';
import { persist, save, useSlot } from '../shared/store';
import { preload } from '../engine/preload';
import { cityNeed } from './need';
import { Game } from './game';

export function mount(root: HTMLElement, exit: () => void): () => void {
  let game: Game | null = null;
  useSlot('story');
  const s = save().courier;
  // whoever has worked or bought a car in the story is not asked for his first one
  if (s.shifts || s.cars.length > 1) s.chosen = true;
  // and who begins here has heard nothing about how the mark got on his car
  if (!s.shifts) s.sticker = true;
  const stop = preload(root, cityNeed(s.car), () => (game = new Game(root, exit)).warm);
  return () => { stop(); game?.dispose(); persist(); useSlot('main'); };
}
