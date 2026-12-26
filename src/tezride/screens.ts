// The 2D screens around the drive, laid out like the Tezride app: publish a trip, read the
// requests, agree on a price, and at the end see who gained what.
import { sfx } from '../shared/audio';
import { btn, clear, h, mulberry32, svg } from '../shared/dom';
import { clock, getLang, num, som, t, tr } from '../shared/i18n';
import { openLink } from '../shared/links';
import { setupButton } from '../shared/setup';
import { persist, save } from '../shared/store';
import { ICON, countUp, langButton, sheet, soundButton, toast } from '../shared/ui';
import { departTimes, routeOpen, type App } from './app';
import { carArt, heroArt, towArt } from './art';
import { CARS, CITIES, COMFORT, FUEL, LINKS, PRICE, ROUTES, WEAR_PER_KM, carById, fuelCost, roundTo, routeById, type RouteDef, type TzCar } from './config';
import { accept, counter, makeRequests, priceRange, suggestFor, toPassenger, type ChatLine, type Passenger, type Request } from './trip';
import { TI, avatar, ico, kms, rating1, stars, tzLogo } from './ui';

// ---- Small shared pieces --------------------------------------------------------------------------------

export function duration(hours: number): string {
  const m = Math.round(hours * 60);
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return (hh ? hh + '\u00a0' + t('tz.hour') + ' ' : '') + (mm ? mm + '\u00a0' + t('tz.min') : '');
}

function routeName(r: RouteDef): string {
  return tr(CITIES[r.from].name) + ' → ' + tr(CITIES[r.to].name);
}

function coinPill(n: number): HTMLElement {
  return h('span', { class: 'tz-coin' }, ico(TI.coin), h('b', null, num(n)));
}

export function topbar(app: App, o: { back?: () => void; title?: string; coins?: boolean } = {}): HTMLElement {
  return h(
    'header',
    { class: 'tz-top' },
    btn(svg(ICON.back), () => {
      sfx.tap();
      (o.back ?? app.exit)();
    }, 'icon-btn', { 'aria-label': t('tz.back') }),
    o.title ? h('h2', { class: 'tz-top-title' }, o.title) : tzLogo(false, 'tz-top-logo'),
    h('span', { class: 'grow' }),
    o.coins ? coinPill(save().tezride.coins) : null,
    langButton(),
    soundButton(),
    setupButton({ part: 'tezride' }),
  );
}

function cta(): HTMLElement {
  return h(
    'div',
    { class: 'tz-cta' },
    tzLogo(true, 'tz-cta-logo'),
    h('p', null, t('tz.cta.text')),
    btn([t('tz.cta.open'), ico(TI.arrow)], () => openLink(LINKS.product), 'btn tz-btn-amber btn-block'),
  );
}

function toggle(on: boolean, onChange: (v: boolean) => void): HTMLButtonElement {
  const b = btn(h('i'), () => {
    const v = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(v));
    sfx.tap();
    onChange(v);
  }, 'tz-switch', { role: 'switch', 'aria-checked': String(on) });
  return b;
}

// ---- Start ---------------------------------------------------------------------------------------------

export function homeScreen(app: App): HTMLElement {
  const sv = save().tezride;
  const rating = sv.starCount ? sv.starSum / sv.starCount : 0;
  const stats = sv.trips
    ? h(
        'div',
        { class: 'tz-stats' },
        h('div', null, h('b', null, ico(TI.star, 'ico tz-star on'), rating1(rating)), h('span', null, t('tz.home.stat.rating'))),
        h('div', null, h('b', null, String(sv.trips)), h('span', null, t('tz.home.stat.trips'))),
        h('div', null, h('b', null, ico(TI.coin), num(sv.coins)), h('span', null, 'TezCoin')),
      )
    : null;
  return h(
    'div',
    { class: 'tz-screen tz-home' },
    topbar(app),
    h(
      'div',
      { class: 'tz-scroll' },
      h(
        'section',
        { class: 'tz-hero' },
        h('div', { class: 'tz-hero-art', html: heroArt() }),
        h('div', { class: 'tz-hero-text' }, h('span', { class: 'tz-kicker' }, t('tz.home.kicker')), h('h1', null, t('tz.home.title')), h('p', null, t('tz.home.sub'))),
      ),
      h(
        'section',
        { class: 'tz-modes' },
        h(
          'article',
          { class: 'tz-mode tz-mode-driver' },
          h('div', { class: 'tz-mode-head' }, h('span', { class: 'tz-mode-ico' }, ico(TI.car)), h('div', null, h('h3', null, t('tz.home.driver')), h('p', null, t('tz.home.driver.sub')))),
          stats,
          btn([t('tz.home.driver.go'), ico(TI.arrow)], () => {
            sfx.tap();
            if (sv.tutorialDone) app.go('setup');
            else {
              showHow(app.el, () => {
                sv.tutorialDone = true;
                persist();
                app.go('setup');
              });
            }
          }, 'btn btn-primary btn-lg btn-block'),
        ),
        h(
          'article',
          { class: 'tz-mode tz-mode-story' },
          h(
            'div',
            { class: 'tz-mode-head' },
            h('span', { class: 'tz-mode-ico' }, ico(TI.book)),
            h('div', null, h('h3', null, t('tz.home.story'), sv.storyDone ? h('span', { class: 'tz-tag' }, ico(TI.check), t('tz.home.story.done')) : null), h('p', null, t('tz.home.story.sub'))),
          ),
          btn([t('tz.home.story.go'), ico(TI.arrow)], () => {
            sfx.tap();
            app.story = null;
            app.go('story');
          }, 'btn btn-lg btn-block tz-btn-soft'),
        ),
      ),
      btn([ico(TI.info), t('tz.home.how')], () => {
        sfx.tap();
        showHow(app.el, () => undefined);
      }, 'btn btn-ghost tz-how-link'),
      cta(),
    ),
  );
}

