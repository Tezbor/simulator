// "Mijoz": the customer's side of Depo+ in two minutes. An SMS with a code, the nearest open
// point, the counter, cash on delivery, the box, and then sending a parcel point to point.
import { btn, clear, h, pick, randInt, svg, vibrate } from '../shared/dom';
import { km, onLang, som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { invite } from '../shared/friends';
import { ICON } from '../shared/ui';
import { links } from '../shared/links';
import { DISTRICTS, ITEMS, MAP_HOME, MAP_POINTS, NAMES, SEND_ROUTES, kg, pointId, type Item, type MapPoint, type SendRoute } from './data';
import { COURIER_LOOK, FRIEND_LOOK, I, ITEM_ART, MAP_BASE, STAFF_LOOK, YOU_LOOK, parcelSvg, personSvg, randomLook, unboxSvg, type Look } from './art';
import { RARE_KEY, nextItem, openCollection } from './collection';
import { confetti, makeScope, shake, tap, type Scope } from './fx';
import { topBar, type Nav } from './ui';

type Scene = 'order' | 'map' | 'sms' | 'friend' | 'late' | 'counter' | 'pay' | 'unbox' | 'rate' | 'send' | 'weigh' | 'track' | 'end';
const STEPS: Scene[] = ['order', 'map', 'sms', 'counter', 'pay', 'unbox', 'rate', 'send', 'weigh', 'track', 'end'];

interface Story {
  code: string;
  codes: string[];
  orderNo: number;
  sel: number;
  point: MapPoint;
  mapNote: string;
  item: Item;
  friend: boolean;
  queue: number;
  queueLooks: Look[];
  codeOk: boolean;
  codeErr: boolean;
  peek: boolean;
  payBy: '' | 'cash' | 'card';
  checked: boolean;
  taps: number;
  opened: boolean;
  isNew: boolean;
  stars: number;
  online: boolean;
  route: SendRoute['id'];
  weighStep: number;
  weight: number;
  track: string;
  trackStep: number;
  pal: (typeof NAMES)[number];
  palDistrict: number;
  destPoint: string;
}

function newStory(): Story {
  const code = String(randInt(1000, 9999));
  // Two decoys: the same digits swapped, and one more that only looks alike.
  const codes = [code];
  const swapped = code[1] !== code[2] ? code[0] + code[2] + code[1] + code[3] : code[0] + code[1] + code[3] + code[2];
  if (swapped !== code) codes.push(swapped);
  while (codes.length < 3) {
    const c = code.slice(0, 2) + String(randInt(10, 99));
    if (!codes.includes(c)) codes.push(c);
  }
  for (let i = codes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [codes[i], codes[j]] = [codes[j], codes[i]];
  }
  const palDistrict = pick([1, 2, 4, 5, 7]);
  return {
    code,
    codes,
    orderNo: randInt(10234, 98760),
    sel: -1,
    point: MAP_POINTS[0],
    mapNote: '',
    item: nextItem(),
    friend: false,
    queue: 2,
    queueLooks: [randomLook(true), randomLook(false)],
    codeOk: false,
    codeErr: false,
    peek: false,
    payBy: '',
    checked: false,
    taps: 0,
    opened: false,
    isNew: true,
    stars: 0,
    online: true,
    route: 'p2p',
    weighStep: 0,
    weight: randInt(8, 34) / 10,
    track: 'FG-' + randInt(100, 999) + '-' + randInt(100, 999),
    trackStep: 0,
    pal: pick(NAMES.filter((n) => n.f)),
    palDistrict,
    destPoint: pointId(DISTRICTS[palDistrict].code, randInt(3, 96)),
  };
}

export function mountCustomer(stage: HTMLElement, nav: Nav): () => void {
  const d = save().depo;
  const root = h('div', { class: 'dp-screen cs' });
  const fx = h('div', { class: 'dp-fx' });
  stage.append(root, fx);
  let st = newStory();
  let scene: Scene = 'order';
  let sc: Scope = makeScope();
  let dead = false;

  const go = (next: Scene): void => show(next, true);
  const repaint = (): void => show(scene, false);

  const primary = (label: string | (string | Node)[], fn: () => void, cls = 'btn btn-primary btn-lg btn-block'): HTMLButtonElement =>
    btn(label, () => {
      fn();
    }, cls);

  const person = (look: Look, label: string, cls = ''): HTMLElement =>
    h('div', { class: 'cs-person ' + cls }, h('span', { class: 'cs-ava', html: personSvg(look, 'happy') }), label ? h('span', { class: 'cs-who' }, label) : null);

  const smsBubble = (): HTMLElement =>
    h(
      'div',
      { class: 'sms' },
      h('div', { class: 'sms-from' }, h('span', { class: 'sms-dot' }, 'D+'), h('b', null, 'Depo+'), h('span', null, '14:32')),
      h('p', null, t('dp.cu.sms', st.point.id), ' ', h('b', { class: 'sms-code' }, t('dp.cu.sms.code', st.code)), ' ', t('dp.cu.sms.keep')),
    );

  const phone = (...kids: (Node | null)[]): HTMLElement => h('div', { class: 'cs-phone' }, h('div', { class: 'ph-notch' }), h('div', { class: 'ph-screen' }, ...kids));

  // ---- Scenes ----------------------------------------------------------------------------------

  const sceneOrder = (art: HTMLElement, card: HTMLElement): void => {
    art.appendChild(
      phone(
        h(
          'div',
          { class: 'ph-note' },
          h('span', { class: 'ph-app', html: I.box }),
          h('div', null, h('b', null, t('dp.cu.order.shop')), h('span', null, t('dp.cu.order.note', st.orderNo))),
        ),
        h('div', { class: 'ph-parcel' }, h('span', { html: parcelSvg('L', 1) }), h('em', null, '?')),
        h('div', { class: 'ph-line' }),
        h('div', { class: 'ph-line short' }),
      ),
    );
    card.append(
      h('h2', null, t('dp.cu.order.title')),
      h('p', null, t('dp.cu.order.text')),
      primary([t('dp.cu.order.go'), h('span', { class: 'ico', html: I.arrow })], () => {
        sfx.ok();
        go('map');
      }),
    );
  };

  const mapSvg = (): string => {
    let s = MAP_BASE;
    const sel = st.sel >= 0 ? MAP_POINTS[st.sel] : null;
    if (sel) {
      s += `<path d="M${MAP_HOME.x} ${MAP_HOME.y}H${sel.x}V${sel.y}" fill="none" stroke="#ff6501" stroke-width="3" stroke-dasharray="1 6" stroke-linecap="round"/>`;
    }
    s += `<circle cx="${MAP_HOME.x}" cy="${MAP_HOME.y}" r="12" fill="#2f6bff" opacity=".18"/><circle cx="${MAP_HOME.x}" cy="${MAP_HOME.y}" r="6" fill="#2f6bff" stroke="#fff" stroke-width="2.500"/>`;
    MAP_POINTS.forEach((p, i) => {
      const on = i === st.sel;
      const col = !p.open ? '#9a938b' : p.kind === 'locker' ? '#1c1c1c' : '#ff6501';
      const k = on ? 1.25 : 1;
      s +=
        `<g data-i="${i}" class="map-pin${on ? ' on' : ''}" transform="translate(${p.x} ${p.y}) scale(${k})">` +
        `<circle r="20" fill="transparent"/>` +
        (p.kind === 'locker'
          ? `<rect x="-9" y="-22" width="18" height="18" rx="4" fill="${col}"/><path d="M-4 -13h8M0 -17v8" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M0 0l-4-5h8z" fill="${col}"/>`
          : `<path d="M0 0S-11 -10 -11 -18a11 11 0 0 1 22 0C11 -10 0 0 0 0z" fill="${col}"/><circle cy="-18" r="4.500" fill="#fff"/>`) +
        `</g>`;
    });
    return `<svg viewBox="0 8 320 150" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
  };

  const choosePoint = (i: number): void => {
    const p = MAP_POINTS[i];
    if (!p.open) {
      st.mapNote = 'dp.cu.map.closed';
      st.sel = -1;
      sfx.bad();
      vibrate(50);
    } else if (p.kind === 'locker') {
      st.mapNote = 'dp.cu.map.locker';
      st.sel = -1;
      sfx.bad();
      vibrate(50);
    } else {
      st.sel = i;
      st.mapNote = p.metres > 3000 ? 'dp.cu.map.far' : '';
      sfx.tap();
    }
    repaint();
  };

  const sceneMap = (art: HTMLElement, card: HTMLElement): void => {
    const map = h('div', { class: 'cs-map', html: mapSvg() });
    map.addEventListener('click', (ev) => {
      const g = (ev.target as Element).closest('[data-i]');
      if (g) choosePoint(Number(g.getAttribute('data-i')));
    });
    art.classList.add('art-map');
    art.appendChild(map);
    card.classList.add('card-map');
    card.append(h('h2', null, t('dp.cu.map.title')));
    card.appendChild(
      h(
        'div',
        { class: 'pt-list' },
        MAP_POINTS.map((p, i) =>
          btn(
            [
              h('span', { class: 'pt-ico', html: p.kind === 'locker' ? I.lock : I.pin }),
              h(
                'span',
                { class: 'pt-main' },
                h('span', { class: 'pt-l1' }, h('b', null, tr(p.name)), h('em', { class: p.open ? 'open' : 'closed' }, t(p.open ? 'dp.cu.open' : 'dp.cu.closed'))),
                h('span', { class: 'pt-l2' }, h('span', null, tr(p.addr)), h('i', null, p.hours)),
              ),
              h('span', { class: 'pt-km' }, km(p.metres)),
            ],
            () => choosePoint(i),
            'pt' + (i === st.sel ? ' on' : '') + (p.open ? '' : ' off'),
          ),
        ),
      ),
    );
    const note = h('p', { class: 'cs-note' + (st.mapNote ? ' show' : '') + (st.mapNote === 'dp.cu.map.far' ? ' warn' : '') }, st.mapNote ? t(st.mapNote) : t('dp.cu.map.hint'));
    card.appendChild(note);
    const ok = primary(st.sel >= 0 ? t('dp.cu.map.pick', MAP_POINTS[st.sel].id) : t('dp.cu.map.pickNone'), () => {
      if (st.sel < 0) return;
      st.point = MAP_POINTS[st.sel];
      sfx.ok();
      go('sms');
    });
    ok.disabled = st.sel < 0;
    card.appendChild(ok);
  };

  const sceneSms = (art: HTMLElement, card: HTMLElement, enter: boolean): void => {
    art.appendChild(phone(h('div', { class: 'ph-title' }, t('dp.cu.sms.title')), smsBubble()));
    if (enter) sfx.offer();
    card.append(
      h('h2', null, t('dp.cu.sms.h')),
      h('p', null, t('dp.cu.sms.text')),
      primary(t('dp.cu.sms.now'), () => {
        st.friend = false;
        sfx.ok();
        go('counter');
      }),
      h(
        'div',
        { class: 'cs-two' },
        primary(t('dp.cu.sms.friend'), () => {
          st.friend = true;
          sfx.tap();
          go('friend');
        }, 'btn'),
        primary(t('dp.cu.sms.later'), () => {
          sfx.tap();
          go('late');
        }, 'btn'),
      ),
    );
  };

  const sceneFriend = (art: HTMLElement, card: HTMLElement): void => {
    art.appendChild(
      h(
        'div',
        { class: 'cs-share' },
        person(YOU_LOOK, t('dp.cu.you')),
        h('div', { class: 'share-code' }, h('span', { class: 'ico', html: I.sms }), h('b', null, st.code)),
        person(FRIEND_LOOK, t('dp.cu.friend')),
      ),
    );
    card.append(
      h('h2', null, t('dp.cu.friend.title')),
      h('p', null, t('dp.cu.friend.text')),
      primary(t('ui.continue'), () => {
        sfx.ok();
        go('counter');
      }),
    );
  };

  const sceneLate = (art: HTMLElement, card: HTMLElement, enter: boolean): void => {
    art.appendChild(
      h(
        'div',
        { class: 'cs-days' },
        [1, 2, 3, 4].map((n) => h('div', { class: 'day' + (n === 4 ? ' gone' : '') }, h('b', null, t('dp.cu.day', n)), h('i', { class: 'ico', html: n === 4 ? I.ret : I.check }))),
      ),
    );
    if (enter) sfx.lost();
    card.append(
      h('h2', null, t('dp.cu.late.title')),
      h('p', null, t('dp.cu.late.text')),
      primary(t('dp.cu.late.back'), () => {
        sfx.tap();
        go('sms');
      }),
    );
  };

  const shopBack = (): HTMLElement =>
    h(
      'div',
      { class: 'cs-shelf' },
      [0, 1, 2, 3, 4, 5].map((i) => h('span', { html: parcelSvg((['S', 'M', 'L', 'M', 'S', 'M'] as const)[i], i) })),
    );

  const sceneCounter = (art: HTMLElement, card: HTMLElement): void => {
    const me = st.friend ? FRIEND_LOOK : YOU_LOOK;
    const staffSays = st.queue > 0 ? '' : st.codeOk ? t('dp.cu.counter.found') : st.codeErr ? t('dp.cu.counter.wrong') : t('dp.cu.counter.ask');
    art.classList.add('art-shop');
    art.append(
      shopBack(),
      h(
        'div',
        { class: 'cs-staff' },
        h('span', { class: 'cs-ava', html: personSvg(STAFF_LOOK, st.codeErr && !st.codeOk ? 'ok' : 'happy') }),
        staffSays ? h('div', { class: 'cs-says' + (st.codeErr && !st.codeOk ? ' bad' : '') }, staffSays) : null,
        st.codeOk ? h('span', { class: 'cs-handed', html: parcelSvg('M', 1) }) : null,
      ),
      h('div', { class: 'cs-counter' }, h('span', null, st.point.id)),
      h(
        'div',
        { class: 'cs-queue' },
        st.queueLooks.slice(2 - st.queue).map((l) => person(l, '', 'q')),
        person(me, st.friend ? t('dp.cu.friend') : t('dp.cu.you'), 'me'),
      ),
    );
    if (st.queue > 0) {
      card.append(h('h2', null, t('dp.cu.counter.queue', st.queue)), h('p', null, t('dp.cu.counter.queueText')), h('div', { class: 'cs-wait' }, h('i')));
      sc.after(1150, () => {
        st.queue--;
        sfx.door();
        repaint();
      });
      return;
    }
    if (st.codeOk) {
      card.append(h('h2', null, t('dp.cu.counter.okTitle')), h('p', null, t('dp.cu.counter.okText')));
      sc.after(1100, () => go('pay'));
      return;
    }
    card.append(h('h2', null, t(st.friend ? 'dp.cu.counter.titleFriend' : 'dp.cu.counter.title')));
    if (st.peek) card.appendChild(smsBubble());
    else card.appendChild(h('p', null, t('dp.cu.counter.text')));
    const chips = h(
      'div',
      { class: 'code-chips' },
      st.codes.map((c) =>
        tap(h('button', { type: 'button', class: 'code-chip' }, c), () => {
          if (c === st.code) {
            st.codeOk = true;
            st.codeErr = false;
            sfx.scan();
            vibrate(15);
            repaint();
          } else {
            st.codeErr = true;
            sfx.bad();
            vibrate(60);
            repaint();
            const el = root.querySelector('.code-chips');
            if (el) shake(el as HTMLElement);
          }
        }),
      ),
    );
    card.appendChild(chips);
    card.appendChild(
      btn([h('span', { class: 'ico', html: I.sms }), t(st.peek ? 'dp.cu.counter.hide' : 'dp.cu.counter.peek')], () => {
        st.peek = !st.peek;
        sfx.tap();
        repaint();
      }, 'dp-link'),
    );
  };

  const cashGiven = (price: number): number => {
    for (const step of [50000, 100000, 500000]) {
      const g = Math.ceil(price / step) * step;
      if (g - price <= step * 0.6) return g;
    }
    return Math.ceil(price / 100000) * 100000;
  };

  const scenePay = (art: HTMLElement, card: HTMLElement): void => {
    const price = st.item.price;
    art.classList.add('art-shop');
    art.append(
      shopBack(),
      h('div', { class: 'cs-staff' }, h('span', { class: 'cs-ava', html: personSvg(STAFF_LOOK, 'happy') })),
      h('div', { class: 'cs-counter' }, h('span', null, st.point.id)),
      tap(
        h(
          'button',
          { type: 'button', class: 'cs-parcel' + (st.payBy && !st.checked ? ' pulse' : '') + (st.payBy ? ' paid' : '') },
          h('span', { html: parcelSvg('L', 1) }),
          h('em', { class: 'ico', html: st.payBy ? I.check : I.lock }),
        ),
        () => {
          if (!st.payBy) {
            sfx.bad();
            const el = root.querySelector('.cs-card');
            if (el) shake(el as HTMLElement);
            return;
          }
          if (st.checked) return;
          st.checked = true;
          sfx.ok();
          repaint();
        },
      ),
    );
    if (!st.payBy) {
      const pay = (by: 'cash' | 'card'): void => {
        st.payBy = by;
        if (by === 'cash') sfx.cash();
        else sfx.scan();
        vibrate(20);
        repaint();
      };
      card.append(
        h('span', { class: 'dp-kicker' }, t('dp.cod')),
        h('h2', { class: 'price' }, som(price)),
        h('p', null, t('dp.cu.pay.text')),
        h(
          'div',
          { class: 'cs-two' },
          primary([h('span', { class: 'ico', html: I.cash }), t('dp.cu.pay.cash')], () => pay('cash'), 'btn btn-primary btn-lg'),
          primary([h('span', { class: 'ico', html: I.card }), t('dp.cu.pay.card')], () => pay('card'), 'btn btn-primary btn-lg'),
        ),
      );
      return;
    }
    const change = cashGiven(price) - price;
    const paidLine = st.payBy === 'card' ? t('dp.cu.pay.byCard') : change > 0 ? t('dp.cu.pay.byCash', som(cashGiven(price)), som(change)) : t('dp.cu.pay.exact');
    if (!st.checked) {
      card.append(
        h('h2', null, t('dp.cu.pay.done')),
        h('p', null, paidLine),
        h('p', { class: 'cs-tip' }, t('dp.cu.pay.check')),
        primary(t('dp.cu.pay.checkBtn'), () => {
          st.checked = true;
          sfx.ok();
          repaint();
        }),
      );
      return;
    }
    card.append(
      h('h2', null, t('dp.cu.pay.checked')),
      h(
        'div',
        { class: 'checks' },
        h('div', null, h('span', { class: 'ico', html: I.check }), t('dp.cu.pay.c1')),
        h('div', null, h('span', { class: 'ico', html: I.check }), t('dp.cu.pay.c2')),
      ),
      primary([t('dp.cu.pay.home'), h('span', { class: 'ico', html: I.arrow })], () => {
        sfx.ok();
        go('unbox');
      }),
    );
  };

  const sceneUnbox = (art: HTMLElement, card: HTMLElement): void => {
    const have = d.collection.filter((id) => ITEMS.some((x) => x.id === id)).length;
    if (st.opened) {
      art.append(
        h(
          'div',
          { class: 'cs-reveal rare-' + st.item.rare },
          h('span', { class: 'rays' }),
          h('span', { class: 'reveal-art', html: ITEM_ART[st.item.id] }),
          h('span', { class: 'reveal-box', html: unboxSvg(3) }),
        ),
      );
      const bar = h('i');
      bar.style.width = Math.round((have / ITEMS.length) * 100) + '%';
      card.append(
        h('div', { class: 'row' }, h('span', { class: 'dp-tag rare-' + st.item.rare }, t(RARE_KEY[st.item.rare])), st.isNew ? h('span', { class: 'dp-tag new' }, t('dp.cu.unbox.new')) : h('span', { class: 'dp-tag' }, t('dp.cu.unbox.dup'))),
        h('h2', null, tr(st.item.name)),
        h('div', { class: 'col-head' }, h('b', null, t('dp.cu.unbox.col', have, ITEMS.length)), h('div', { class: 'dp-bar' }, bar)),
        primary(t('ui.continue'), () => {
          sfx.ok();
          go('rate');
        }),
      );
      return;
    }
    const box = tap(h('button', { type: 'button', class: 'cs-box pulse', 'aria-label': t('dp.cu.unbox.title'), html: unboxSvg(st.taps) }), () => {
      st.taps++;
      vibrate(20);
      if (st.taps >= 3) {
        st.opened = true;
        st.isNew = !d.collection.includes(st.item.id);
        if (st.isNew) {
          d.collection.push(st.item.id);
          persist();
        }
        sfx.fanfare();
        confetti(fx, st.item.rare === 2 ? 60 : 32);
        repaint();
        return;
      }
      sfx.paper();
      box.innerHTML = unboxSvg(st.taps);
      shake(box);
      dots.forEach((x, i) => x.classList.toggle('on', i < st.taps));
    });
    art.appendChild(box);
    const dots = [0, 1, 2].map((i) => h('i', { class: i < st.taps ? 'on' : '' }));
    card.append(h('h2', null, t('dp.cu.unbox.title')), h('p', null, t('dp.cu.unbox.text')), h('div', { class: 'tap-dots' }, dots));
  };

  const sceneRate = (art: HTMLElement, card: HTMLElement): void => {
    art.append(
      h(
        'div',
        { class: 'cs-rate' },
        h('span', { class: 'cs-ava big', html: personSvg(STAFF_LOOK, 'happy') }),
        h('b', null, st.point.id),
        h('span', null, tr(st.point.name)),
      ),
    );
    const stars = h(
      'div',
      { class: 'rate-stars' },
      [1, 2, 3, 4, 5].map((n) =>
        tap(h('button', { type: 'button', class: 'rate-star' + (n <= st.stars ? ' on' : ''), 'aria-label': String(n), html: I.star }), () => {
          st.stars = n;
          sfx.coin();
          vibrate(15);
          repaint();
        }),
      ),
    );
    card.append(h('h2', null, t(st.stars ? 'dp.cu.rate.thanks' : 'dp.cu.rate.title')), h('p', null, t(st.stars ? 'dp.cu.rate.thanksText' : 'dp.cu.rate.text')), stars);
    const next = primary(t('ui.continue'), () => {
      sfx.ok();
      go('send');
    });
    next.disabled = !st.stars;
    card.appendChild(next);
  };

  const routeOf = (id: SendRoute['id']): SendRoute => SEND_ROUTES.find((x) => x.id === id) ?? SEND_ROUTES[2];
  const priceOf = (r: SendRoute): number => (st.online ? r.online : r.walkIn);

  const sceneSend = (art: HTMLElement, card: HTMLElement): void => {
    const palPlace = tr(DISTRICTS[st.palDistrict].name);
    art.classList.add('art-send');
    art.append(
      h(
        'div',
        { class: 'cs-share' },
        person(YOU_LOOK, tr(DISTRICTS[0].name)),
        h('div', { class: 'share-gift' }, h('span', { html: parcelSvg('M', 4, false, 'depo') }), h('i')),
        person(FRIEND_LOOK, palPlace),
      ),
    );
    card.classList.add('card-send');
    card.append(h('h2', null, t('dp.cu.send.title', tr(st.pal.name))), h('p', null, t('dp.cu.send.text', palPlace)));
    card.appendChild(
      h(
        'div',
        { class: 'seg' },
        (['online', 'walk'] as const).map((m) =>
          tap(h('button', { type: 'button', class: 'seg-btn' + ((m === 'online') === st.online ? ' on' : '') }, t(m === 'online' ? 'dp.cu.send.online' : 'dp.cu.send.walk')), () => {
            if ((m === 'online') === st.online) return;
            st.online = m === 'online';
            sfx.tap();
            repaint();
          }),
        ),
      ),
    );
    card.appendChild(
      h(
        'div',
        { class: 'routes' },
        SEND_ROUTES.map((r) =>
          tap(
            h(
              'button',
              { type: 'button', class: 'route' + (r.id === st.route ? ' on' : '') },
              h('span', { class: 'route-ico' }, h('span', { class: 'ico', html: r.id === 'p2p' ? I.pin : I.home }), h('span', { class: 'ico sm', html: I.arrow }), h('span', { class: 'ico', html: r.id === 'd2d' ? I.home : I.pin })),
              h('span', { class: 'route-main' }, h('b', null, t('dp.cu.route.' + r.id)), h('span', null, t('dp.cu.route.' + r.id + '.s'))),
              h('span', { class: 'route-price' }, h('b', null, som(priceOf(r))), r.id === 'p2p' ? h('em', null, t('dp.cu.send.cheapest')) : st.online ? h('s', null, som(r.walkIn)) : null),
            ),
            () => {
              if (st.route === r.id) return;
              st.route = r.id;
              sfx.tap();
              repaint();
            },
          ),
        ),
      ),
    );
    card.appendChild(
      primary(t('dp.cu.send.go', som(priceOf(routeOf(st.route)))), () => {
        sfx.cash();
        go('weigh');
      }),
    );
  };

  const sceneWeigh = (art: HTMLElement, card: HTMLElement): void => {
    const door = st.route !== 'p2p';
    art.classList.add('art-shop');
    art.append(
      shopBack(),
      h('div', { class: 'cs-staff' }, h('span', { class: 'cs-ava', html: personSvg(door ? COURIER_LOOK : STAFF_LOOK, 'happy') })),
      h('div', { class: 'cs-counter' }, h('span', null, door ? 'Fargo' : st.point.id)),
      h(
        'div',
        { class: 'cs-scale' + (st.weighStep > 0 ? ' on' : '') },
        h('span', { class: 'scale-box', html: parcelSvg('M', 4, st.weighStep >= 2, 'depo') }),
        h('span', { class: 'scale-plate' }),
        h('span', { class: 'scale-disp' }, st.weighStep > 0 ? kg(st.weight) : '0,0'),
      ),
    );
    if (st.weighStep >= 2) {
      art.appendChild(
        h('div', { class: 'cs-label' + (st.weighStep === 2 ? ' printing' : '') }, h('b', null, st.route === 'd2d' ? tr(DISTRICTS[st.palDistrict].name) : st.destPoint), h('span', null, st.track), h('i', { class: 'barcode' })),
      );
    }
    if (st.weighStep === 0) {
      card.append(
        h('h2', null, t(door ? 'dp.cu.weigh.titleDoor' : 'dp.cu.weigh.title')),
        h('p', null, t(door ? 'dp.cu.weigh.textDoor' : 'dp.cu.weigh.text')),
        primary([h('span', { class: 'ico', html: I.scale }), t('dp.cu.weigh.btn')], () => {
          st.weighStep = 1;
          sfx.bump();
          vibrate(15);
          repaint();
        }),
      );
      return;
    }
    if (st.weighStep < 3) {
      card.append(h('h2', null, t(st.weighStep === 1 ? 'dp.cu.weigh.weighed' : 'dp.cu.weigh.label', kg(st.weight))), h('p', null, t('dp.cu.weigh.wait')), h('div', { class: 'cs-wait' }, h('i')));
      sc.after(st.weighStep === 1 ? 900 : 1000, () => {
        st.weighStep++;
        sfx.paper();
        repaint();
      });
      return;
    }
    card.append(
      h('span', { class: 'dp-kicker' }, t('dp.cu.weigh.code')),
      h('h2', { class: 'price' }, st.track),
      h('p', null, t('dp.cu.weigh.done')),
      primary([h('span', { class: 'ico', html: I.truck }), t('dp.cu.weigh.track')], () => {
        sfx.ok();
        go('track');
      }),
    );
  };

  const sceneTrack = (art: HTMLElement, card: HTMLElement): void => {
    const last = st.route === 'd2d' ? t('dp.cu.track.4door') : t('dp.cu.track.4', st.destPoint);
    const first = st.route === 'p2p' ? t('dp.cu.track.1', st.point.id) : t('dp.cu.track.1door');
    const steps = [first, t('dp.cu.track.2'), t('dp.cu.track.3'), last];
    const n = st.trackStep;
    const pct = Math.min(100, (n / 3) * 100);
    art.classList.add('art-track');
    const van = h('span', { class: 'track-van', html: I.truck });
    van.style.left = pct + '%';
    const fill = h('i');
    fill.style.width = pct + '%';
    art.append(
      h(
        'div',
        { class: 'cs-track' },
        h('div', { class: 'track-ends' }, person(YOU_LOOK, tr(DISTRICTS[0].name)), person(FRIEND_LOOK, tr(DISTRICTS[st.palDistrict].name))),
        h('div', { class: 'track-line' }, fill, van, [0, 1, 2, 3].map((i) => h('em', { class: i <= n ? 'on' : '', style: { left: (i / 3) * 100 + '%' } }))),
        h('div', { class: 'track-code' }, st.track),
      ),
    );
    card.append(
      h('h2', null, t(n >= 4 ? 'dp.cu.track.done' : 'dp.cu.track.title')),
      h(
        'div',
        { class: 'timeline' },
        steps.map((s, i) => h('div', { class: 'tl' + (i < n || n >= 4 ? ' done' : i === n ? ' now' : '') }, h('span', { class: 'tl-dot' }, i < n || n >= 4 ? h('span', { class: 'ico', html: I.check }) : null), h('span', null, s))),
      ),
    );
    if (n < 4) {
      sc.after(n === 0 ? 900 : 1000, () => {
        st.trackStep++;
        if (st.trackStep >= 4) sfx.fanfare();
        else sfx.nav();
        repaint();
      });
      card.appendChild(h('div', { class: 'cs-wait' }, h('i')));
      return;
    }
    card.append(
      h('div', { class: 'pal-says' }, h('span', { class: 'cs-ava', html: personSvg(FRIEND_LOOK, 'happy') }), h('p', null, h('b', null, tr(st.pal.name) + ': '), t('dp.cu.track.thanks'))),
      primary(t('dp.cu.track.finish'), () => {
        d.customerDone += 1;
        persist();
        sfx.ok();
        go('end');
      }),
    );
  };

  const sceneEnd = (art: HTMLElement, card: HTMLElement, enter: boolean): void => {
    const have = d.collection.filter((id) => ITEMS.some((x) => x.id === id)).length;
    const cheapest = SEND_ROUTES[2];
    const paid = priceOf(routeOf(st.route));
    const best = cheapest.online;
    const dear = SEND_ROUTES[0].walkIn;
    art.classList.add('art-end');
    art.append(
      h('div', { class: 'end-item rare-' + st.item.rare }, h('span', { class: 'rays' }), h('span', { class: 'reveal-art', html: ITEM_ART[st.item.id] })),
      h('h1', null, t('dp.cu.end.title')),
    );
    if (enter) {
      confetti(fx, 30);
      sfx.fanfare();
    }
    const bar = h('i');
    bar.style.width = Math.round((have / ITEMS.length) * 100) + '%';
    card.classList.add('card-end');
    card.append(
      h(
        'div',
        { class: 'facts' },
        h('div', null, h('span', { class: 'ico', html: I.sms }), t('dp.cu.end.f1')),
        h('div', null, h('span', { class: 'ico', html: I.pin }), paid <= best ? t('dp.cu.end.saved', som(dear - paid)) : t('dp.cu.end.couldSave', som(paid - best))),
        h('div', null, h('span', { class: 'ico', html: I.clock }), t('dp.cu.end.f3')),
      ),
      btn(
        [h('span', { class: 'col-mini' }, h('b', null, t('dp.cu.unbox.col', have, ITEMS.length)), h('div', { class: 'dp-bar' }, bar)), h('span', { class: 'ico', html: I.grid })],
        () => {
          sfx.tap();
          openCollection(stage.parentElement ?? stage);
        },
        'col-open',
      ),
      primary([svg(ICON.play), t(have < ITEMS.length ? 'dp.cu.end.again' : 'dp.cu.end.againFull')], () => {
        st = newStory();
        sfx.ok();
        go('order');
      }),
      h(
        'div',
        { class: 'cs-two' },
        h('a', { class: 'btn', href: links.fargo(), target: '_blank', rel: 'noopener' }, h('span', { class: 'ico', html: I.pin }), t('dp.cu.end.find')),
        primary(t('dp.cu.end.staff'), () => {
          sfx.tap();
          nav.shop();
        }, 'btn'),
      ),
      h(
        'section',
        { class: 'cta-card' },
        h('b', null, t('dp.cta.title2')),
        h('p', null, t('dp.cta.text')),
        h('a', { class: 'dp-btn dp-btn-dark', href: links.openPoint(), target: '_blank', rel: 'noopener' }, t('dp.cta.open'), h('span', { class: 'ico', html: I.arrow })),
      ),
      btn([svg(ICON.share), t('ui.share')], () => {
        sfx.tap();
        void invite(t('dp.cu.end.share', tr(st.item.name), have, ITEMS.length));
      }, 'dp-link'),
    );
  };

  // ---- Frame -----------------------------------------------------------------------------------

  function show(next: Scene, enter: boolean): void {
    if (dead) return;
    sc.dispose();
    sc = makeScope();
    scene = next;
    clear(root);
    const idx = Math.max(0, STEPS.indexOf(next === 'friend' || next === 'late' ? 'sms' : next));
    const prog = h('i');
    prog.style.width = Math.round(((idx + 1) / STEPS.length) * 100) + '%';
    const art = h('div', { class: 'cs-art' });
    const card = h('div', { class: 'cs-card' });
    const body = h('div', { class: 'cs-body scene-' + next + (enter ? ' enter' : '') }, art, card);
    root.append(topBar(nav.role), h('div', { class: 'cs-progress' }, prog), body);
    switch (next) {
      case 'order':
        sceneOrder(art, card);
        break;
      case 'map':
        sceneMap(art, card);
        break;
      case 'sms':
        sceneSms(art, card, enter);
        break;
      case 'friend':
        sceneFriend(art, card);
        break;
      case 'late':
        sceneLate(art, card, enter);
        break;
      case 'counter':
        sceneCounter(art, card);
        break;
      case 'pay':
        scenePay(art, card);
        break;
      case 'unbox':
        sceneUnbox(art, card);
        break;
      case 'rate':
        sceneRate(art, card);
        break;
      case 'send':
        sceneSend(art, card);
        break;
      case 'weigh':
        sceneWeigh(art, card);
        break;
      case 'track':
        sceneTrack(art, card);
        break;
      case 'end':
        sceneEnd(art, card, enter);
        break;
    }
  }

  show('order', true);
  const offLang = onLang(() => repaint());

  return () => {
    dead = true;
    offLang();
    sc.dispose();
    root.remove();
    fx.remove();
  };
}
