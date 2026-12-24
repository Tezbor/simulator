// The passenger's story: two minutes, told in panels. First the taxi stand, loud and unsure;
// then the same road through Tezride. Nobody here is a villain: the driver at the stand has
// fuel to pay for as well.
import { sfx } from '../shared/audio';
import { btn, h, svg } from '../shared/dom';
import { clock, getLang, som, t } from '../shared/i18n';
import { openLink } from '../shared/links';
import { persist, save } from '../shared/store';
import { ICON, langButton, soundButton } from '../shared/ui';
import type { App } from './app';
import { arriveArt, passArt, pickupArt, pitakArt, waitArt } from './art';
import { CITIES, LINKS } from './config';
import { TI, ico, rating1, tzLogo } from './ui';

export type StoryStep = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' | 'end';
const ORDER: StoryStep[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'end'];

export interface StoryState {
  step: StoryStep;
  /** tried to walk past the drivers */
  slip: boolean;
  /** minutes spent at the stand */
  wait: number;
  waits: number;
  trip: number;
  offer: number;
  /** the price agreed on Tezride */
  price: number;
  deal: 'edit' | 'ok' | 'counter';
  chat: 0 | 1 | 2;
  talk: 0 | 1 | 2;
  stars: number;
}

const START = 17 * 60 + 10;
const PITAK_FIRST = 150_000;
const PITAK_PRICE = 170_000;
const STEP = 5_000;

interface StoryTrip {
  driver: string;
  color: string;
  car: string;
  rating: number;
  trips: number;
  time: number;
  price: number;
}

const TRIPS: StoryTrip[] = [
  { driver: 'Sardor', color: '#0c73fe', car: 'Chevrolet Nexia', rating: 4.9, trips: 214, time: 18 * 60 + 15, price: 55_000 },
  { driver: 'Aziz', color: '#12a150', car: 'Chevrolet Cobalt', rating: 4.7, trips: 96, time: 19 * 60 + 30, price: 45_000 },
  { driver: 'Bahodir', color: '#7a5af8', car: 'Chevrolet Gentra', rating: 5.0, trips: 341, time: 18 * 60 + 40, price: 60_000 },
];
// In Russian the drivers' names are written in Cyrillic, like the rest of the story.
const DRIVER_RU: Record<string, string> = { Sardor: 'Сардор', Aziz: 'Азиз', Bahodir: 'Баходир' };
for (const d of TRIPS) {
  const latin = d.driver;
  Object.defineProperty(d, 'driver', { get: () => (getLang() === 'ru' ? DRIVER_RU[latin] ?? latin : latin), enumerable: true });
}

function fresh(): StoryState {
  return { step: 'a', slip: false, wait: 0, waits: 0, trip: 0, offer: 0, price: 0, deal: 'edit', chat: 0, talk: 0, stars: 0 };
}

interface Bubble {
  text: string;
  x: number;
  y: number;
  cls?: string;
  delay?: number;
}

interface Option {
  label: string;
  cls?: string;
  icon?: string;
  act: () => void;
}