// ---- How to play: four cards, five seconds each -----------------------------------------------------------

export function showHow(host: HTMLElement, done: () => void): void {
  const slides = [
    { icon: TI.pin, key: '1' },
    { icon: TI.chat, key: '2' },
    { icon: TI.smile, key: '3' },
    { icon: TI.shield, key: '4' },
  ];
  let i = 0;
  let timer = 0;
  const bars = slides.map(() => h('i', null, h('b')));
  const body = h('div', { class: 'tz-how-body' });
  const next = btn('', () => go(i + 1), 'btn btn-primary btn-lg btn-block');
  const close = (): void => {
    window.clearTimeout(timer);
    el.remove();
    done();
  };
  const el = h(
    'div',
    { class: 'tz-how', role: 'dialog', 'aria-modal': 'true' },
    h(
      'div',
      { class: 'tz-how-card' },
      h('div', { class: 'tz-how-top' }, h('span', { class: 'tz-kicker' }, t('tz.how.title')), btn(t('tz.how.skip'), close, 'tz-link')),
      h('div', { class: 'tz-how-bars' }, bars),
      body,
      next,
    ),
  );
  const go = (n: number): void => {
    window.clearTimeout(timer);
    if (n >= slides.length) {
      sfx.ok();
      close();
      return;
    }
    i = n;
    sfx.tap();
    bars.forEach((b, k) => {
      b.className = k < i ? 'done' : k === i ? 'run' : '';
      if (k === i) {
        // restart the fill animation
        const fill = b.firstElementChild as HTMLElement;
        fill.style.animation = 'none';
        void fill.offsetWidth;
        fill.style.animation = '';
      }
    });
    const s = slides[i];
    clear(body);
    body.appendChild(h('div', { class: 'tz-how-ico' }, ico(s.icon)));
    body.appendChild(h('h2', null, t(`tz.how.${s.key}.t`)));
    body.appendChild(h('p', null, t(`tz.how.${s.key}.d`)));
    if (s.key === '3') body.appendChild(h('p', { class: 'tz-how-keys' }, t('tz.how.3.keys')));
    next.textContent = i === slides.length - 1 ? t('tz.how.go') : t('tz.next');
    // the last card waits for the player
    if (i < slides.length - 1) timer = window.setTimeout(() => go(i + 1), 5000);
  };
  host.appendChild(el);
  go(0);
}

// ---- Car and route --------------------------------------------------------------------------------------

function carCard(app: App, car: TzCar, rerender: () => void): HTMLElement {
  const sv = save().tezride;
  const owned = sv.cars.includes(car.id);
  const chosen = app.draft.carId === car.id;
  const fuel = FUEL[car.fuel];
  const dots = Math.max(1, Math.min(5, Math.round(1 + car.soft * 10.5)));
  let action: HTMLElement;
  if (owned) {
    action = chosen
      ? h('span', { class: 'tz-chosen' }, ico(TI.check), t('tz.setup.chosen'))
      : btn(t('tz.setup.choose'), () => {
          sfx.tap();
          app.draft.carId = car.id;
          sv.car = car.id;
          persist();
          rerender();
        }, 'btn tz-btn-soft');
  } else if (sv.coins >= car.price) {
    action = btn([t('tz.setup.buy'), coinPill(car.price)], () => {
      sv.coins -= car.price;
      sv.cars.push(car.id);
      sv.car = car.id;
      app.draft.carId = car.id;
      persist();
      sfx.cash();
      toast(t('tz.setup.bought', car.name), 'good');
      rerender();
    }, 'btn btn-primary');
  } else {
    action = h('span', { class: 'tz-locked' }, ico(TI.lock), t('tz.setup.need', num(car.price - sv.coins)));
  }
  return h(
    'article',
    { class: 'tz-car' + (chosen ? ' on' : '') + (owned ? '' : ' locked'), dataset: { car: car.id } },
    h('div', { class: 'tz-car-art', html: carArt(car.color, car.body === 'suv') }),
    h('div', { class: 'tz-car-name' }, h('small', null, car.make), h('b', null, car.name), owned ? null : coinPill(car.price)),
    h('p', null, tr(car.blurb)),
    h(
      'div',
      { class: 'tz-car-specs' },
      h('span', null, ico(TI.fuel), tr(fuel.name) + ' · ' + t('tz.setup.per100', getLang() === 'en' ? String(car.cons) : String(car.cons).replace('.', ','), tr(fuel.unit))),
      h('span', { class: 'tz-dots', title: t('tz.setup.soft') }, ico(TI.smile), Array.from({ length: 5 }, (_, k) => h('i', { class: k < dots ? 'on' : '' }))),
    ),
    action,
  );
}

