// Where the game's buttons lead. Change them here, nowhere else.
import { getLang } from './i18n';

function fargo(path: string): string {
  const l = getLang();
  return 'https://fargo.uz/' + (l === 'en' ? '' : l + '/') + path;
}

export const links = {
  /** "Become a Fargo courier". fargo.uz has no page for Flex couriers yet, so this opens Careers. */
  courier: () => fargo('careers'),
  /** "Open a Depo+ point". */
  openPoint: () => fargo('open-pickup-point'),
  fargo: () => fargo(''),
  telegram: () => 'https://t.me/fargouz',
  /** Where the players talk with each other. */
  group: () => 'https://t.me/TezborSim',
  /** Videos of the game. */
  youtube: () => 'https://www.youtube.com/@tezborsimulyatoruz',
  instagram: () => 'https://www.instagram.com/tezbor.simulator/',
  tezbor: () => 'https://tezbor.uz',
  /** Tezride's site: Uzbek at the root, /ru and /en beside it. */
  tezride: () => 'https://tezride.uz/' + (getLang() === 'uz' ? '' : getLang()),
  /** The public address of the game, used in share texts. */
  game: () => 'https://simulator.tezbor.uz',
};

export function openLink(url: string): void {
  window.open(url, '_blank', 'noopener');
}
