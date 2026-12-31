// Bringing friends: a link with the player's own mark, a present for sharing it once a day, and a bigger one for every
// friend who hands over his first parcel. The server counts who came by whose link (server/src/friends.ts).
import { btn, h, svg } from './dom';
import { addTable, num, som, t } from './i18n';
import { sfx } from './audio';
import { LIVE, keepMine, mine, news, onCrowd, tell } from './count';
import { links, openLink } from './links';
import { earn } from './store';
import { ICON, share, sheet, toast } from './ui';

export const SHARED = 1_000_000, FRIEND = 10_000_000;

addTable({
  'fr.title': ['Do‘st chaqiring, pul oling', 'Зовите друзей и получайте деньги', 'Bring friends, get money'],
  'fr.text': ['Havolani ulashing: kuniga {0}. Do‘stingiz birinchi posilkasini yetkazsa: yana {1}.', 'Поделитесь ссылкой: {0} в день. Друг доставит первую посылку: ещё {1}.', 'Share your link: {0} a day. When a friend delivers his first parcel: {1} more.'],
  'fr.go': ['Havolani ulashish', 'Поделиться ссылкой', 'Share the link'],
  'fr.count': ['Keldi: {0} · Posilka yetkazdi: {1}', 'Пришли: {0} · Доставили посылку: {1}', 'Came: {0} · Delivered a parcel: {1}'],
  'fr.msg': ['Toshkentda Fargo kuryeri bo‘lib o‘ynayapman. Kel, birga haydaymiz!', 'Играю за курьера Fargo в Ташкенте. Заходи, покатаемся вместе!', 'I am playing a Fargo courier in Tashkent. Come and drive with me!'],
  'fr.paid': ['Ulashganingiz uchun +{0}', 'За то, что поделились: +{0}', 'For sharing: +{0}'],
  'fr.friend': ['Do‘stingiz birinchi posilkasini yetkazdi! Sizga +{0}', 'Ваш друг доставил первую посылку! Вам +{0}', 'Your friend has delivered his first parcel! You get +{0}'],
  'fr.friends': ['{0} ta do‘stingiz posilka yetkazdi! Sizga +{1}', 'Друзей доставили посылку: {0}! Вам +{1}', '{0} of your friends have delivered a parcel! You get +{1}'],
  'fr.tg': ['Telegram guruhimiz: @TezborSim', 'Наша группа в Telegram: @TezborSim', 'Our Telegram group: @TezborSim'],
});

/** The player's own link; `path` is what follows, for example the code of a city. */
export const myLink = (path = ''): string => { const r = mine().ref; return links.game() + '/' + (r ? '?d=' + r : '') + path; };

/** Money from outside the game: a game that is running shows it in its own way. */
let purse: (n: number) => void = earn;
export function onGift(f: (n: number) => void): () => void { purse = f; return () => { if (purse === f) purse = earn; }; }
export function gift(n: number, say: string): void { purse(n); sfx.coin(); toast(say, 'good', 5200); }

/** He has sent the link to somebody. */
export function shared(): void {
  const m = mine(), today = new Date().toLocaleDateString('en-CA'), first = m.day !== today;
  keepMine({ h: (m.h ?? 0) + 1, day: today });
  tell();
  if (first) gift(SHARED, t('fr.paid', som(SHARED)));
}
export async function invite(text = t('fr.msg'), path = ''): Promise<void> { if (await share(text, myLink(path))) shared(); }

/** Friends who have delivered since he was thanked last. */
export function startFriends(): void {
  if (!LIVE) return;
  onCrowd(() => {
    const n = news.done - (mine().paid ?? 0);
    if (n <= 0) return;
    keepMine({ paid: news.done });
    gift(n * FRIEND, n === 1 ? t('fr.friend', som(FRIEND)) : t('fr.friends', num(n), som(n * FRIEND)));
  });
}

const TG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.900 4.300 18.800 19c-.2 1-.9 1.300-1.700.8l-4.700-3.500-2.300 2.200c-.3.300-.5.500-1 .5l.3-4.800 8.800-7.900c.4-.3-.1-.5-.6-.2L6.700 12.900 2 11.500c-1-.3-1-1 .2-1.500l18.300-7c.9-.3 1.600.2 1.400 1.300z"/></svg>';
export const groupLink = (): HTMLElement => h('button', { type: 'button', class: 'don-link tg-link', onclick: () => { sfx.tap(); openLink(links.group()); } }, svg(TG), t('fr.tg'));

export function friendsCard(): HTMLElement | string {
  if (!LIVE) return '';
  const count = h('small', { hidden: true });
  const show = (): void => { count.hidden = !news.came; count.textContent = t('fr.count', num(news.came), num(news.done)); };
  show();
  let shown = false;
  const box = h('section', { class: 'fr-card' }, h('h3', null, t('fr.title')), h('p', null, t('fr.text', som(SHARED), som(FRIEND))), btn([svg(ICON.share), t('fr.go')], () => { sfx.tap(); void invite(); }, 'btn btn-go btn-block'), count, groupLink());
  const off = onCrowd(() => { if (!box.isConnected && shown) off(); else { shown = shown || box.isConnected; show(); } });
  return box;
}
export const openFriends = (): void => { sfx.tap(); const c = friendsCard(); if (c) sheet([c], { title: '', dismissable: true }); };
