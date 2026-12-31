// The start page: Fargo, which first asks with whom to play, and two more games.
import { donateLink } from '../shared/donate';
import { code, openCloud } from '../shared/cloud';
import { friendsCard } from '../shared/friends';
import { chatButton, openChat } from '../shared/chat';
import { clubButton, openClub } from '../shared/club';
import { showNews } from '../shared/news';
import { LIVE, inTown, onCrowd } from '../shared/count';
import { btn, h, svg } from '../shared/dom';
import { som, t, num } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { askReset, setupButton } from '../shared/setup';
import { FARGO, ICON, depoLogo, fargoLogo, langButton, soundButton } from '../shared/ui';
import { links, openLink } from '../shared/links';
import { doorway } from '../shared/doorway';
import { sfx, unlockAudio } from '../shared/audio';
import { packPicture } from '../shared/asset';

type GameRoute = 'story' | 'kuryer' | 'depo' | 'tezride';
type Go = (route: 'hub' | GameRoute) => void;

// A small Tashkent evening: the TV tower, a dome, tower blocks, a road and a courier's car.
const ART_COURIER = `
<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2a1a3a"/><stop offset=".55" stop-color="#b8433a"/><stop offset="1" stop-color="#f6a04d"/>
    </linearGradient>
    <linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3531"/><stop offset="1" stop-color="#1c1917"/></linearGradient>
  </defs>
  <rect width="400" height="220" fill="url(#sky)"/>
  <circle cx="300" cy="118" r="34" fill="#ffd27a" opacity=".9"/>
  <g fill="#1d1420" opacity=".92">
    <rect x="0" y="96" width="34" height="70"/><rect x="38" y="78" width="26" height="88"/><rect x="68" y="104" width="40" height="62"/>
    <path d="M118 166V60l3-34 3 34v106z"/><rect x="112" y="72" width="18" height="9" rx="3"/><path d="M106 166l12-70h6l12 70z" opacity=".7"/>
    <rect x="146" y="92" width="30" height="74"/><rect x="180" y="110" width="44" height="56"/>
    <path d="M232 166v-22a26 26 0 0 1 52 0v22z"/><rect x="255" y="108" width="6" height="14"/>
    <rect x="292" y="84" width="24" height="82"/><rect x="320" y="64" width="28" height="102"/><rect x="352" y="98" width="48" height="68"/>
  </g>
  <g fill="#ffd27a" opacity=".75">
    <rect x="44" y="88" width="4" height="5"/><rect x="54" y="100" width="4" height="5"/><rect x="152" y="102" width="4" height="5"/><rect x="164" y="118" width="4" height="5"/>
    <rect x="326" y="76" width="4" height="5"/><rect x="336" y="92" width="4" height="5"/><rect x="326" y="110" width="4" height="5"/><rect x="298" y="98" width="4" height="5"/>
    <rect x="362" y="110" width="4" height="5"/><rect x="380" y="124" width="4" height="5"/><rect x="12" y="110" width="4" height="5"/>
  </g>
  <rect y="162" width="400" height="58" fill="url(#road)"/>
  <g fill="#f8f4ee" opacity=".8"><rect x="20" y="189" width="46" height="4"/><rect x="110" y="189" width="46" height="4"/><rect x="200" y="189" width="46" height="4"/><rect x="290" y="189" width="46" height="4"/><rect x="380" y="189" width="46" height="4"/></g>
  <g transform="translate(150 140)">
    <ellipse cx="62" cy="50" rx="66" ry="6" fill="#000" opacity=".35"/>
    <path d="M6 40c-4 0-6-3-6-7l2-10c1-4 4-6 8-7l20-3 14-11c3-2 6-2 9-2h30c5 0 9 1 12 4l11 10 14 3c6 1 10 5 10 11v6c0 4-2 6-6 6z" fill="#f8f4ee"/>
    <path d="M36 14 47 5c2-1 3-1 5-1h13v11zM69 4h14c4 0 6 1 8 3l8 8H69z" fill="#253041"/>
    <path d="M2 28h122v6H2z" fill="#ed1f2b"/>
    <circle cx="30" cy="42" r="10" fill="#17130f"/><circle cx="30" cy="42" r="4.5" fill="#b5ada3"/>
    <circle cx="98" cy="42" r="10" fill="#17130f"/><circle cx="98" cy="42" r="4.5" fill="#b5ada3"/>
    <rect x="118" y="20" width="6" height="5" rx="2" fill="#ffd27a"/>
    <g transform="translate(52 -16)"><rect width="26" height="14" rx="2" fill="#ed1f2b"/><path d="M4 4h18M4 8h12" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>
  </g>
</svg>`;

