// Tezride: share the road between cities. The start page calls mount() and, when the player
// leaves, the function it returns.
import '../styles/controls.css';
import '../styles/tezride.css';
import './strings';
import { App } from './app';

export function mount(root: HTMLElement, exit: () => void): () => void {
  const app = new App(root, exit);
  return () => app.dispose();
}