function routeCard(app: App, r: RouteDef, rerender: () => void): HTMLElement {
  const open = routeOpen(r);
  const car = carById(app.draft.carId);
  const chosen = app.draft.routeId === r.id;
  const el = h(
    open ? 'button' : 'div',
    { class: 'tz-route-card' + (chosen ? ' on' : '') + (open ? '' : ' locked'), type: open ? 'button' : null, dataset: { route: r.id } },
    h('div', { class: 'tz-route-line' }, h('b', null, tr(CITIES[r.from].name)), h('span', { class: 'tz-route-dash' }, h('i')), h('b', null, tr(CITIES[r.to].name))),
    h('div', { class: 'tz-route-meta2' }, h('span', null, kms(r.km)), h('span', null, '≈ ' + duration(r.hours)), r.via ? h('span', null, tr(r.via)) : null),
    open
      ? h('div', { class: 'tz-route-money' }, h('span', null, ico(TI.fuel), t('tz.setup.fuelCost', som(fuelCost(car, r.km)))), h('span', { class: 'muted' }, t('tz.setup.pitak', som(r.pitak))))
      : h('div', { class: 'tz-locked' }, ico(TI.lock), t('tz.setup.locked', r.needTrips - save().tezride.trips)),
  );
  if (open) {
    el.addEventListener('click', () => {
      sfx.tap();
      app.draft.routeId = r.id;
      app.draft.depart = departTimes(r)[2];
      rerender();
    });
  }
  return el;
}