/** The marks on drawn parcels, on their light field. */
const fargoMark = (x: number, y: number, w: number): string => `<rect x="${x - 1}" y="${y - 1.2}" width="${w + 2}" height="${(w * 15.4) / 95 + 2.4}" rx="1" fill="#fffdf7"/><g transform="translate(${x} ${y}) scale(${w / 95})"><path fill="#282a2d" fill-rule="evenodd" d="${FARGO.ink}${FARGO.word}"/><path fill="#e52a2f" d="${FARGO.red}"/></g>`;
const depoMark = (x: number, y: number, w: number): string => `<rect x="${x - 1}" y="${y - 1}" width="${w + 2}" height="${(w * 128) / 426 + 2}" rx="1" fill="#fffdf7"/><image href="./brand/depo-plus-logo.svg" x="${x}" y="${y}" width="${w}" height="${(w * 128) / 426}"/>`;

// A Depo+ counter: shelves with parcels, the till, a parcel coming over the counter.
const ART_DEPO = `
<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="220" fill="#2a2420"/>
  <rect y="150" width="400" height="70" fill="#1c1c1c"/>
  <g>
    <rect x="18" y="22" width="238" height="6" rx="2" fill="#6b6560"/><rect x="18" y="70" width="238" height="6" rx="2" fill="#6b6560"/><rect x="18" y="118" width="238" height="6" rx="2" fill="#6b6560"/>
    <rect x="18" y="22" width="5" height="128" fill="#6b6560"/><rect x="251" y="22" width="5" height="128" fill="#6b6560"/><rect x="134" y="22" width="5" height="128" fill="#6b6560"/>
  </g>
  <g>
    <rect x="30" y="36" width="34" height="34" rx="3" fill="#c99a5b"/><path d="M30 50h34M47 36v34" stroke="#a87b3f" stroke-width="2"/>
    <rect x="70" y="46" width="26" height="24" rx="3" fill="#d9ad72"/><rect x="100" y="52" width="26" height="18" rx="3" fill="#c99a5b"/>
    <rect x="146" y="40" width="46" height="30" rx="3" fill="#d9ad72"/><path d="M146 52h46" stroke="#a87b3f" stroke-width="2"/>
    <rect x="198" y="50" width="22" height="20" rx="3" fill="#ff6501"/><rect x="224" y="44" width="22" height="26" rx="3" fill="#c99a5b"/>
    <rect x="28" y="92" width="44" height="26" rx="3" fill="#d9ad72"/><rect x="78" y="86" width="24" height="32" rx="3" fill="#c99a5b"/><rect x="106" y="98" width="22" height="20" rx="3" fill="#ff6501"/>
    <rect x="146" y="94" width="30" height="24" rx="3" fill="#c99a5b"/><rect x="182" y="84" width="34" height="34" rx="3" fill="#d9ad72"/><path d="M182 100h34M199 84v34" stroke="#a87b3f" stroke-width="2"/>
    <rect x="222" y="100" width="24" height="18" rx="3" fill="#c99a5b"/>
    ${[[34, 54, 26], [73, 54, 20], [103, 58, 20], [152, 50, 34], [200, 57, 18], [226, 54, 18], [34, 101, 32], [80, 99, 20], [108, 105, 18], [150, 103, 22], [185, 98, 28], [224, 106, 20]].map(([x, y, w]) => depoMark(x, y, w)).join('')}
  </g>
  <g fill="#fff" font-family="Montserrat, sans-serif" font-weight="800" font-size="9"><text x="34" y="20">A1</text><text x="148" y="20">A2</text><text x="34" y="68" opacity="0">.</text></g>
  <rect x="0" y="150" width="400" height="12" fill="#ff6501"/>
  <g transform="translate(286 62)">
    <rect x="0" y="0" width="92" height="64" rx="10" fill="#fff"/>
    <g fill="#1c1c1c"><rect x="12" y="12" width="14" height="14"/><rect x="30" y="12" width="6" height="6"/><rect x="40" y="12" width="14" height="14"/><rect x="12" y="30" width="6" height="6"/><rect x="22" y="30" width="10" height="10"/><rect x="36" y="32" width="6" height="6"/><rect x="46" y="30" width="8" height="8"/><rect x="12" y="42" width="14" height="10"/><rect x="30" y="44" width="8" height="8"/><rect x="42" y="42" width="12" height="10"/></g>
    <text x="62" y="30" font-family="Montserrat, sans-serif" font-weight="800" font-size="13" fill="#ff6501">48</text>
    <text x="62" y="46" font-family="Montserrat, sans-serif" font-weight="800" font-size="13" fill="#ff6501">21</text>
  </g>
  <g transform="translate(300 132)"><rect width="64" height="44" rx="4" fill="#d9ad72"/><path d="M32 0v44" stroke="#ff6501" stroke-width="5"/>${depoMark(9, 11, 46)}<rect x="40" y="31" width="18" height="9" rx="1.5" fill="#fff"/></g>
</svg>`;

