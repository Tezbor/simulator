// simulator.tezbor.uz: the start page, three games and one story, all in the browser.
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/montserrat/index.css';
import '@fontsource-variable/montserrat/wght-italic.css';
import './styles/base.css';
import './styles/hub.css';
import './shared/strings';
import { clear, h } from './shared/dom';
import { detectLang, onLang, setLang, t } from './shared/i18n';
import { loadSave, persist, save } from './shared/store';
import { stopEngine, stopSiren, unlockAudio } from './shared/audio';
import { mountHub } from './hub/hub';
import { origin, playing } from './shared/count';
import { startCloud } from './shared/cloud';
import { startFriends } from './shared/friends';
import { startPurse } from './shared/purse';
import { openChat } from './shared/chat';
import { invited, openClub } from './shared/club';
import { keepSize } from './shared/nozoom';
import { keepFresh, onTheWay } from './shared/fresh';

type Unmount = () => void;
type Route = 'hub' | 'kuryer' | 'depo' | 'tezride' | 'story' | 'fura';

const app = document.getElementById('app')!;
let unmount: Unmount | null = null;
let current: Route | null = null;
let token = 0;

function routeFromHash(): Route {
  const p = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  return p === 'kuryer' || p === 'depo' || p === 'tezride' || p === 'story' || p === 'fura' ? p : 'hub';
}

export function go(route: Route): void {
  const target = route === 'hub' ? '#/' : '#/' + route;
  if (location.hash === target) void render();
  else location.hash = target;
}

async function render(): Promise<void> {
  const route = routeFromHash();
  const my = ++token;
  try {
    unmount?.();
  } catch (e) {
    console.error(e);
  }
  unmount = null;
  if (onTheWay()) return;
  stopEngine();
  stopSiren();
  clear(app);
  current = route;
  document.body.dataset.route = route;
  window.scrollTo(0, 0);
  playing(route === 'kuryer' || route === 'fura' ? 'courier' : route);

  if (route === 'hub') {
    unmount = mountHub(app, go);
    // where the admin of the chat signs in, and a link straight to the chat
    const page = /^#\/(admin|chat)\b/.exec(location.hash)?.[1], see = invited();
    // a friend's link, or one into a group
    if (see) openClub(undefined, see.r ? 'friends' : 'group', see);
    if (page) { history.replaceState(null, '', location.pathname + '#/'); openChat(undefined, page === 'admin'); }
    return;
  }
  app.appendChild(h('div', { class: 'boot' }, h('div', { class: 'boot-spin' }), h('p', null, t('ui.loading'))));
  try {
    const mod = route === 'kuryer' ? await import('./courier/index') : route === 'depo' ? await import('./depo/index') : route === 'story' ? await import('./story/index') : route === 'fura' ? await import('./truck/index') : await import('./tezride/index');
    if (my !== token) return; // the player already went somewhere else
    clear(app);
    unmount = mod.mount(app, () => go('hub'));
  } catch (e) {
    console.error(e);
    if (my !== token) return;
    clear(app);
    app.appendChild(
      h('div', { class: 'boot' }, h('p', null, 'Xatolik yuz berdi. Sahifani yangilang.'), h('a', { href: '#/', class: 'btn' }, t('ui.menu'))),
    );
  }
}

const s = loadSave();
setLang(detectLang(s.lang));
persist();

origin();
startFriends();
startPurse();
startCloud(() => current === 'hub' || current === null);

keepSize();
keepFresh();
window.addEventListener('hashchange', () => void render());
onLang(() => {
  document.title = 'Tezbor ' + t('hub.brand') + ' · Fargo Kuryer · Depo+ · Tezride';
  if (current === 'hub') void render();
});
// Browsers allow sound only after the first tap.
window.addEventListener('pointerdown', () => unlockAudio(), { once: true });
// A phone that goes to sleep or changes tab should not keep an engine humming.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopSiren();
  }
});
document.title = 'Tezbor ' + t('hub.brand') + ' · Fargo Kuryer · Depo+ · Tezride';
void render();