export function setupScreen(app: App): HTMLElement {
  const cars = h('div', { class: 'tz-cars' });
  const routes = h('div', { class: 'tz-routes' });
  const top = h('div');
  const render = (): void => {
    clear(top);
    top.appendChild(topbar(app, { back: () => app.go('home'), title: t('tz.setup.title'), coins: true }));
    const x = cars.scrollLeft;
    clear(cars);
    for (const c of CARS) cars.appendChild(carCard(app, c, render));
    cars.scrollLeft = x;
    clear(routes);
    for (const r of ROUTES) routes.appendChild(routeCard(app, r, render));
  };
  render();
  // bring the chosen car into view
  window.requestAnimationFrame(() => cars.querySelector('.tz-car.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }));
  return h(
    'div',
    { class: 'tz-screen tz-setup' },
    top,
    h(
      'div',
      { class: 'tz-scroll' },
      h('h3', { class: 'tz-h' }, ico(TI.car), t('tz.setup.car')),
      cars,
      h('p', { class: 'tz-note' }, ico(TI.coin), t('tz.setup.coinsHelp')),
      h('h3', { class: 'tz-h' }, ico(TI.route), t('tz.setup.route')),
      routes,
    ),
    h(
      'footer',
      { class: 'tz-foot' },
      btn([t('tz.next'), ico(TI.arrow)], () => {
        sfx.tap();
        const d = app.draft;
        if (!routeOpen(routeById(d.routeId))) d.routeId = ROUTES[0].id;
        d.priceTouched = false;
        d.price = suggestFor(app.plan());
        app.go('post');
      }, 'btn btn-primary btn-lg btn-block'),
    ),
  );
}

// ---- Publishing the trip ---------------------------------------------------------------------------------

export function postScreen(app: App): HTMLElement {
  const d = app.draft;
  const route = routeById(d.routeId);
  const car = carById(d.carId);
  const from = CITIES[route.from];
  const body = h('div', { class: 'tz-scroll' });

  const render = (): void => {
    const plan = app.plan();
    const suggest = suggestFor(plan);
    if (!d.priceTouched) d.price = suggest;
    const range = priceRange(plan);
    d.price = Math.max(range.min, Math.min(range.max, d.price));
    const fuel = fuelCost(car, route.km);
    const cover = Math.round(((d.price * d.seats) / fuel) * 100);
    const pos = (v: number): string => (((v - range.min) / Math.max(1, range.max - range.min)) * 100).toFixed(1) + '%';
    const greedy = d.price > suggest * 1.22;
    const setPrice = (v: number): void => {
      d.price = Math.max(range.min, Math.min(range.max, v));
      d.priceTouched = d.price !== suggest;
      sfx.tick();
      render();
    };
    const seg = <T,>(items: { v: T; label: string }[], cur: T, pick: (v: T) => void, cls = ''): HTMLElement =>
      h('div', { class: 'tz-seg ' + cls, role: 'radiogroup' }, items.map((it) => btn(it.label, () => {
        sfx.tap();
        pick(it.v);
        render();
      }, it.v === cur ? 'on' : '', { role: 'radio', 'aria-checked': String(it.v === cur) })));

    clear(body);
    body.append(
      h(
        'section',
        { class: 'tz-card tz-post-route' },
        h('div', { class: 'tz-route-line' }, h('b', null, tr(from.name)), h('span', { class: 'tz-route-dash' }, h('i')), h('b', null, tr(CITIES[route.to].name))),
        h('div', { class: 'tz-route-meta2' }, h('span', null, kms(route.km)), h('span', null, '≈ ' + duration(route.hours)), h('span', null, car.make + ' ' + car.name)),
      ),
      h(
        'section',
        { class: 'tz-card' },
        h('h3', { class: 'tz-h' }, ico(TI.clock), t('tz.post.when')),
        seg([{ v: 0 as 0 | 1, label: t('tz.post.today') }, { v: 1 as 0 | 1, label: t('tz.post.tomorrow') }], d.day, (v) => (d.day = v)),
        seg(departTimes(route).map((m) => ({ v: m, label: clock(m) })), d.depart, (v) => (d.depart = v), 'tz-seg-time'),
        h('p', { class: 'tz-note' }, t('tz.post.arrive', clock(d.depart + route.hours * 60))),
      ),
      h(
        'section',
        { class: 'tz-card' },
        h('h3', { class: 'tz-h' }, ico(TI.seat), t('tz.post.seats')),
        seg([{ v: 3 as 3 | 4, label: '3' }, { v: 4 as 3 | 4, label: '4' }], d.seats, (v) => (d.seats = v), 'tz-seg-seats'),
        h('p', { class: 'tz-note' + (d.seats === 3 ? ' good' : '') }, d.seats === 3 ? t('tz.post.seats3', COMFORT.threeSeats) : t('tz.post.seats4')),
      ),
      h(
        'section',
        { class: 'tz-card tz-price' },
        h('h3', { class: 'tz-h' }, ico(TI.coin), t('tz.post.price')),
        h(
          'div',
          { class: 'tz-stepper' },
          btn(ico(TI.minus), () => setPrice(d.price - route.step), 'tz-step', { 'aria-label': '−' }),
          h('b', { class: 'tz-price-num' }, som(d.price)),
          btn(ico(TI.plus), () => setPrice(d.price + route.step), 'tz-step', { 'aria-label': '+' }),
        ),
        h(
          'div',
          { class: 'tz-meter' },
          h('i', { class: 'tz-meter-fill' + (greedy ? ' warn' : ''), style: { width: pos(d.price) } }),
          h('i', { class: 'tz-meter-mark', style: { left: pos(suggest) } }),
        ),
        h('div', { class: 'tz-meter-ends' }, h('span', null, som(range.min)), h('span', null, t('tz.setup.pitak', som(route.pitak)))),
        btn(t('tz.post.suggest', som(suggest)), () => setPrice(suggest), 'tz-link'),
        h('p', { class: 'tz-note ' + (greedy ? 'warn' : 'good') }, greedy ? t('tz.post.greedy') : t('tz.post.fair')),
        h('p', { class: 'tz-note' }, ico(TI.fuel), t('tz.post.cover', cover)),
      ),
      h(
        'section',
        { class: 'tz-card tz-opts' },
        h('label', { class: 'tz-optrow' }, h('div', null, h('b', null, ico(TI.pin), t('tz.post.onePoint')), h('p', null, t('tz.post.onePoint.sub', from.point))), toggle(d.onePoint, (v) => {
          d.onePoint = v;
          render();
        })),
        h('label', { class: 'tz-optrow' }, h('div', null, h('b', null, ico(TI.box), t('tz.post.parcels')), h('p', null, t('tz.post.parcels.sub'))), toggle(d.parcels, (v) => {
          d.parcels = v;
        })),
      ),
    );
  };
  render();
  return h(
    'div',
    { class: 'tz-screen tz-post' },
    topbar(app, { back: () => app.go('setup'), title: t('tz.post.title') }),
    body,
    h(
      'footer',
      { class: 'tz-foot' },
      btn([t('tz.post.go'), ico(TI.arrow)], () => {
        sfx.ok();
        app.reqs = null;
        app.go('requests');
      }, 'btn btn-primary btn-lg btn-block'),
    ),
  );
}

// ---- Requests and the price talk --------------------------------------------------------------------------

export interface RequestState {
  queue: Request[];
  current: Request | null;
  passengers: Passenger[];
  parcel: number;
  parcelAsked: boolean;
  decided: number;
  round: number;
  seed: number;
}

function chatLine(l: ChatLine): HTMLElement {
  const text = l.tri ? tr(l.tri) : t(l.key, ...(l.args ?? []));
  return h('div', { class: 'tz-msg tz-msg-' + l.from }, text);
}

export function requestsScreen(app: App): HTMLElement {
  const plan = app.plan();
  const route = plan.route;
  if (!app.reqs) {
    const seed = (Date.now() & 0xfffff) + 17;
    app.reqs = { queue: makeRequests(plan, mulberry32(seed)), current: null, passengers: [], parcel: 0, parcelAsked: false, decided: 0, round: 0, seed };
  }
  const st = app.reqs;
  const taken = (): number => st.passengers.reduce((a, p) => a + p.seats, 0);
  const left = (): number => plan.seats - taken();
  const total = (): number => st.passengers.reduce((a, p) => a + p.price * p.seats, 0) + st.parcel;

  const seatsEl = h('div', { class: 'tz-req-seats' });
  const listEl = h('div', { class: 'tz-req-list' });
  const stage = h('div', { class: 'tz-req-stage' });
  const foot = h('footer', { class: 'tz-foot' });
  let timer = 0;
  let gone = false;
  let neg: { close: () => void } | null = null;
  app.onLeave(() => {
    gone = true;
    window.clearTimeout(timer);
    neg?.close();
  });

  const start = (): void => {
    app.trip = { ...plan, passengers: st.passengers, parcel: st.parcel };
    sfx.ok();
    app.startDrive();
  };

  const renderHead = (): void => {
    clear(seatsEl);
    const n = taken();
    seatsEl.append(
      h('div', { class: 'tz-seat-dots' }, Array.from({ length: plan.seats }, (_, k) => h('i', { class: k < n ? 'on' : '' }, ico(TI.seat)))),
      h('span', null, t('tz.req.seats', n, plan.seats)),
    );
    if (plan.seats === 3) seatsEl.appendChild(h('span', { class: 'tz-tag' }, ico(TI.smile), t('tz.req.three')));
    clear(listEl);
    for (const p of st.passengers) {
      listEl.appendChild(h('div', { class: 'tz-pax' }, avatar(p.persona, 'sm'), h('span', null, p.persona.name), h('b', null, som(p.price * p.seats))));
    }
    if (st.parcel) listEl.appendChild(h('div', { class: 'tz-pax' }, h('span', { class: 'tz-ava sm tz-ava-box' }, ico(TI.box)), h('span', null, t('tz.req.parcel')), h('b', null, som(st.parcel))));
    clear(foot);
    if (st.passengers.length) {
      foot.append(
        h('div', { class: 'tz-foot-row' }, h('span', null, t('tz.req.total', som(total())))),
        btn([left() <= 0 ? t('tz.req.go') : t('tz.req.goPart'), ico(TI.arrow)], start, 'btn btn-lg btn-block ' + (left() <= 0 ? 'btn-primary' : 'tz-btn-soft')),
      );
    }
  };

  const nextRequest = (delay = 900): void => {
    window.clearTimeout(timer);
    st.current = null;
    clear(stage);
    renderHead();
    if (left() <= 0) {
      stage.appendChild(h('div', { class: 'tz-req-full' }, h('div', { class: 'tz-req-full-ico' }, ico(TI.check)), h('h3', null, t('tz.req.full')), h('p', null, t('tz.req.total', som(total())))));
      sfx.fanfare();
      return;
    }
    stage.appendChild(h('div', { class: 'tz-req-wait' }, h('i'), h('i'), h('i'), h('span', null, t('tz.req.wait'))));
    timer = window.setTimeout(() => {
      // a parcel, once, between passengers
      if (plan.parcels && !st.parcelAsked && st.decided >= 1) {
        st.parcelAsked = true;
        showParcel();
        return;
      }
      let req = st.queue.find((r) => r.state === 'open' && r.seats <= left());
      if (!req) {
        // everyone has been heard: those who were declined or left ask again, fresh
        st.round++;
        const gone = new Set(st.passengers.map((p) => p.persona.id));
        st.queue = makeRequests(plan, mulberry32(st.seed + st.round * 101)).filter((r) => !gone.has(r.persona.id));
        req = st.queue.find((r) => r.seats <= left());
      }
      if (!req) return;
      st.current = req;
      showRequest(req);
    }, delay);
  };

  const decide = (req: Request, how: 'accepted' | 'declined' | 'left'): void => {
    if (gone) return;
    st.decided++;
    if (how === 'accepted') {
      st.passengers.push(toPassenger(req, st.passengers.length, plan.onePoint));
      sfx.ok();
      toast(t('tz.req.accepted', req.persona.name), 'good', 2000);
    } else if (how === 'left') {
      sfx.lost();
      toast(t('tz.req.left', req.persona.name), 'info', 2200);
    } else {
      req.state = 'declined';
      sfx.tap();
    }
    nextRequest(how === 'accepted' ? 1100 : 800);
  };

  const showParcel = (): void => {
    const price = roundTo(route.pitak * PRICE.parcel, route.step);
    clear(stage);
    sfx.offer();
    stage.appendChild(
      h(
        'article',
        { class: 'tz-req tz-req-parcel' },
        h('div', { class: 'tz-req-head' }, h('span', { class: 'tz-ava tz-ava-box' }, ico(TI.box)), h('div', { class: 'grow' }, h('b', null, t('tz.req.parcel')), h('small', null, routeName(route)))),
        h('p', { class: 'tz-msg tz-msg-them' }, t('tz.req.parcel.msg', tr(CITIES[route.to].name))),
        h('div', { class: 'tz-req-price' }, h('span', null, t('tz.req.offer')), h('b', null, som(price))),
        h(
          'div',
          { class: 'tz-req-actions' },
          btn(t('tz.req.accept'), () => {
            st.parcel = price;
            sfx.ok();
            toast(t('tz.req.parcel.ok'), 'good', 2000);
            nextRequest(700);
          }, 'btn btn-primary'),
          btn(t('tz.req.decline'), () => {
            sfx.tap();
            nextRequest(600);
          }, 'btn btn-ghost'),
        ),
      ),
    );
  };

  const showRequest = (req: Request): void => {
    clear(stage);
    sfx.offer();
    const p = req.persona;
    stage.appendChild(
      h(
        'article',
        { class: 'tz-req', dataset: { persona: p.id } },
        h(
          'div',
          { class: 'tz-req-head' },
          avatar(p),
          h('div', { class: 'grow' }, h('b', null, p.name), h('small', null, tr(p.role))),
          h('span', { class: 'tz-rate' }, ico(TI.star, 'ico tz-star on'), rating1(p.rating)),
        ),
        h('div', { class: 'tz-req-way' }, ico(TI.pin), h('span', null, t('tz.req.from', req.from, req.to)), h('span', { class: 'tz-chip' }, ico(TI.seat), t(req.seats === 2 ? 'tz.req.seats2' : 'tz.req.seats1'))),
        h('p', { class: 'tz-msg tz-msg-them' }, tr(p.msg)),
        h('div', { class: 'tz-req-price' }, h('span', null, t('tz.req.offer')), h('b', null, som(req.offer)), h('small', null, t('tz.req.yours', som(plan.price)))),
        h(
          'div',
          { class: 'tz-req-actions' },
          btn(t('tz.req.accept'), () => {
            accept(req);
            decide(req, 'accepted');
          }, 'btn btn-primary', { dataset: { act: 'accept' } }),
          btn(t('tz.req.haggle'), () => {
            sfx.tap();
            negotiate(req);
          }, 'btn tz-btn-soft', { dataset: { act: 'haggle' } }),
          btn(t('tz.req.decline'), () => decide(req, 'declined'), 'btn btn-ghost', { dataset: { act: 'decline' } }),
        ),
      ),
    );
  };

  const negotiate = (req: Request): void => {
    const p = req.persona;
    const log = h('div', { class: 'tz-chat' });
    const dots = h('span', { class: 'tz-patience' });
    const priceEl = h('b', { class: 'tz-price-num' });
    const theirs = h('b');
    let mine = Math.max(req.offer + route.step, Math.min(plan.price, route.pitak));
    let busy = false;
    let n = 0;
    const paint = (): void => {
      clear(log);
      for (const l of req.log) log.appendChild(chatLine(l));
      log.scrollTop = log.scrollHeight;
      clear(dots);
      dots.append(t('tz.neg.patience'), ...Array.from({ length: p.patience }, (_, k) => h('i', { class: k < req.patience ? 'on' : '' })));
      priceEl.textContent = som(mine);
      theirs.textContent = som(req.offer);
    };
    const step = (dir: number): void => {
      mine = Math.max(req.offer, Math.min(route.pitak, mine + dir * route.step));
      sfx.tick();
      priceEl.textContent = som(mine);
    };
    const finish = (how: 'accepted' | 'left'): void => {
      window.setTimeout(() => {
        s.close();
        decide(req, how);
      }, 1000);
    };
    const send = (): void => {
      if (busy) return;
      busy = true;
      req.log.push({ from: 'me', key: 'tz.neg.me', args: [som(mine)] });
      paint();
      sfx.raise();
      window.setTimeout(() => {
        if (gone) return;
        const res = counter(req, mine, route.step);
        if (res === 'accept') {
          req.log.push({ from: 'them', key: 'tz.neg.them.ok' }, { from: 'sys', key: 'tz.neg.sys.accept', args: [som(req.price)] });
          paint();
          finish('accepted');
        } else if (res === 'leave') {
          req.log.push({ from: 'them', key: 'tz.neg.them.leave' });
          paint();
          finish('left');
        } else {
          req.log.push({ from: 'them', key: n++ % 2 ? 'tz.neg.them.counter.b' : 'tz.neg.them.counter.a', args: [som(req.offer)] });
          mine = Math.max(req.offer, Math.min(mine, req.offer + route.step * 2));
          busy = false;
          paint();
          sfx.offer();
        }
      }, 650);
    };
    const call = (): void => {
      sfx.ring();
      const line = h('p', { class: 'tz-call-line' }, '…');
      const c = sheet(
        [
          h('div', { class: 'tz-call-who' }, avatar(p, 'lg'), h('b', null, p.name), h('div', { class: 'tz-masked' }, ico(TI.shield), h('span', null, t('tz.call.hidden')))),
          line,
          h('p', { class: 'tz-note' }, t('tz.call.note')),
          btn([ico(TI.phone), t('tz.call.end')], () => c.close(), 'btn btn-danger btn-block'),
        ],
        { title: t('tz.call.via'), host: app.el, cls: 'tz-sheet tz-call-sheet' },
      );
      window.setTimeout(() => {
        line.textContent = '“' + tr(p.hint).split('{0}').join(som(req.fair)) + '”';
        req.called = true;
      }, 900);
    };
    const s = sheet(
      [
        h('div', { class: 'tz-neg-head' }, avatar(p), h('div', { class: 'grow' }, h('b', null, p.name), h('small', null, tr(p.role))), dots),
        log,
        btn([ico(TI.phone), t('tz.neg.call'), h('span', { class: 'tz-masked sm' }, ico(TI.shield), t('tz.call.hidden'))], call, 'btn tz-btn-soft btn-block tz-call-btn'),
        h('div', { class: 'tz-neg-offer' }, h('span', null, t('tz.neg.their')), theirs),
        h('div', { class: 'tz-neg-mine' }, h('span', null, t('tz.neg.your')), h('div', { class: 'tz-stepper' }, btn(ico(TI.minus), () => step(-1), 'tz-step', { 'aria-label': '−' }), priceEl, btn(ico(TI.plus), () => step(1), 'tz-step', { 'aria-label': '+' }))),
        h('p', { class: 'tz-note' }, t('tz.neg.fair')),
        h(
          'div',
          { class: 'tz-neg-actions' },
          btn(t('tz.neg.send'), send, 'btn btn-primary', { dataset: { act: 'send' } }),
          btn(t('tz.req.accept'), () => {
            if (busy) return;
            busy = true;
            accept(req);
            s.close();
            decide(req, 'accepted');
          }, 'btn tz-btn-soft', { dataset: { act: 'take' } }),
        ),
      ],
      { title: t('tz.req.haggle'), host: app.el, cls: 'tz-sheet tz-neg', dismissable: true },
    );
    neg = s;
    paint();
  };

  const node = h(
    'div',
    { class: 'tz-screen tz-requests' },
    topbar(app, { back: () => app.go('post'), title: t('tz.req.title') }),
    h('div', { class: 'tz-scroll' }, h('section', { class: 'tz-card tz-req-top' }, h('div', { class: 'tz-route-line sm' }, h('b', null, routeName(route)), h('span', { class: 'muted' }, clock(plan.depart) + ' · ' + som(plan.price))), seatsEl, listEl), stage),
    foot,
  );
  renderHead();
  if (st.current && st.current.state === 'open') showRequest(st.current);
  else nextRequest(700);
  return node;
}

// ---- Arrival: stars and the sums -----------------------------------------------------------------------------

export function summaryScreen(app: App): HTMLElement {
  const trip = app.trip;
  const r = app.result;
  const g = app.gains;
  if (!trip || !r || !g) return homeScreen(app);
  const sum = g.summary;
  const sv = save().tezride;
  const n = trip.passengers.reduce((a, p) => a + p.seats, 0);
  const wear = trip.route.km * WEAR_PER_KM;

  const starNum = h('b', { class: 'tz-sum-num' }, rating1(0));
  const netEl = h('b', null, som(0));
  const coinEl = h('b', null, t('tz.sum.coins', 0));
  const t1 = window.setTimeout(() => {
    countUp(starNum, 0, sum.stars, (v) => rating1(v), 900);
    countUp(netEl, 0, Math.abs(sum.net), (v) => som(v), 1100);
    countUp(coinEl, 0, sum.coins, (v) => t('tz.sum.coins', num(Math.round(v))), 1100);
    sfx.coin();
  }, 250);
  // the count-up runs on animation frames; make sure the real numbers stand even if none came
  const t2 = window.setTimeout(() => {
    starNum.textContent = rating1(sum.stars);
    netEl.textContent = som(Math.abs(sum.net));
    coinEl.textContent = t('tz.sum.coins', num(sum.coins));
  }, 1700);
  app.onLeave(() => {
    window.clearTimeout(t1);
    window.clearTimeout(t2);
  });

  const row = (label: string, v: number, sign: 1 | -1): HTMLElement | null =>
    v ? h('div', { class: 'tz-row' }, h('span', null, label), h('b', { class: sign > 0 ? 'plus' : 'minus' }, (sign > 0 ? '+' : '−') + som(v))) : null;
  const bar = (label: string, v: number): HTMLElement => h('div', { class: 'tz-mini' }, h('span', null, label), h('i', null, h('b', { style: { width: Math.round(v * 100) + '%' } })));

  const unlocks: HTMLElement[] = [];
  for (const nr of g.newRoutes) unlocks.push(h('div', { class: 'tz-unlock' }, ico(TI.route), t('tz.sum.unlock.route', routeName(nr))));
  if (g.affordable) unlocks.push(h('div', { class: 'tz-unlock' }, ico(TI.car), t('tz.sum.unlock.car', g.affordable.name)));
  else if (g.nextCar) unlocks.push(h('div', { class: 'tz-unlock dim' }, ico(TI.lock), t('tz.sum.next.car', g.nextCar.name, num(g.nextCar.price - sv.coins))));

  return h(
    'div',
    { class: 'tz-screen tz-summary' },
    topbar(app, { back: () => app.go('home'), title: t('tz.sum.title') }),
    h(
      'div',
      { class: 'tz-scroll' },
      h(
        'section',
        { class: 'tz-card tz-sum-hero' },
        h('span', { class: 'muted' }, t('tz.sum.at', routeName(trip.route), clock(r.arrive))),
        h('div', { class: 'tz-sum-stars' }, starNum, stars(sum.stars, 'lg')),
        h('div', { class: 'tz-sum-pills' }, h('span', { class: 'tz-chip' }, ico(TI.smile), t('tz.hud.comfort') + ' ' + r.comfort), r.safePasses ? h('span', { class: 'tz-chip' }, ico(TI.shield), t('tz.sum.safe', r.safePasses)) : null),
        sum.tags.length ? h('div', { class: 'tz-sum-tags' }, sum.tags.map((k) => h('span', { class: 'tz-tag' }, ico(TI.check), t('tz.tag.' + k)))) : null,
      ),
      h('h3', { class: 'tz-h' }, ico(TI.users), t('tz.sum.rating')),
      h(
        'section',
        { class: 'tz-reviews' },
        sum.reviews.map((rv) =>
          h(
            'article',
            { class: 'tz-card tz-review' },
            h('div', { class: 'tz-req-head' }, avatar(rv.passenger.persona), h('div', { class: 'grow' }, h('b', null, rv.passenger.persona.name), stars(rv.stars))),
            h('p', { class: 'tz-quote' }, '“' + (rv.line ? tr(rv.line) : t(rv.lineKey)) + '”'),
            h('div', { class: 'tz-minis' }, bar(t('tz.sum.rate.comfort'), rv.comfort), bar(t('tz.sum.rate.price'), rv.price), bar(t('tz.sum.rate.talk'), rv.talk)),
          ),
        ),
      ),
      h('h3', { class: 'tz-h' }, ico(TI.check), t('tz.sum.win')),
      h(
        'section',
        { class: 'tz-card tz-win' },
        h('h4', null, t('tz.sum.you')),
        row(t('tz.sum.paid'), sum.paid - trip.parcel, 1),
        row(t('tz.sum.parcel'), trip.parcel, 1),
        row(t('tz.sum.fuel'), sum.fuel, -1),
        row(t('tz.sum.wear'), wear, -1),
        row(t('tz.sum.fines'), r.fines, -1),
        h('div', { class: 'tz-row total' + (sum.net < 0 ? ' neg' : '') }, h('span', null, t(sum.net < 0 ? 'tz.sum.netNeg' : 'tz.sum.net')), netEl),
        h('div', { class: 'tz-cover' }, h('i', null, h('b', { style: { width: Math.min(100, sum.covered) + '%' } })), h('span', null, t('tz.sum.covered', sum.covered))),
        h('p', { class: 'tz-note' }, t('tz.sum.alone', som(sum.cost))),
        h('p', { class: 'tz-note good' }, t('tz.sum.youSaved', som(Math.max(0, Math.min(sum.cost, sum.cost + sum.net))))),
        r.spent ? h('p', { class: 'tz-note' }, t('tz.sum.spent', som(r.spent))) : null,
      ),
      h(
        'section',
        { class: 'tz-card tz-win tz-win-they' },
        h('h4', null, t('tz.sum.they')),
        h('div', { class: 'tz-row' }, h('span', null, t('tz.sum.saved', som(n ? sum.saved / n : 0)))),
        h('div', { class: 'tz-row total' }, h('span', null, t('tz.sum.savedAll', som(sum.saved)))),
        h('p', { class: 'tz-note' }, t('tz.sum.noWait', trip.route.pitakWait)),
      ),
      h('section', { class: 'tz-card tz-coins' }, h('div', { class: 'tz-coins-num' }, ico(TI.coin), coinEl), unlocks),
      cta(),
    ),
    h(
      'footer',
      { class: 'tz-foot' },
      btn([t('tz.sum.again'), ico(TI.arrow)], () => {
        sfx.tap();
        app.go('setup');
      }, 'btn btn-primary btn-lg btn-block'),
    ),
  );
}

// ---- A hard crash ends the trip ------------------------------------------------------------------------------

export function crashScreen(app: App): HTMLElement {
  const trip = app.trip;
  sfx.faint();
  return h(
    'div',
    { class: 'tz-screen tz-crash' },
    topbar(app, { back: () => app.go('home') }),
    h(
      'div',
      { class: 'tz-scroll' },
      h('div', { class: 'tz-crash-art', html: towArt(trip ? trip.car.color : 0xe9e7e0) }),
      h('h1', null, t('tz.crash.title')),
      h('p', null, t('tz.crash.text')),
      h('p', { class: 'tz-note' }, ico(TI.info), t('tz.crash.tip')),
    ),
    h(
      'footer',
      { class: 'tz-foot' },
      trip
        ? btn(t('tz.crash.retry'), () => {
            sfx.tap();
            app.startDrive();
          }, 'btn btn-primary btn-lg btn-block')
        : null,
      btn(t('tz.home'), () => app.go('home'), 'btn btn-ghost btn-block'),
    ),
  );
}