// The road over the pass: mountains, a winding road, one car with good company inside.
const ART_TEZRIDE = `
<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="tzsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c73fe"/><stop offset=".7" stop-color="#8cc4ff"/><stop offset="1" stop-color="#e6f3ff"/></linearGradient>
  </defs>
  <rect width="400" height="220" fill="url(#tzsky)"/>
  <circle cx="318" cy="52" r="24" fill="#fbab0e"/>
  <g fill="#fff" opacity=".9"><ellipse cx="80" cy="46" rx="34" ry="9"/><ellipse cx="104" cy="38" rx="22" ry="8"/><ellipse cx="236" cy="70" rx="26" ry="7"/></g>
  <path d="M0 150 70 78l38 34 46-58 58 62 44-40 62 52 82-56v148H0z" fill="#5d7fb0"/>
  <path d="M154 54l-17 22 12-5 8 9 9-10 10 4zM70 78 56 92l10-3 7 7 8-9 6 2zM256 76l-13 12 10-2 6 6 7-8 8 3z" fill="#fff"/>
  <path d="M0 168c60-30 120-30 190-10s150 14 210-18v80H0z" fill="#5aa469"/>
  <path d="M0 190c70-24 150-20 220-4s120 6 180-20v54H0z" fill="#3f8a52"/>
  <path d="M-10 214C80 150 170 196 240 172S340 110 410 120" fill="none" stroke="#39404a" stroke-width="26" stroke-linecap="round"/>
  <path d="M-10 214C80 150 170 196 240 172S340 110 410 120" fill="none" stroke="#fff" stroke-width="2.4" stroke-dasharray="12 12" opacity=".85"/>
  <g transform="translate(142 148) rotate(-4)">
    <ellipse cx="46" cy="38" rx="50" ry="5" fill="#000" opacity=".25"/>
    <path d="M4 30c-3 0-4-2-4-5l1-8c1-3 3-5 6-5l15-2 11-8c2-2 5-2 7-2h22c4 0 7 1 9 3l8 7 11 2c4 1 7 4 7 8v5c0 3-1 5-4 5z" fill="#fff"/>
    <path d="M27 10l8-6c1-1 2-1 4-1h9v8zM52 3h10c3 0 5 1 6 2l6 6H52z" fill="#12335e"/>
    <g fill="#fbab0e"><circle cx="38" cy="8" r="2.6"/><circle cx="58" cy="7.4" r="2.6"/><circle cx="66" cy="8" r="2.6"/></g>
    <circle cx="23" cy="32" r="7.5" fill="#17130f"/><circle cx="23" cy="32" r="3.2" fill="#b5ada3"/>
    <circle cx="73" cy="32" r="7.5" fill="#17130f"/><circle cx="73" cy="32" r="3.2" fill="#b5ada3"/>
  </g>
  <g transform="translate(316 96)"><path d="M12.6 0C5.6 0 0 5.7 0 12.7 0 22.3 12.6 36 12.6 36s12.6-13.7 12.6-23.3C25.2 5.7 19.5 0 12.6 0z" fill="#0c73fe" stroke="#fff" stroke-width="2"/><circle cx="12.6" cy="12.6" r="6.4" fill="#fff"/></g>
</svg>`;