export function storyScreen(app: App): HTMLElement {
  if (!app.story) app.story = fresh();
  const st = app.story;
  const trip = (): StoryTrip => TRIPS[st.trip];
  const point = CITIES.toshkent.point;
  let timer = 0;
  app.onLeave(() => window.clearTimeout(timer));

  const go = (step: StoryStep): void => {
    st.step = step;
    sfx.tap();
    app.go('story');
  };
  const again = (): void => app.go('story');

  const panel = (art: string, bubbles: Bubble[] = [], extra: (HTMLElement | null)[] = []): HTMLElement =>
    h(
      'div',
      { class: 'tz-panel' },
      h('div', { class: 'tz-panel-art', html: art }),
      bubbles.map((b) => h('div', { class: 'tz-sb ' + (b.cls ?? ''), style: { left: b.x + '%', top: b.y + '%', animationDelay: (b.delay ?? 0) + 's' } }, b.text)),
      extra,
    );
  const cap = (text: string, cls = ''): HTMLElement => h('p', { class: 'tz-cap ' + cls }, text);
  const meter = (label: string, value: string, frac: number, cls = ''): HTMLElement =>
    h('div', { class: 'tz-st-meter ' + cls }, h('div', null, h('span', null, label), h('b', null, value)), h('i', null, h('b', { style: { width: Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%' } })));
  const waitMeter = (): HTMLElement => meter(t('tz.st.wait'), clock(START + st.wait) + ' · ' + st.wait + '\u00a0' + t('tz.min'), st.wait / 60, 'wait');
  const ava = (d: StoryTrip, cls = ''): HTMLElement => h('span', { class: 'tz-ava ' + cls, style: { background: d.color } }, d.driver[0]);
  const masked = (): HTMLElement => h('div', { class: 'tz-masked' }, ico(TI.shield), h('span', null, t('tz.call.hidden')));
  const phone = (title: string, ...kids: (HTMLElement | null)[]): HTMLElement =>
    h('div', { class: 'tz-phone' }, h('div', { class: 'tz-phone-top' }, tzLogo(false, 'tz-phone-logo'), h('span', null, title)), h('div', { class: 'tz-phone-body' }, kids));

  const content: (HTMLElement | null)[] = [];
  let options: Option[] = [];
  const next = (step: StoryStep, label = t('tz.next')): Option => ({ label, cls: 'btn-primary', icon: TI.arrow, act: () => go(step) });

  switch (st.step) {
    case 'a':
      content.push(
        panel(pitakArt(), [
          { text: t('tz.st.a.sh1'), x: 30, y: 30, cls: 'shout', delay: 0.2 },
          { text: t('tz.st.a.sh2'), x: 63, y: 44, cls: 'shout', delay: 0.9 },
          { text: t('tz.st.a.sh3'), x: 78, y: 22, cls: 'shout', delay: 1.6 },
          { text: t('tz.st.a.sh4'), x: 20, y: 60, cls: 'shout', delay: 2.3 },
        ]),
        cap(t('tz.st.a.cap')),
      );
      options = [
        { label: t('tz.st.a.o1'), cls: 'btn-primary', act: () => { st.slip = false; go('b'); } },
        { label: t('tz.st.a.o2'), act: () => { st.slip = true; go('b'); } },
      ];
      break;

    case 'b':
      content.push(panel(pitakArt(), [{ text: t('tz.st.b.say'), x: 50, y: 34, cls: 'shout big', delay: 0.2 }]), cap(t(st.slip ? 'tz.st.b.cap2' : 'tz.st.b.cap1')));
      options = [{ label: t('tz.st.b.o1'), cls: 'btn-primary', act: () => { st.wait = 10; go('c'); } }];
      break;

    case 'c': {
      const price = h('b', null, som(PITAK_FIRST));
      const box = h('div', { class: 'tz-st-meter price' }, h('div', null, h('span', null, t('tz.st.price')), price));
      timer = window.setTimeout(() => {
        price.textContent = som(PITAK_PRICE);
        box.classList.add('bump');
        sfx.raise();
      }, 1400);
      content.push(panel(pitakArt(), [{ text: t('tz.st.c.say'), x: 50, y: 34, cls: 'shout big', delay: 0.2 }]), box, cap(t('tz.st.c.cap')));
      options = [{ label: t('tz.st.c.o1'), cls: 'btn-primary', act: () => go('d') }];
      break;
    }

    case 'd': {
      const say = st.waits === 0 ? 'tz.st.d.say1' : st.waits === 1 ? 'tz.st.d.say2' : 'tz.st.d.say3';
      const bubble = h('div', { class: 'tz-sb shout big', style: { left: '50%', top: '22%', animationDelay: '0.2s' } }, t(say));
      content.push(panel(waitArt(), [], [bubble]), waitMeter(), meter(t('tz.st.price'), som(PITAK_PRICE), 1, 'price'), cap(t('tz.st.d.cap')));
      const leave: Option = {
        label: t('tz.st.d.o2'),
        cls: st.waits ? 'btn-primary' : 'tz-btn-soft',
        icon: TI.arrow,
        act: () => {
          // parting on good terms
          bubble.textContent = t('tz.st.d.leave');
          bubble.classList.remove('shout');
          sfx.ok();
          for (const b of foot.querySelectorAll('button')) b.disabled = true;
          timer = window.setTimeout(() => go('e'), 1700);
        },
      };
      const stay: Option = {
        label: t('tz.st.d.o1'),
        act: () => {
          st.wait += 15;
          st.waits++;
          sfx.tick();
          again();
        },
      };
      options = st.waits < 3 ? [stay, leave] : [leave];
      break;
    }

    case 'e':
      content.push(
        cap(t('tz.st.e.cap')),
        phone(
          t('tz.st.e.list'),
          ...TRIPS.map((d, i) =>
            h(
              'article',
              { class: 'tz-trip', dataset: { trip: String(i) } },
              h(
                'div',
                { class: 'tz-req-head' },
                ava(d),
                h('div', { class: 'grow' }, h('b', null, d.driver), h('small', null, d.car)),
                h('span', { class: 'tz-rate' }, ico(TI.star, 'ico tz-star on'), rating1(d.rating), h('small', null, t('tz.st.e.trips', d.trips))),
              ),
              h(
                'div',
                { class: 'tz-trip-row' },
                h('span', { class: 'tz-chip' }, ico(TI.clock), clock(d.time)),
                h('span', { class: 'tz-chip' }, ico(TI.seat), t('tz.st.e.seats3')),
                h('span', { class: 'tz-chip' }, ico(TI.pin), t('tz.st.e.point', point)),
              ),
              h(
                'div',
                { class: 'tz-trip-foot' },
                h('b', { class: 'tz-price-num' }, som(d.price)),
                btn(t('tz.st.e.book'), () => {
                  st.trip = i;
                  st.offer = d.price - STEP * 2;
                  st.deal = 'edit';
                  go('f');
                }, 'btn btn-primary'),
              ),
            ),
          ),
        ),
      );
      break;

    case 'f': {
      const d = trip();
      const fair = d.price - STEP;
      const num = h('b', { class: 'tz-price-num' }, som(st.offer));
      const move = (dir: number): void => {
        st.offer = Math.max(d.price - STEP * 5, Math.min(d.price, st.offer + dir * STEP));
        num.textContent = som(st.offer);
        sfx.tick();
      };
      const head = h('div', { class: 'tz-req-head' }, ava(d), h('div', { class: 'grow' }, h('b', null, d.driver), h('small', null, t('tz.st.f.min', som(d.price)))), h('span', { class: 'tz-rate' }, ico(TI.star, 'ico tz-star on'), rating1(d.rating)));
      if (st.deal === 'edit') {
        content.push(
          cap(t('tz.st.f.cap')),
          phone(
            t('tz.req.haggle'),
            head,
            h('div', { class: 'tz-neg-mine' }, h('span', null, t('tz.st.f.offer')), h('div', { class: 'tz-stepper' }, btn(ico(TI.minus), () => move(-1), 'tz-step', { 'aria-label': '−' }), num, btn(ico(TI.plus), () => move(1), 'tz-step', { 'aria-label': '+' }))),
          ),
        );
        options = [
          {
            label: t('tz.st.f.send'),
            cls: 'btn-primary',
            act: () => {
              if (st.offer >= fair) {
                st.price = st.offer;
                st.deal = 'ok';
                sfx.ok();
              } else {
                st.price = fair;
                st.deal = 'counter';
                sfx.offer();
              }
              again();
            },
          },
        ];
      } else if (st.deal === 'counter') {
        content.push(
          cap(t('tz.st.f.cap')),
          phone(t('tz.req.haggle'), head, h('div', { class: 'tz-msg tz-msg-me' }, t('tz.neg.me', som(st.offer))), h('div', { class: 'tz-msg tz-msg-them' }, t('tz.st.f.counter', som(st.price)))),
        );
        options = [{ label: t('tz.st.f.agree'), cls: 'btn-primary', act: () => { st.deal = 'ok'; sfx.ok(); again(); } }];
      } else {
        content.push(
          phone(t('tz.req.haggle'), head, h('div', { class: 'tz-msg tz-msg-sys' }, t('tz.st.f.ok', som(st.price))), h('div', { class: 'tz-deal' }, h('span', null, t('tz.setup.pitak', som(PITAK_PRICE))), h('b', null, '−' + som(PITAK_PRICE - st.price)))),
        );
        options = [next('g')];
      }
      break;
    }

    case 'g': {
      const d = trip();
      const lines: HTMLElement[] = [h('div', { class: 'tz-msg tz-msg-them' }, t('tz.st.g.d1'))];
      if (st.chat === 1) {
        lines.push(h('div', { class: 'tz-msg tz-msg-me' }, t('tz.st.g.me')), h('div', { class: 'tz-msg tz-msg-them' }, t('tz.st.g.d2', clock(d.time), d.car)));
      } else if (st.chat === 2) {
        lines.push(h('div', { class: 'tz-callbox' }, ico(TI.phone), h('div', null, h('b', null, t('tz.call.via')), masked()), h('p', null, t('tz.st.g.call'))));
      }
      content.push(phone(t('tz.st.g.title'), h('div', { class: 'tz-req-head' }, ava(d), h('div', { class: 'grow' }, h('b', null, d.driver), h('small', null, d.car)), masked()), h('div', { class: 'tz-chat' }, lines)));
      if (st.chat === 0) {
        options = [
          { label: t('tz.st.g.o1'), cls: 'btn-primary', icon: TI.chat, act: () => { st.chat = 1; sfx.ok(); again(); } },
          { label: t('tz.st.g.o2'), icon: TI.phone, act: () => { st.chat = 2; sfx.ring(); again(); } },
        ];
      } else {
        content.push(cap(t('tz.st.g.cap'), 'good'));
        options = [next('h')];
      }
      break;
    }

    case 'h':
      content.push(panel(pickupArt(), [{ text: t('tz.st.h.say'), x: 73, y: 57, delay: 0.3 }]), cap(t('tz.st.h.cap', clock(trip().time))));
      options = [next('i')];
      break;

    case 'i':
      content.push(panel(passArt()), cap(t('tz.st.i.cap')));
      if (st.talk === 0) {
        options = [
          { label: t('tz.st.i.o1'), cls: 'btn-primary', act: () => { st.talk = 1; sfx.ok(); again(); } },
          { label: t('tz.st.i.o2'), act: () => { st.talk = 2; sfx.ok(); again(); } },
        ];
      } else {
        content.push(cap(t(st.talk === 1 ? 'tz.st.i.r1' : 'tz.st.i.r2'), 'good'));
        options = [next('j')];
      }
      break;

    case 'j': {
      const row = h('div', { class: 'tz-rate-row' });
      for (let i = 1; i <= 5; i++) {
        row.appendChild(
          btn(svg(TI.star, 'ico tz-star' + (i <= st.stars ? ' on' : '')), () => {
            st.stars = i;
            sfx.coin();
            again();
          }, 'tz-rate-star', { 'aria-label': String(i) }),
        );
      }
      content.push(panel(arriveArt()), cap(t('tz.st.j.cap')), h('div', { class: 'tz-card tz-rate-card' }, h('div', { class: 'tz-req-head' }, ava(trip()), h('div', { class: 'grow' }, h('b', null, trip().driver), h('small', null, trip().car))), row, h('p', { class: 'tz-note' + (st.stars ? ' good' : '') }, st.stars ? t('tz.st.j.thanks') : t('tz.st.j.tap'))));
      if (st.stars) options = [next('end', t('tz.st.j.done'))];
      break;
    }

    default: {
      const sv = save().tezride;
      if (!sv.storyDone) {
        sv.storyDone = true;
        persist();
        sfx.fanfare();
      }
      const row = (label: string, a: (string | HTMLElement)[], b: (string | HTMLElement)[]): HTMLElement => h('div', { class: 'tz-cmp-row' }, h('span', null, label), h('div', { class: 'a' }, a), h('div', { class: 'b' }, b));
      content.push(
        h('h1', { class: 'tz-end-title' }, t('tz.st.end.title')),
        h(
          'section',
          { class: 'tz-card tz-cmp' },
          h('div', { class: 'tz-cmp-row head' }, h('span'), h('div', { class: 'a' }, t('tz.st.end.pitak')), h('div', { class: 'b' }, tzLogo(false, 'tz-cmp-logo'))),
          row(t('tz.st.end.wait'), [t('tz.st.end.wait1b', st.wait)], [t('tz.st.end.wait2')]),
          row(t('tz.st.end.price'), [h('b', null, som(PITAK_PRICE)), h('small', null, t('tz.st.end.price1'))], [h('b', null, som(st.price)), h('small', null, t('tz.st.end.price2'))]),
          row(t('tz.st.end.seat'), [t('tz.st.end.seat1')], [t('tz.st.end.seat2')]),
          row(t('tz.st.end.time'), [t('tz.st.end.time1')], [t('tz.st.end.time2')]),
          row(t('tz.st.end.phone'), [t('tz.st.end.phone1')], [t('tz.st.end.phone2')]),
        ),
        h('section', { class: 'tz-card tz-end-saved' }, h('b', null, t('tz.st.end.saved', som(PITAK_PRICE - st.price))), h('span', null, t('tz.st.end.lost', st.wait))),
        h('p', { class: 'tz-note tz-end-note' }, ico(TI.info), t('tz.st.end.note')),
        h('div', { class: 'tz-cta' }, tzLogo(true, 'tz-cta-logo'), h('p', null, t('tz.cta.text')), btn([t('tz.cta.open'), ico(TI.arrow)], () => openLink(LINKS.product), 'btn tz-btn-amber btn-block')),
      );
      options = [
        { label: t('tz.st.end.driver'), cls: 'btn-primary', icon: TI.car, act: () => { sfx.tap(); app.story = null; app.go('setup'); } },
        { label: t('tz.home'), cls: 'btn-ghost', act: () => { app.story = null; app.go('home'); } },
      ];
    }
  }

  const idx = ORDER.indexOf(st.step);
  const scene = st.step === 'end' ? '' : t(idx <= 3 ? 'tz.st.s1' : 'tz.st.s2');
  const foot = h(
    'footer',
    { class: 'tz-foot tz-story-foot' },
    options.map((o) => btn(o.icon ? [o.label, ico(o.icon)] : o.label, o.act, 'btn btn-lg btn-block ' + (o.cls ?? 'tz-btn-soft'))),
  );
  return h(
    'div',
    { class: 'tz-screen tz-story', dataset: { step: st.step, scene: idx <= 3 ? '1' : '2' } },
    h(
      'header',
      { class: 'tz-top' },
      btn(svg(ICON.back), () => {
        sfx.tap();
        app.story = null;
        app.go('home');
      }, 'icon-btn', { 'aria-label': t('tz.st.skip') }),
      h('h2', { class: 'tz-top-title' }, scene),
      h('span', { class: 'grow' }),
      langButton(),
      soundButton(),
    ),
    h('div', { class: 'tz-story-bar' }, h('i', { style: { width: Math.round((idx / (ORDER.length - 1)) * 100) + '%' } })),
    h('div', { class: 'tz-scroll' }, content),
    options.length ? foot : null,
  );
}
