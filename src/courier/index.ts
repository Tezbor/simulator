// Fargo Kuryer: a courier's day in a small Tashkent.
import '../styles/controls.css';
import '../styles/courier.css';
import { Game } from './game';

export function mount(root: HTMLElement, exit: () => void): () => void {
  const game = new Game(root, exit);
  return () => game.dispose();
}