const SOCIAL: [string, string, () => string, string][] = [
  ['yt', 'YouTube', links.youtube, '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.500 5h15A2.500 2.500 0 0 1 22 7.500v9a2.500 2.500 0 0 1-2.500 2.500h-15A2.500 2.500 0 0 1 2 16.500v-9A2.500 2.500 0 0 1 4.500 5Zm5.500 3.800v6.400l5.600-3.200Z"/></svg>'],
  ['ig', 'Instagram', links.instagram, '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3.500" y="3.500" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="16.900" cy="7.100" r=".7" fill="currentColor"/></svg>'],
  ['tg', 'Telegram', links.group, '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.900 4.300 18.800 19c-.2 1-.9 1.300-1.700.8l-4.700-3.500-2.300 2.200c-.3.300-.5.500-1 .5l.3-4.800 8.800-7.900c.4-.3-.1-.5-.6-.2L6.700 12.900 2 11.400c-1-.3-1-1 .2-1.500L20.600 2.800c.8-.3 1.600.2 1.300 1.500Z"/></svg>'],
];
/** Where to see more of the game, and where its players talk. */
const social = (): HTMLElement => h('section', { class: 'hub-social' }, h('h3', null, t('hub.social')), h('div', null, SOCIAL.map(([k, name, to, icon]) => h('a', { class: 'hub-soc hub-soc-' + k, href: to(), target: '_blank', rel: 'noopener' }, svg(icon), name))));

