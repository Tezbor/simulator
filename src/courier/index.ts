// Fargo Kuryer: a courier's day in a small Tashkent.
import '../styles/controls.css';
import '../styles/courier.css';
import { save } from '../shared/store';
import { FIRST_CARS, MORE_CARS } from '../engine/cars';
import { preload } from '../engine/preload';
import { carById } from './config';
import { Game } from './game';

export function mount(root: HTMLElement, exit: () => void): () => void {
  let game: Game | null = null;
  const stop = preload(root, { cars: [...new Set([carById(save().courier.car).model ?? 'spark', ...FIRST_CARS])], later: MORE_CARS, people: true, trees: true }, () => (game = new Game(root, exit)).warm);
  return () => { stop(); game?.dispose(); };
}
