// Fargo alone: the courier game and the shop game told as one life. Purse, cars and home are those of the city (../courier).
import '../courier/strings';
import '../depo/strings';
import '../depo/marketStrings';
import '../styles/controls.css';
import '../styles/courier.css';
import '../styles/depo.css';
import { persist, useSlot } from '../shared/store';
import { Story } from './director';

export function mount(root: HTMLElement, exit: () => void): () => void {
  useSlot('story');
  const s = new Story(root, exit);
  if (import.meta.env.DEV) (window as unknown as { __st: Story }).__st = s;
  void s.run();
  return () => { s.dispose(); persist(); useSlot('main'); };
}