export function mountHub(root: HTMLElement, go: Go): () => void {
  const s = save();

  // a picture out of the game itself, if the pack is there; the drawing stays under it
  const withPicture = (el: HTMLElement, kind: string): HTMLElement => { el.append(packPicture(`hub/${kind}.webp`, 'hub-photo')); return el; };
  const play = (route: GameRoute) => {
    unlockAudio();
    sfx.ok();
    go(route);
  };

  const card = (
    kind: 'depo' | 'tezride',
    logo: HTMLElement,
    art: string,
    title: string,
    pitch: string,
    tags: string[],
    best: string | null,
    route: GameRoute,
  ) =>
    h(
      'article',
      { class: 'hub-card hub-card-' + kind, onclick: () => play(route) },
      withPicture(h('div', { class: 'hub-art', html: art }), kind),
      h(
        'div',
        { class: 'hub-card-body' },
        h('div', { class: 'row-between' }, logo, best ? h('span', { class: 'pill hub-best' }, best) : h('span', { class: 'pill hub-new' }, t('hub.new'))),
        h('h2', null, title),
        h('p', { class: 'hub-pitch' }, pitch),
        h('div', { class: 'hub-tags' }, tags.map((x) => h('span', { class: 'pill' }, x))),
        btn([svg(ICON.play), t('ui.play')], (e) => {
          e.stopPropagation();
          play(route);
        }, 'btn btn-primary btn-lg btn-block'),
      ),
    );

  const cta = (title: string, sub: string, url: string, cls: string) =>
    h(
      'a',
      { class: 'hub-cta ' + cls, href: url, target: '_blank', rel: 'noopener' },
      h('div', { class: 'grow' }, h('b', null, title), h('span', null, sub)),
      h('span', { class: 'hub-cta-arrow' }, '→'),
    );

  // ---- Fargo: one game, and before anything else the question with whom ----
  const st = s.story, me = st.courier, begun = !!st.at || me.shifts > 0;
  const many = h('span', { class: 'hub-many', hidden: true }), here = h('small', null, '');
  const off = onCrowd((n) => {
    // one or two would only look lonely
    many.hidden = n < 3; many.textContent = t('hub.now', num(n));
    here.textContent = inTown() < 3 ? t('hub.with.sub') : t('hub.with.now', num(inTown()));
  });
  here.textContent ||= t('hub.with.sub');
  const way = (cls: string, icon: string, name: string, sub: HTMLElement, run: () => void): HTMLElement =>
    h('button', { type: 'button', class: 'hub-way ' + cls, onclick: run }, svg(icon), h('span', null, h('b', null, name), sub), svg(ICON.back, 'ico flip'));
  const fargo = h(
    'article',
    { class: 'hub-card hub-card-fargo' },
    withPicture(h('div', { class: 'hub-art', html: ART_COURIER }), 'courier'),
    h(
      'div',
      { class: 'hub-card-body' },
      h('div', { class: 'fg-head' },
        h('div', { class: 'hub-line' }, many, begun ? h('span', { class: 'pill hub-best' }, t('hub.story.best', st.home.month, som(st.money))) : null),
        h('h1', null, fargoLogo('on-dark'), h('span', null, t('hub.fargo.title'))),
        h('p', { class: 'hub-pitch' }, t('hub.fargo.pitch'))),
      h('h2', null, t('hub.how')),
      LIVE ? way('hub-with', ICON.people, t('hub.with'), here, () => { me.alone = false; persist(); play('kuryer'); }) : way('hub-with', ICON.people, t('hub.free'), h('small', null, t('hub.free.sub')), () => play('kuryer')),
      way('hub-solo', ICON.one, t('hub.solo'), h('small', null, st.at ? t('hub.solo.go', st.home.month) : t('hub.solo.sub')), () => play('story')),
      h('p', { class: 'fg-note' }, t('hub.same')),
      LIVE ? h('button', { type: 'button', class: 'don-link fg-code', onclick: () => openCloud() }, code() ? t('cl.title') + ': ' + code() : t('cl.have')) : '',
    ),
  );

  const page = h(
    'main',
    { class: 'hub' },
    h(
      'header',
      { class: 'hub-top' },
      h('div', { class: 'hub-brand' }, h('b', null, 'Tezbor'), h('span', null, t('hub.brand'))),
      h('div', { class: 'row' }, langButton(), soundButton(), setupButton({ part: null, changed: () => go('hub') })),
    ),
    fargo,
    h('button', { type: 'button', class: 'fg-chat fg-shop', onclick: () => { doorway.shop = true; play('kuryer'); } }, h('span', { class: 'fg-goods' }, '🚗 🏡 🎨 🚀'), h('b', null, t('hub.shop'))),
    LIVE ? h('div', { class: 'fg-two' }, clubButton('fg-chat fg-club', () => openClub(), true), chatButton('fg-chat', () => openChat())) : '',
    friendsCard(),
    h('h3', { class: 'hub-more' }, t('hub.more')),
    h(
      'section',
      { class: 'hub-cards' },
      card(
        'depo',
        depoLogo(true),
        ART_DEPO,
        t('hub.depo.title'),
        t('hub.depo.pitch'),
        [t('hub.depo.tag1'), t('hub.depo.tag2'), t('hub.depo.tag3')],
        s.depo.market.best > 0 ? t('hub.depo.best', som(s.depo.market.best)) : null,
        'depo',
      ),
      card(
        'tezride',
        h('img', { class: 'logo-tezride', src: './brand/tezride-logo-on-dark.svg', alt: 'Tezride' }),
        ART_TEZRIDE,
        t('hub.tezride.title'),
        t('hub.tezride.pitch'),
        [t('hub.tezride.tag1'), t('hub.tezride.tag2'), t('hub.tezride.tag3')],
        s.tezride.trips > 0 ? t('hub.tezride.best', num(s.tezride.trips)) : null,
        'tezride',
      ),
    ),
    social(),
    h(
      'section',
      { class: 'hub-ctas' },
      h('h3', null, t('hub.cta.title')),
      cta(t('hub.cta.courier'), t('hub.cta.courier.sub'), links.courier(), 'hub-cta-fargo'),
      cta(t('hub.cta.point'), t('hub.cta.point.sub'), links.openPoint(), 'hub-cta-depo'),
      cta(t('hub.cta.ride'), t('hub.cta.ride.sub'), links.tezride(), 'hub-cta-tezride'),
    ),
    h(
      'footer',
      { class: 'hub-foot' },
      h('p', null, h('a', { href: links.tezbor(), target: '_blank', rel: 'noopener' }, t('hub.foot.family'))),
      donateLink(),
      h('p', { class: 'small' }, t('hub.foot.note'), LIVE ? ' ' + t('hub.foot.count') : ''),
      btn(t('reset.btn'), () => { sfx.tap(); void askReset(null); }, 'btn hub-reset'),
    ),
  );
  root.appendChild(page);
  void openLink;
  void showNews();
  return () => { off(); page.remove(); };
}
