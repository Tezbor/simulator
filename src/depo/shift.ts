// One shift behind the counter of a Depo+ point: receive from the courier, shelve,
// hand out by code, give change, accept parcels to send, close the till.
import { clamp, clear, h, pick, randInt, vibrate } from '../shared/dom';
import { reached } from '../shared/count';
import { clock, dec, km, onLang, som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { countUp, langButton, sheet, soundButton, type Sheet } from '../shared/ui';
import {
  COURIER_NAMES,
  DISTRICTS,
  EXTRA_PER_KG,
  FEES,
  NAMES,
  NOTES,
  POINTS,
  SEND_PRICE,
  SHIFT_CFG,
  SIZE_KG,
  comboMult,
  districtOf,
  kg,
  noteLabel,
  pointId,
  rankOf,
  rating,
  type Day,
  type Size,
  type Tri,
} from './data';
import { BOX_LOOKS, COURIER_LOOK, HELPER_LOOK, I, parcelSvg, personSvg, qrSvg, randomLook, type Look, type Mood } from './art';
import { confetti, floater, fly, makeScope, pop, shake, tap } from './fx';

export interface ShiftResult {
  points: number;
  stars: number;
  handed: number;
  sent: number;
  received: number;
  lost: number;
  avgWait: number;
  money: number;
  fees: { handout: number; cod: number; send: number; receive: number; akt: number };
  tillDiff: number;
  codCount: number;
  bestCombo: number;
  errors: number;
}

type Kind = 'courier' | 'pickup' | 'walkin' | 'booked' | 'return';
type Phase = 'tutorial' | 'open' | 'lastcall' | 'till' | 'over';
type ShelfSize = 'S' | 'M' | 'L';

interface Parcel {
  id: number;
  code: string;
  size: Size;
  look: number;
  claimed: boolean;
  scanned: boolean;
  flag: '' | 'extra' | 'xl';
}

interface Slot {
  id: string;
  size: ShelfSize;
  parcel: Parcel | null;
  shown: Parcel | null;
  el: HTMLButtonElement;
  box: HTMLElement;
}

interface Line {
  p: Parcel;
  state: 'wait' | 'ok' | 'missing' | 'refused';
}

interface Opt {
  id: string;
  m: number;
}

interface Visitor {
  id: number;
  kind: Kind;
  name: Tri;
  look: Look;
  step: string;
  patience: number;
  max: number;
  waited: number;
  errors: number;
  helped: boolean;
  gone: boolean;
  mood: Mood;
  t0: number;
  hinted: boolean;
  el: HTMLButtonElement | null;
  bar: HTMLElement | null;
  ava: HTMLElement | null;
  // hand out
  parcel: Parcel | null;
  qr: boolean;
  wrong: string;
  retold: boolean;
  typed: string;
  cod: number;
  given: number;
  change: number[];
  // send
  weight: number;
  size: ShelfSize;
  boxLook: number;
  weighed: boolean;
  dest: number;
  opts: Opt[];
  best: number;
  price: number;
  bookedKg: number;
  extra: number;
  // courier
  lines: Line[];
  pile: Parcel[];
  extraSeen: boolean;
}

const ORDER: Record<Size, number> = { S: 0, M: 1, L: 2, XL: 3 };
const fits = (p: Size, s: ShelfSize): boolean => ORDER[p] <= ORDER[s];
const r1 = (v: number): number => Math.round(v * 10) / 10;
const rand = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function playShift(
  stage: HTMLElement,
  day: Day,
  cb: { done: (r: ShiftResult) => void; quit: () => void },
): () => void {
  const sc = makeScope();
  const d = save().depo;
  const rank = rankOf(d.shopXp);
  const cfg = SHIFT_CFG[rank];
  const firstEver = !d.tutorialDone;
  const shiftNo = d.shopShifts;
  const duration = firstEver ? cfg.duration - 25 : cfg.duration;
  const home = districtOf(d.pointName);
  const courierName = pick(COURIER_NAMES);

  // ---- State -----------------------------------------------------------------------------------

  let phase: Phase = firstEver ? 'tutorial' : 'open';
  let time = 0; // seconds the door has been open
  let clockT = 0; // runs whenever the game is not paused
  let paused = false;
  let nextId = 1;
  const slots: Slot[] = [];
  const out: Parcel[] = [];
  const queue: Visitor[] = [];
  let courier: Visitor | null = null;
  let active: Visitor | null = null;
  let held: Parcel | null = null;
  let combo = 0;
  let spawnIn = firstEver ? 1e9 : 4.5;
  let courierVisits = 0;
  let lastCourierAt = 0;
  let rushOn = false;
  let rushDone = false;
  let helperBusy: Visitor | null = null;
  let helperT = 0;
  let helperCool = 0;
  let pauseSheet: Sheet | null = null;
  let tillSheet: Sheet | null = null;
  const script: string[] = firstEver || shiftNo === 0 ? ['cod', 'walkin', 'qr', 'booked', 'cod', 'pickup', 'walkin'] : [];
  const usedCodes = new Set<string>();
  const pending: { at: number; fn: () => void }[] = [];
  const stats = {
    points: 0,
    money: 0,
    handed: 0,
    sent: 0,
    received: 0,
    lost: 0,
    served: 0,
    waitSum: 0,
    errors: 0,
    bestCombo: 0,
    codCount: 0,
    ratings: [] as number[],
    fees: { handout: 0, cod: 0, send: 0, receive: 0, akt: 0 },
  };
  const ledger = { expected: 0, actual: 0 };

  const later = (sec: number, fn: () => void): void => {
    pending.push({ at: clockT + sec, fn });
  };

  // ---- Skeleton --------------------------------------------------------------------------------

  const elClock = h('b', null, '09:00');
  const elPoint = h('span', null, d.pointName);
  const elStars = h('b', null, rating(5));
  const elMoney = h('b', null, som(0));
  const elTime = h('i');
  const elCombo = h('div', { class: 'shop-combo hidden' });
  const fx = h('div', { class: 'dp-fx' });
  const elSay = h('div', { class: 'shop-say' });
  const wall = h('div', { class: 'shop-wall' });
  const dock = h('div', { class: 'shop-dock' }, h('span', { class: 'dock-door', html: I.door }));
  const queueEl = h('div', { class: 'shop-queue' });
  const panel = h('div', { class: 'shop-panel' });
  const helperEl = cfg.helper
    ? tap(
        h(
          'button',
          { type: 'button', class: 'shop-helper' },
          h('span', { class: 'vis-ava', html: personSvg(HELPER_LOOK, 'happy') }),
          h('span', { class: 'helper-ring' }, h('i')),
        ),
        () => useHelper(),
      )
    : null;
  const hud = h(
    'div',
    { class: 'shop-hud' },
    tap(h('button', { type: 'button', class: 'dp-round', 'aria-label': t('dp.pause'), html: I.pause }), () => pause()),
    h('div', { class: 'desk-clock' }, elClock, elPoint),
    h('div', { class: 'desk-stars' }, h('span', { class: 'ico', html: I.star }), elStars),
    h('div', { class: 'desk-money' }, elMoney),
  );
  const root = h(
    'div',
    { class: 'shop' },
    hud,
    h('div', { class: 'shop-timebar' }, elTime),
    h('div', { class: 'shop-scene' }, wall, elCombo, h('div', { class: 'shop-floor' }, dock, queueEl, helperEl), elSay),
    panel,
    fx,
  );
  stage.appendChild(root);

  // ---- The wall --------------------------------------------------------------------------------

  const outBoxes = h('span', { class: 'out-boxes' });
  const outCount = h('b', { class: 'out-count' }, '0');
  const outEl = tap(
    h('button', { type: 'button', class: 'slot slot-out' }, h('span', { class: 'slot-tag' }, 'OUT'), outBoxes, outCount),
    () => onOut(),
  );
  const outSub = h('span', { class: 'out-sub' }, t('dp.out.sub'));
  outEl.appendChild(outSub);

  const buildWall = (): void => {
    const rows: [string, ShelfSize, number][] = [
      ['A', 'S', cfg.s],
      ['B', 'M', cfg.m],
      ['C', 'L', cfg.l],
    ];
    for (const [letter, size, n] of rows) {
      const row = h('div', { class: 'shelf-row shelf-' + size });
      for (let i = 1; i <= n; i++) {
        const box = h('span', { class: 'slot-box' });
        const el = h(
          'button',
          { type: 'button', class: 'slot slot-' + size },
          h('span', { class: 'slot-tag' }, letter + i),
          h('span', { class: 'slot-size' }, size),
          box,
        );
        const s: Slot = { id: letter + i, size, parcel: null, shown: null, el, box };
        tap(el, () => onSlot(s));
        slots.push(s);
        row.appendChild(el);
      }
      if (size === 'L') row.appendChild(outEl);
      wall.appendChild(row);
    }
  };

  const freeSlots = (size?: ShelfSize): Slot[] => slots.filter((s) => !s.parcel && (!size || s.size === size));

  const suggest = (size: Size): Slot | null => {
    if (size === 'XL') return null;
    const exact = slots.find((s) => !s.parcel && s.size === size);
    if (exact) return exact;
    return slots.find((s) => !s.parcel && fits(size, s.size)) ?? null;
  };

  const slotOf = (p: Parcel | null): Slot | null => (p ? (slots.find((s) => s.parcel === p) ?? null) : null);

  const paintWall = (): void => {
    let hint: Slot | null = null;
    let outHint = false;
    const ok = new Set<Slot>();
    const a = active;
    if (a && a.kind === 'courier' && held && !held.flag) {
      hint = suggest(held.size);
      for (const s of slots) if (!s.parcel && fits(held.size, s.size)) ok.add(s);
    }
    if (a && a.kind === 'pickup' && a.step === 'find' && a.hinted) hint = slotOf(a.parcel);
    if (a && a.step === 'out') outHint = true;
    for (const s of slots) {
      s.el.classList.toggle('full', !!s.parcel);
      s.el.classList.toggle('hint', s === hint);
      s.el.classList.toggle('fits', ok.has(s) && s !== hint);
      if (s.shown !== s.parcel) {
        s.shown = s.parcel;
        s.box.innerHTML = s.parcel ? parcelSvg(s.parcel.size, s.parcel.look) : '';
        if (s.parcel) pop(s.box);
      }
    }
    outEl.classList.toggle('hint', outHint);
    outCount.textContent = String(out.length);
    outEl.classList.toggle('full', out.length > 0);
    const want = Math.min(3, out.length);
    while (outBoxes.children.length > want) outBoxes.lastChild!.remove();
    while (outBoxes.children.length < want) {
      const p = out[outBoxes.children.length];
      outBoxes.appendChild(h('span', { class: 'out-box', html: parcelSvg(p.size === 'XL' ? 'L' : p.size, p.look, true) }));
    }
  };

  // ---- Parcels ---------------------------------------------------------------------------------

  const newCode = (): string => {
    for (;;) {
      const c = String(randInt(1000, 9999));
      if (usedCodes.has(c)) continue;
      if (/^(\d)\1\1\1$/.test(c)) continue;
      usedCodes.add(c);
      return c;
    }
  };

  const newParcel = (size: Size, flag: Parcel['flag'] = ''): Parcel => ({
    id: nextId++,
    code: newCode(),
    size,
    look: randInt(0, BOX_LOOKS - 1),
    claimed: false,
    scanned: false,
    flag,
  });

  const stock = (): number => slots.filter((s) => s.parcel && !s.parcel.claimed).length;

  // ---- Feedback --------------------------------------------------------------------------------

  let sayTimer = 0;
  const say = (text: string, kind: 'good' | 'bad' | 'info' = 'info', ms = 1700): void => {
    elSay.textContent = text;
    elSay.className = 'shop-say show say-' + kind;
    window.clearTimeout(sayTimer);
    sayTimer = window.setTimeout(() => {
      elSay.classList.remove('show');
    }, ms);
  };

  const banner = (title: string, sub: string, cls = ''): void => {
    const b = h('div', { class: 'shop-banner ' + cls }, h('b', null, title), h('span', null, sub));
    fx.appendChild(b);
    sc.after(2300, () => b.remove());
  };

  const paintHud = (): void => {
    const frac = clamp(time / duration, 0, 1);
    elClock.textContent = clock(9 * 60 + Math.floor((frac * 9 * 60) / 5) * 5);
    elTime.style.width = (frac * 100).toFixed(1) + '%';
    const rs = stats.ratings;
    elStars.textContent = rating(rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 5);
  };

  const paintCombo = (): void => {
    const m = comboMult(combo);
    if (combo >= 2) {
      elCombo.classList.remove('hidden');
      clear(elCombo);
      elCombo.append(h('span', { class: 'ico', html: I.fire }), t('dp.combo', combo), h('b', null, '×' + rating(m)));
      pop(elCombo);
    } else {
      elCombo.classList.add('hidden');
    }
  };

  const earn = (amount: number, key: keyof typeof stats.fees, at: Element | null): void => {
    const from = stats.money;
    stats.money += amount;
    stats.fees[key] += amount;
    countUp(elMoney, from, stats.money, som, 500);
    pop(elMoney.parentElement!);
    if (at) floater(fx, '+' + som(amount), at, 'float-money');
  };

  const fault = (v: Visitor | null, key: string, at?: HTMLElement): void => {
    if (v) v.errors++;
    stats.errors++;
    if (combo > 0) {
      combo = 0;
      paintCombo();
    }
    sfx.bad();
    vibrate(70);
    say(t(key), 'bad', 2200);
    shake(at ?? panel);
  };

  // ---- Visitors --------------------------------------------------------------------------------

  const newVisitor = (kind: Kind): Visitor => {
    const nm = pick(NAMES);
    const pat = cfg.patience * rand(0.88, 1.12);
    return {
      id: nextId++,
      kind,
      name: nm.name,
      look: randomLook(nm.f),
      step: '',
      patience: pat,
      max: pat,
      waited: 0,
      errors: 0,
      helped: false,
      gone: false,
      mood: 'ok',
      t0: 0,
      hinted: false,
      el: null,
      bar: null,
      ava: null,
      parcel: null,
      qr: false,
      wrong: '',
      retold: false,
      typed: '',
      cod: 0,
      given: 0,
      change: [],
      weight: 0,
      size: 'S',
      boxLook: randInt(0, BOX_LOOKS - 1),
      weighed: false,
      dest: 0,
      opts: [],
      best: 0,
      price: 0,
      bookedKg: 0,
      extra: 0,
      lines: [],
      pile: [],
      extraSeen: false,
    };
  };

  const setCod = (v: Visitor): void => {
    const hard = rank >= 1;
    const changes = hard
      ? [0, 3000, 4000, 6000, 7000, 8000, 11000, 12000, 13000, 15000, 17000, 23000, 26000, 35000]
      : [0, 1000, 2000, 5000, 3000, 6000, 7000, 10000, 12000, 15000, 20000];
    const ch = pick(changes);
    const given = pick(ch > 30000 ? [100000, 200000] : [50000, 100000, 100000, 200000]);
    v.given = given;
    v.cod = given - ch;
    if (ch === 0) {
      v.cod = pick([40000, 65000, 90000, 120000, 150000]);
      v.given = v.cod;
    }
  };

  const swapCode = (code: string): string => {
    for (let i = 0; i < 3; i++) {
      if (code[i] !== code[i + 1]) {
        const w = code.slice(0, i) + code[i + 1] + code[i] + code.slice(i + 2);
        if (!usedCodes.has(w) && w[0] !== '0') return w;
      }
    }
    return code.slice(0, 3) + String((Number(code[3]) + 1) % 10);
  };

  const makePickup = (o: { cod?: boolean; qr?: boolean; wrong?: boolean } = {}): Visitor | null => {
    const list = slots.filter((s) => s.parcel && !s.parcel.claimed);
    if (!list.length) return null;
    const p = pick(list).parcel!;
    p.claimed = true;
    const v = newVisitor('pickup');
    v.parcel = p;
    v.qr = o.qr ?? Math.random() < 0.36;
    if (o.cod ?? Math.random() < day.cod) setCod(v);
    if (o.wrong) {
      v.wrong = swapCode(p.code);
      v.qr = false;
    }
    v.step = 'code';
    return v;
  };

  const otherDistrict = (not: number[]): number => {
    for (;;) {
      const i = randInt(0, DISTRICTS.length - 1);
      if (DISTRICTS[i] !== home && !not.includes(i)) return i;
    }
  };

  const makeWalkin = (): Visitor => {
    const v = newVisitor('walkin');
    v.size = pick<ShelfSize>(['S', 'S', 'M', 'M', 'L']);
    v.weight = r1(v.size === 'S' ? rand(0.3, 1.9) : v.size === 'M' ? rand(2.4, 9.6) : rand(10.6, 23));
    v.dest = otherDistrict([]);
    const code = DISTRICTS[v.dest].code;
    const near = randInt(2, 9) * 100;
    const mid = near + randInt(7, 19) * 100;
    const far = mid + randInt(14, 40) * 100;
    const o2 = DISTRICTS[otherDistrict([v.dest])].code;
    const opts: Opt[] = [
      { id: pointId(code, randInt(2, 48)), m: near },
      { id: pointId(code, randInt(51, 97)), m: mid },
      { id: pointId(o2, randInt(2, 97)), m: far },
    ];
    v.opts = shuffle(opts);
    v.best = v.opts.findIndex((x) => x.m === near);
    v.price = SEND_PRICE[v.size];
    v.step = 'weigh';
    return v;
  };

  const makeBooked = (): Visitor => {
    const v = newVisitor('booked');
    v.bookedKg = pick([1, 2, 3, 5, 10]);
    const heavier = Math.random() < 0.45;
    v.weight = r1(heavier ? v.bookedKg + rand(0.4, 2.7) : v.bookedKg - rand(0.1, Math.min(0.8, v.bookedKg * 0.6)));
    v.extra = heavier ? Math.ceil(v.weight - v.bookedKg - 1e-9) * EXTRA_PER_KG : 0;
    v.size = v.weight <= SIZE_KG.S ? 'S' : v.weight <= SIZE_KG.M ? 'M' : 'L';
    v.dest = otherDistrict([]);
    v.opts = [{ id: pointId(DISTRICTS[v.dest].code, randInt(2, 97)), m: 0 }];
    v.step = 'scan';
    return v;
  };

  const makeReturn = (): Visitor => {
    const v = newVisitor('return');
    v.size = pick<ShelfSize>(['S', 'M']);
    v.step = 'scan';
    return v;
  };

  const wantIcon = (v: Visitor): string =>
    v.kind === 'courier' ? I.truck : v.kind === 'pickup' ? (v.cod ? I.cash : I.boxDown) : v.kind === 'walkin' ? I.send : v.kind === 'booked' ? I.qr : I.ret;

  const mountVisitor = (v: Visitor): void => {
    v.ava = h('span', { class: 'vis-ava', html: personSvg(v.look, v.mood) });
    v.bar = h('i');
    v.el = tap(
      h(
        'button',
        { type: 'button', class: 'vis vis-in vis-' + v.kind },
        v.ava,
        h('span', { class: 'vis-want', html: wantIcon(v) }),
        v.kind === 'courier' ? h('span', { class: 'vis-label' }, t('dp.courier')) : h('span', { class: 'vis-bar' }, v.bar),
      ),
      () => select(v),
    );
    (v.kind === 'courier' ? dock : queueEl).appendChild(v.el);
  };

  const paintQueue = (): void => {
    for (const v of [...queue, ...(courier ? [courier] : [])]) {
      if (!v.el) continue;
      v.el.classList.toggle('active', v === active);
      v.el.classList.toggle('helped', v.helped);
    }
    dock.classList.toggle('has', !!courier);
  };

  const enter = (v: Visitor): void => {
    queue.push(v);
    mountVisitor(v);
    sfx.door();
    if (!active) select(v);
    else paintQueue();
  };

  const select = (v: Visitor): void => {
    if (v.gone || phase === 'till' || phase === 'over') return;
    if (v.helped) {
      say(t('dp.helper.busy'), 'info');
      return;
    }
    if (active === v) return;
    held = null;
    active = v;
    if (v.kind === 'pickup' && v.step === 'find') v.t0 = clockT;
    sfx.tap();
    paintQueue();
    renderPanel();
    paintWall();
  };

  const autoSelect = (): void => {
    const next = queue.find((v) => !v.helped && !v.gone) ?? (courier && !courier.helped ? courier : null);
    active = null;
    held = null;
    if (next) {
      active = next;
      if (next.kind === 'pickup' && next.step === 'find') next.t0 = clockT;
    }
    paintQueue();
    renderPanel();
    paintWall();
  };

  const leave = (v: Visitor, mood: Mood): void => {
    v.gone = true;
    const i = queue.indexOf(v);
    if (i >= 0) queue.splice(i, 1);
    if (courier === v) courier = null;
    const el = v.el;
    if (el) {
      if (v.ava) v.ava.innerHTML = personSvg(v.look, mood);
      el.classList.remove('vis-in', 'active');
      el.classList.add(mood === 'happy' || mood === 'ok' ? 'vis-out' : 'vis-out-bad');
      sc.after(460, () => el.remove());
    }
    if (helperBusy === v) helperBusy = null;
    if (active === v) autoSelect();
    else paintQueue();
  };

  const finish = (v: Visitor): void => {
    const frac = clamp(v.patience / v.max, 0, 1);
    let stars = frac > 0.42 ? 5 : frac > 0.18 ? 4 : 3;
    stars = Math.max(1, stars - v.errors);
    stats.ratings.push(stars);
    stats.served++;
    reached('depo', 3);
    stats.waitSum += v.waited;
    if (v.errors === 0) {
      combo++;
      stats.bestCombo = Math.max(stats.bestCombo, combo);
    }
    const mult = comboMult(combo);
    const base =
      v.kind === 'pickup' ? POINTS.pickup + (v.cod ? POINTS.cod : 0) : v.kind === 'walkin' ? POINTS.walkin : v.kind === 'booked' ? POINTS.booked : POINTS.return;
    const pts = Math.round((base + POINTS.speed * frac) * mult);
    stats.points += pts;
    const at = v.el;
    if (v.kind === 'pickup') {
      earn(FEES.handout + (v.cod ? FEES.cod : 0), 'handout', at);
      if (v.cod) {
        stats.fees.handout -= FEES.cod;
        stats.fees.cod += FEES.cod;
      }
    } else {
      earn(FEES.send, 'send', at);
    }
    if (at) {
      const r = at.getBoundingClientRect();
      floater(fx, '+' + pts, { x: r.left + r.width / 2 + 34, y: r.top - 16 }, 'float-pts');
    }
    sfx.coin();
    vibrate(20);
    paintCombo();
    paintHud();
    leave(v, stars >= 4 ? 'happy' : stars === 3 ? 'ok' : 'sad');
    if (phase === 'tutorial') endTutorial();
  };

  const expire = (v: Visitor): void => {
    stats.lost++;
    stats.ratings.push(1);
    combo = 0;
    paintCombo();
    if (v.kind === 'pickup' && v.parcel) {
      if (slotOf(v.parcel)) v.parcel.claimed = false;
      else if (v.cod) ledger.expected += v.cod; // walked out with the parcel without paying
    }
    sfx.lost();
    say(t('dp.err.left'), 'bad', 2000);
    paintHud();
    leave(v, 'angry');
  };

  // ---- The courier -----------------------------------------------------------------------------

  const sendCourier = (): void => {
    if (courier || phase === 'till' || phase === 'over') return;
    const v = newVisitor('courier');
    v.name = courierName;
    v.look = COURIER_LOOK;
    v.patience = v.max = 1e9;
    courierVisits++;
    lastCourierAt = time;
    const tutorialVisit = phase === 'tutorial';
    const free: Record<ShelfSize, number> = { S: freeSlots('S').length, M: freeSlots('M').length, L: freeSlots('L').length };
    const total = free.S + free.M + free.L;
    // Bigger points get a fuller load, so there is always something to hand out.
    let n = tutorialVisit ? 3 : Math.min(total, randInt(rank >= 2 ? 4 : 3, 5), courierVisits === 1 || rank >= 1 ? 5 : 4);
    const sizes: Size[] = [];
    if (tutorialVisit) {
      sizes.push('S', 'M', 'L');
    } else {
      while (n-- > 0) {
        const can = (['S', 'M', 'L'] as ShelfSize[]).filter((z) => free[z] > 0);
        if (!can.length) break;
        const z = pick(can);
        free[z]--;
        sizes.push(z);
      }
    }
    const parcels = sizes.map((z) => newParcel(z));
    v.lines = parcels.map((p) => ({ p, state: 'wait' as const }));
    v.pile = parcels.slice();
    // Something is off with the load now and then.
    let odd: '' | 'missing' | 'extra' | 'xl' = '';
    if (!tutorialVisit && parcels.length >= 2) {
      if (shiftNo === 0 && courierVisits === 2) odd = 'missing';
      else if (shiftNo > 0 && Math.random() < 0.7) odd = pick(['missing', 'extra', 'xl'] as const);
    }
    if (odd === 'missing') {
      const lost = pick(v.pile);
      v.pile.splice(v.pile.indexOf(lost), 1);
      usedCodes.delete(lost.code);
    } else if (odd === 'extra') {
      v.pile.push(newParcel(pick<Size>(['S', 'M']), 'extra'));
    } else if (odd === 'xl') {
      const big = newParcel('XL', 'xl');
      v.pile.push(big);
      v.lines.push({ p: big, state: 'wait' });
    }
    shuffle(v.pile);
    v.step = v.pile.length ? 'receive' : 'confirm';
    courier = v;
    mountVisitor(v);
    sfx.offer();
    if (!v.lines.length) {
      // Nothing to bring (the shelves are full): he only takes what is going out.
      later(0.9, () => courierLeaves(v));
      paintQueue();
      return;
    }
    say(t('dp.say.courier'), 'info');
    if (!active) select(v);
    else paintQueue();
  };

  const courierLeaves = (v: Visitor): void => {
    if (v.gone) return;
    if (out.length && v.el) {
      const n = out.length;
      for (let i = 0; i < Math.min(n, 4); i++) {
        const p = out[i];
        sc.after(i * 90, () => fly(fx, parcelSvg(p.size, p.look, true), outEl, v.el!, 420, 40));
      }
      out.length = 0;
      sfx.whoosh();
      say(t('dp.say.outTaken', n), 'good');
      paintWall();
    }
    lastCourierAt = time;
    sc.after(420, () => leave(v, 'happy'));
  };

  const onPile = (p: Parcel): void => {
    const v = courier;
    if (!v || active !== v || v.step !== 'receive') return;
    held = p;
    if (!p.scanned) {
      p.scanned = true;
      sfx.scan();
      vibrate(12);
      const line = v.lines.find((l) => l.p === p);
      if (line) line.state = 'ok';
      if (p.flag === 'extra') {
        v.extraSeen = true;
        sfx.lost();
      }
    } else {
      sfx.tap();
    }
    renderPanel();
    paintWall();
  };

  const pileDone = (v: Visitor): void => {
    held = null;
    if (!v.pile.length) {
      v.step = 'confirm';
      for (const l of v.lines) if (l.state === 'wait') l.state = 'missing';
    }
    renderPanel();
    paintWall();
  };

  const refuseHeld = (): void => {
    const v = courier;
    const p = held;
    if (!v || !p) return;
    const room = slots.some((s) => !s.parcel && fits(p.size, s.size));
    if (!p.flag && room) {
      fault(null, 'dp.err.fits');
      return;
    }
    v.pile.splice(v.pile.indexOf(p), 1);
    const line = v.lines.find((l) => l.p === p);
    if (line) line.state = 'refused';
    if (p.flag) {
      stats.points += POINTS.akt;
      earn(FEES.akt, 'akt', v.el);
      sfx.ok();
      say(t(p.flag === 'extra' ? 'dp.ok.akt' : 'dp.ok.refused'), 'good');
    } else {
      sfx.tap();
      say(t('dp.ok.nospace'), 'info');
    }
    if (v.el) fly(fx, parcelSvg(p.size, p.look), panel, v.el, 360, 44);
    pileDone(v);
  };

  const confirmVisit = (akt: boolean): void => {
    const v = courier;
    if (!v || v.step !== 'confirm') return;
    const missing = v.lines.some((l) => l.state === 'missing');
    if (akt === missing) {
      stats.points += missing ? POINTS.akt : 40;
      if (missing) earn(FEES.akt, 'akt', v.el);
      sfx.ok();
      say(t(missing ? 'dp.ok.aktMissing' : 'dp.ok.received'), 'good');
    } else {
      fault(null, missing ? 'dp.err.missed' : 'dp.err.noDiff');
    }
    v.step = 'bye';
    if (active === v) renderPanel();
    const wasTutorial = phase === 'tutorial';
    courierLeaves(v);
    if (wasTutorial) later(0.9, () => tutorialCustomer());
  };

  // ---- Taps on the wall ------------------------------------------------------------------------

  const onSlot = (s: Slot): void => {
    const a = active;
    if (paused || !a) return;
    if (a.kind === 'courier' && a.step === 'receive') {
      const p = held;
      if (!p) {
        say(t('dp.say.scanFirst'), 'info');
        shake(s.el);
        return;
      }
      if (p.flag === 'extra') return fault(null, 'dp.err.notListed', s.el);
      if (p.flag === 'xl' || !fits(p.size, s.size)) return fault(null, 'dp.err.noFit', s.el);
      if (s.parcel) {
        say(t('dp.err.busy'), 'info');
        shake(s.el);
        return;
      }
      const src = panel.querySelector('.pile-box.held') ?? panel;
      fly(fx, parcelSvg(p.size, p.look), src, s.el, 300, 44);
      s.parcel = p;
      a.pile.splice(a.pile.indexOf(p), 1);
      stats.received++;
      const tidy = s.size === p.size;
      stats.points += POINTS.shelve + (tidy ? POINTS.tidy : 0);
      earn(FEES.receive, 'receive', s.el);
      sfx.paper();
      vibrate(10);
      if (!tidy) say(t('dp.say.untidy'), 'info');
      pileDone(a);
      return;
    }
    if (a.kind === 'pickup' && a.step === 'find') {
      if (s.parcel === a.parcel && a.parcel) {
        const p = a.parcel;
        s.parcel = null;
        stats.handed++;
        if (a.el) fly(fx, parcelSvg(p.size, p.look), s.el, a.el, 360, 44);
        sfx.whoosh();
        if (a.cod) {
          a.step = 'pay';
          renderPanel();
          paintWall();
        } else {
          paintWall();
          finish(a);
        }
      } else if (s.parcel) {
        fault(a, 'dp.err.wrongParcel', s.el);
      } else {
        shake(s.el);
      }
      return;
    }
    if (a.step === 'out') {
      say(t('dp.say.useOut'), 'info');
      shake(s.el);
      return;
    }
    shake(s.el);
  };

  const onOut = (): void => {
    const a = active;
    if (paused || !a) return;
    if (a.step !== 'out') {
      shake(outEl);
      return;
    }
    const p: Parcel = { id: nextId++, code: '', size: a.size, look: a.boxLook, claimed: true, scanned: true, flag: '' };
    out.push(p);
    stats.sent++;
    const src = panel.querySelector('.p-parcel') ?? panel;
    fly(fx, parcelSvg(p.size, p.look, true), src, outEl, 320, 44);
    sfx.paper();
    paintWall();
    finish(a);
  };

  // ---- Hand out --------------------------------------------------------------------------------

  const codeOk = (v: Visitor): void => {
    sfx.scan();
    vibrate(12);
    v.step = 'find';
    v.t0 = clockT;
    v.hinted = phase === 'tutorial';
    renderPanel();
    paintWall();
  };

  const checkCode = (v: Visitor): void => {
    if (v.gone || v.step !== 'code' || v.typed.length < 4 || !v.parcel) return;
    if (!v.wrong && v.typed === v.parcel.code) {
      codeOk(v);
      return;
    }
    if (v.wrong && v.typed === v.wrong) {
      v.step = 'nocode';
      sfx.lost();
      if (active === v) renderPanel();
      return;
    }
    v.typed = '';
    sfx.bad();
    say(t('dp.err.code'), 'bad');
    if (active === v) {
      renderPanel();
      shake(panel);
    }
  };

  const giveChange = (v: Visitor): void => {
    const due = v.given - v.cod;
    const sum = v.change.reduce((a, b) => a + b, 0);
    ledger.expected += v.cod;
    ledger.actual += v.given - sum;
    stats.codCount++;
    if (sum === due) {
      sfx.cash();
      if (due > 0) say(t('dp.ok.change'), 'good', 1200);
    } else if (sum < due) {
      v.errors++;
      stats.errors++;
      combo = 0;
      sfx.bad();
      vibrate(70);
      say(t('dp.err.short'), 'bad', 2200);
    } else {
      // Too much change: the customer says nothing. It shows when the till is counted.
      sfx.cash();
    }
    finish(v);
  };

  // ---- Helper (Oltin and above) ----------------------------------------------------------------

  const useHelper = (): void => {
    if (paused || !helperEl) return;
    if (helperBusy || helperCool > 0) {
      say(t('dp.helper.wait'), 'info');
      shake(helperEl);
      return;
    }
    // The helper takes the customer on screen, or the next one in line while the courier is being served.
    const v = active && active.kind !== 'courier' ? active : (queue.find((x) => !x.helped && !x.gone) ?? null);
    if (!v) {
      say(t('dp.helper.pick'), 'info');
      shake(helperEl);
      return;
    }
    v.helped = true;
    helperBusy = v;
    helperT = 4;
    sfx.ok();
    say(t('dp.helper.took'), 'good');
    helperEl.classList.add('busy');
    if (v === active) autoSelect();
    else paintQueue();
  };

  const helperDone = (v: Visitor): void => {
    helperBusy = null;
    helperCool = 16;
    helperEl?.classList.remove('busy');
    helperEl?.classList.add('cool');
    if (v.gone) return;
    v.helped = false;
    if (v.kind === 'pickup' && v.parcel) {
      const s = slotOf(v.parcel);
      if (s) {
        s.parcel = null;
        stats.handed++;
      }
      if (v.cod) {
        ledger.expected += v.cod;
        ledger.actual += v.cod;
        stats.codCount++;
      }
    } else {
      out.push({ id: nextId++, code: '', size: v.size, look: v.boxLook, claimed: true, scanned: true, flag: '' });
      stats.sent++;
    }
    paintWall();
    finish(v);
  };

  // ---- The panel: the Depo+ app on the counter -------------------------------------------------

  const headOf = (v: Visitor, text: string): HTMLElement =>
    h(
      'div',
      { class: 'p-head' },
      h('span', { class: 'p-ava', html: personSvg(v.look, v.mood) }),
      h('div', { class: 'p-bubble' }, h('b', null, tr(v.name) + ': '), text),
    );

  const taskOf = (text: string, cls = ''): HTMLElement => h('div', { class: 'p-task ' + cls }, text);

  const big = (label: string | (string | Node)[], fn: () => void, cls = 'dp-btn dp-btn-primary'): HTMLButtonElement =>
    tap(h('button', { type: 'button', class: cls }, label), fn);

  const pulseIf = (el: HTMLElement, on: boolean): HTMLElement => {
    if (on) el.classList.add('pulse');
    return el;
  };

  const renderCourier = (v: Visitor): void => {
    const tut = phase === 'tutorial';
    const scanned = v.lines.filter((l) => l.state !== 'wait' && l.state !== 'missing').length;
    panel.appendChild(headOf(v, t('dp.c.bubble', v.lines.length)));
    const chips = h(
      'div',
      { class: 'manifest' },
      v.lines.map((l) =>
        h(
          'span',
          { class: 'm-chip m-' + l.state + (held === l.p ? ' m-held' : '') },
          h('b', null, l.p.code),
          h('i', null, l.p.size),
          l.state === 'ok' ? h('span', { class: 'ico', html: I.check }) : l.state === 'refused' ? h('span', { class: 'ico', html: I.cross }) : l.state === 'missing' ? h('em', null, '?') : null,
        ),
      ),
      v.extraSeen ? h('span', { class: 'm-chip m-extra' }, h('b', null, '+1'), h('em', null, '!')) : null,
    );
    if (v.step === 'receive') {
      const p = held;
      let task: HTMLElement;
      if (!p) task = taskOf(t('dp.c.scan', scanned, v.lines.length));
      else if (p.flag === 'extra') task = taskOf(t('dp.c.extra'), 'bad');
      else if (p.flag === 'xl') task = taskOf(t('dp.c.xl'), 'bad');
      else {
        const sug = suggest(p.size);
        task = sug ? taskOf(t('dp.c.shelve', p.size, sug.id)) : taskOf(t('dp.c.full'), 'bad');
      }
      panel.append(task, chips);
      const pile = h(
        'div',
        { class: 'pile' },
        v.pile.map((x) =>
          pulseIf(
            tap(
              h(
                'button',
                { type: 'button', class: 'pile-box pile-' + x.size + (held === x ? ' held' : '') + (x.scanned ? ' scanned' : '') },
                h('span', { html: parcelSvg(x.size, x.look) }),
              ),
              () => onPile(x),
            ),
            tut && !held,
          ),
        ),
      );
      const row = h('div', { class: 'pile-row' }, pile);
      if (p) {
        const needRefuse = !!p.flag || !suggest(p.size);
        row.appendChild(
          pulseIf(
            big(p.flag === 'extra' ? t('dp.c.akt') : t('dp.c.refuse'), () => refuseHeld(), 'dp-btn dp-btn-sm ' + (needRefuse ? 'dp-btn-primary' : 'dp-btn-ghost')),
            false,
          ),
        );
      }
      panel.appendChild(row);
      return;
    }
    if (v.step !== 'confirm') {
      panel.append(taskOf(t('dp.c.bye')), chips);
      return;
    }
    panel.append(taskOf(t('dp.c.check')), chips);
    panel.appendChild(
      h(
        'div',
        { class: 'p-actions two' },
        pulseIf(big([h('span', { class: 'ico', html: I.check }), t('dp.c.allOk')], () => confirmVisit(false)), tut),
        big(t('dp.c.report'), () => confirmVisit(true), 'dp-btn dp-btn-dark'),
      ),
    );
  };

  const codeCells = (v: Visitor): HTMLElement =>
    h(
      'div',
      { class: 'code-disp' },
      [0, 1, 2, 3].map((i) => h('span', { class: 'code-cell' + (i < v.typed.length ? ' on' : i === v.typed.length ? ' cur' : '') }, v.typed[i] ?? '')),
    );

  const renderPickup = (v: Visitor): void => {
    const tut = phase === 'tutorial';
    const p = v.parcel!;
    if (v.step === 'code') {
      const shown = v.wrong || p.code;
      const bubble = v.qr ? t('dp.p.bubbleQr') : v.retold ? t('dp.p.bubbleRetold', shown) : t('dp.p.bubble', shown);
      panel.appendChild(headOf(v, bubble));
      if (v.qr) {
        panel.appendChild(taskOf(t('dp.p.scanQr')));
        const qr = h('div', { class: 'qr-phone' }, h('span', { class: 'qr-img', html: qrSvg(p.id) }), h('span', { class: 'qr-line' }));
        panel.appendChild(
          h(
            'div',
            { class: 'qr-row' },
            qr,
            pulseIf(
              big([h('span', { class: 'ico', html: I.qr }), t('dp.scan')], () => {
                if (v.step !== 'code') return;
                qr.classList.add('scanning');
                sfx.scan();
                later(0.28, () => {
                  if (!v.gone && v.step === 'code') codeOk(v);
                });
              }),
              tut,
            ),
          ),
        );
        return;
      }
      const cells = codeCells(v);
      panel.appendChild(h('div', { class: 'p-task-row' }, taskOf(t('dp.p.enter')), cells));
      const press = (dg: string): void => {
        if (v.step !== 'code' || v.typed.length >= 4) return;
        v.typed += dg;
        sfx.tick();
        vibrate(8);
        renderPanel();
        if (v.typed.length === 4) later(0.14, () => checkCode(v));
      };
      const key = (dg: string): HTMLButtonElement =>
        pulseIf(tap(h('button', { type: 'button', class: 'key' }, dg), () => press(dg)), tut && shown[v.typed.length] === dg) as HTMLButtonElement;
      panel.appendChild(
        h(
          'div',
          { class: 'keypad' },
          h('div', { class: 'keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map(key)),
          tap(h('button', { type: 'button', class: 'key key-del', 'aria-label': t('dp.del'), html: I.del }), () => {
            if (!v.typed.length) return;
            v.typed = v.typed.slice(0, -1);
            sfx.tap();
            renderPanel();
          }),
        ),
      );
      return;
    }
    if (v.step === 'nocode') {
      panel.appendChild(headOf(v, t('dp.p.bubble', v.wrong)));
      panel.appendChild(taskOf(t('dp.p.notFound', v.wrong), 'bad'));
      panel.appendChild(
        h(
          'div',
          { class: 'p-actions two' },
          big(t('dp.p.askAgain'), () => {
            v.wrong = '';
            v.retold = true;
            v.typed = '';
            v.step = 'code';
            stats.points += 30;
            sfx.ok();
            renderPanel();
          }),
          big(t('dp.p.giveAnyway'), () => fault(v, 'dp.err.needCode'), 'dp-btn dp-btn-ghost'),
        ),
      );
      return;
    }
    if (v.step === 'find') {
      const s = slotOf(p);
      panel.appendChild(headOf(v, t('dp.p.bubbleWait')));
      panel.appendChild(taskOf(t('dp.p.find', s?.id ?? '')));
      panel.appendChild(
        h(
          'div',
          { class: 'find-card' },
          h('div', { class: 'find-slot' }, h('span', null, t('dp.shelf')), h('b', null, s?.id ?? '—')),
          h(
            'div',
            { class: 'find-info' },
            h('div', { class: 'find-line' }, h('span', { class: 'find-box', html: parcelSvg(p.size, p.look) }), h('b', null, '#' + p.code), h('span', { class: 'dp-tag' }, t('dp.size', p.size))),
            v.cod
              ? h('div', { class: 'find-cod' }, h('span', { class: 'ico', html: I.cash }), t('dp.cod') + ': ', h('b', null, som(v.cod)))
              : h('div', { class: 'find-paid' }, h('span', { class: 'ico', html: I.check }), t('dp.paid')),
          ),
        ),
      );
      return;
    }
    // pay
    const due = v.given - v.cod;
    const sum = v.change.reduce((a, b) => a + b, 0);
    panel.appendChild(headOf(v, t('dp.p.bubblePay', som(v.given))));
    panel.appendChild(
      h(
        'div',
        { class: 'pay-stats' },
        h('div', null, h('span', null, t('dp.pay.cod')), h('b', null, som(v.cod))),
        h('div', null, h('span', null, t('dp.pay.given')), h('b', null, som(v.given))),
        h(
          'div',
          { class: 'pay-change' + (cfg.showChange && sum === due ? ' ok' : '') },
          h('span', null, t('dp.pay.change')),
          h('b', null, cfg.showChange ? som(due) : '?'),
        ),
      ),
    );
    panel.appendChild(
      h(
        'div',
        { class: 'notes' },
        NOTES.map((n) =>
          tap(h('button', { type: 'button', class: 'note note-' + n / 1000 }, h('b', null, noteLabel(n)), h('span', null, '000')), () => {
            if (v.change.length >= 12) return;
            v.change.push(n);
            sfx.paper();
            vibrate(8);
            renderPanel();
          }),
        ),
      ),
    );
    panel.appendChild(
      h(
        'div',
        { class: 'p-actions pay-actions' },
        tap(h('button', { type: 'button', class: 'dp-btn dp-btn-ghost dp-btn-icon', 'aria-label': t('dp.pay.clear'), html: I.undo }), () => {
          if (!v.change.length) return;
          v.change.pop();
          sfx.tap();
          renderPanel();
        }),
        big(sum === 0 ? t('dp.pay.noChange') : t('dp.pay.give', som(sum)), () => giveChange(v)),
      ),
    );
  };

  const scaleEl = (v: Visitor, onTap: () => void, pulse: boolean): HTMLElement => {
    const el = tap(
      h(
        'button',
        { type: 'button', class: 'scale' + (v.weighed ? ' on' : '') },
        h('span', { class: 'p-parcel scale-box', html: parcelSvg(v.size, v.boxLook, v.step === 'out' || v.step === 'label', 'depo') }),
        h('span', { class: 'scale-plate' }),
        h('span', { class: 'scale-disp' }, v.weighed ? kg(v.weight) : dec(0)),
      ),
      onTap,
    );
    return pulseIf(el, pulse);
  };

  const weigh = (v: Visitor, next: string): void => {
    if (v.weighed) return;
    v.weighed = true;
    v.step = next;
    sfx.bump();
    vibrate(15);
    renderPanel();
  };

  const startLabel = (v: Visitor): void => {
    v.step = 'label';
    v.t0 = clockT;
    renderPanel();
    later(cfg.printer ? 0.55 : 1.5, () => {
      if (v.gone || v.step !== 'label') return;
      v.step = 'out';
      sfx.paper();
      if (active === v) {
        renderPanel();
        paintWall();
      }
    });
  };

  const labelCard = (v: Visitor, printing: boolean): HTMLElement =>
    h(
      'div',
      { class: 'label-row' },
      h('span', { class: 'p-parcel label-box', html: parcelSvg(v.size, v.boxLook, !printing, 'depo') }),
      h(
        'div',
        { class: 'label-card' + (printing ? ' printing' : '') + (cfg.printer ? '' : ' slow') },
        h('b', null, v.kind === 'return' ? t('dp.r.to') : (v.opts[v.kind === 'walkin' ? v.best : 0]?.id ?? '')),
        h('span', null, v.kind === 'return' ? t('dp.cu.order.shop') : tr(DISTRICTS[v.dest].name) + ' · ' + v.size),
        h('i', { class: 'barcode' }),
      ),
    );

  const renderSend = (v: Visitor): void => {
    const place = tr(DISTRICTS[v.dest].name);
    if (v.step === 'label' || v.step === 'out') {
      panel.appendChild(headOf(v, t('dp.s.bubbleThanks')));
      panel.appendChild(taskOf(v.step === 'label' ? t(cfg.printer ? 'dp.s.printing' : 'dp.s.writing') : t('dp.s.toOut')));
      panel.appendChild(labelCard(v, v.step === 'label'));
      return;
    }
    if (v.kind === 'return') {
      panel.appendChild(headOf(v, t('dp.r.bubble')));
      if (v.step === 'scan') {
        panel.appendChild(taskOf(t('dp.r.scan')));
        const qr = h('div', { class: 'qr-phone' }, h('span', { class: 'qr-img', html: qrSvg(v.id) }), h('span', { class: 'qr-line' }));
        panel.appendChild(
          h(
            'div',
            { class: 'qr-row' },
            qr,
            big([h('span', { class: 'ico', html: I.qr }), t('dp.scan')], () => {
              if (v.step !== 'scan') return;
              sfx.scan();
              v.step = 'ready';
              renderPanel();
            }),
          ),
        );
      } else {
        panel.appendChild(taskOf(t('dp.r.found')));
        panel.appendChild(
          h(
            'div',
            { class: 'book-card' },
            h('span', { class: 'p-parcel book-box', html: parcelSvg(v.size, v.boxLook, false, 'depo') }),
            h('div', null, h('b', null, t('dp.r.title')), h('span', null, t('dp.r.sub'))),
          ),
        );
        panel.appendChild(h('div', { class: 'p-actions' }, big([h('span', { class: 'ico', html: I.printer }), t('dp.s.print')], () => startLabel(v))));
      }
      return;
    }
    if (v.kind === 'booked') {
      panel.appendChild(headOf(v, t('dp.b.bubble')));
      if (v.step === 'scan') {
        panel.appendChild(taskOf(t('dp.b.scan')));
        const qr = h('div', { class: 'qr-phone' }, h('span', { class: 'qr-img', html: qrSvg(v.id) }), h('span', { class: 'qr-line' }));
        panel.appendChild(
          h(
            'div',
            { class: 'qr-row' },
            qr,
            big([h('span', { class: 'ico', html: I.qr }), t('dp.scan')], () => {
              if (v.step !== 'scan') return;
              sfx.scan();
              v.step = 'weigh';
              renderPanel();
            }),
          ),
        );
        return;
      }
      const info = h(
        'div',
        { class: 'book-info' },
        h('div', null, h('span', null, t('dp.b.booked')), h('b', null, t('dp.b.upTo', kg(v.bookedKg)))),
        h('div', null, h('span', null, t('dp.b.dest')), h('b', null, v.opts[0].id)),
        h('div', { class: v.weighed ? 'scaled' : '' }, h('span', null, t('dp.scale')), h('b', null, v.weighed ? kg(v.weight) : '—')),
      );
      if (v.step === 'weigh') {
        panel.appendChild(taskOf(t('dp.s.weigh')));
        panel.appendChild(h('div', { class: 'weigh-row' }, scaleEl(v, () => weigh(v, 'diff'), true), info));
        return;
      }
      panel.appendChild(taskOf(t('dp.b.compare')));
      panel.appendChild(h('div', { class: 'weigh-row' }, scaleEl(v, () => undefined, false), info));
      const fee = v.extra || Math.max(1, Math.ceil(v.weight - v.bookedKg)) * EXTRA_PER_KG;
      panel.appendChild(
        h(
          'div',
          { class: 'p-actions two' },
          big(t('dp.b.same'), () => {
            if (v.extra > 0) {
              // The heavier parcel goes out at the booked price: the point's mistake.
              v.errors++;
              stats.errors++;
              combo = 0;
              paintCombo();
              sfx.bad();
              say(t('dp.err.heavier'), 'bad', 2200);
            } else {
              sfx.ok();
            }
            startLabel(v);
          }),
          big(t('dp.b.takeDiff', som(fee)), () => {
            if (v.extra > 0) {
              sfx.cash();
              say(t('dp.ok.diff'), 'good', 1300);
              startLabel(v);
            } else {
              fault(v, 'dp.err.noHeavier');
            }
          }, 'dp-btn dp-btn-dark'),
        ),
      );
      return;
    }
    // walk-in
    panel.appendChild(headOf(v, t('dp.s.bubble', place)));
    if (v.step === 'weigh' || v.step === 'size') {
      panel.appendChild(taskOf(v.step === 'weigh' ? t('dp.s.weigh') : t('dp.s.size')));
      const sizes = h(
        'div',
        { class: 'sizes' + (v.step === 'weigh' ? ' off' : '') },
        (['S', 'M', 'L'] as ShelfSize[]).map((z) =>
          tap(h('button', { type: 'button', class: 'size-btn', disabled: v.step === 'weigh' }, h('b', null, z), h('span', null, t('dp.s.upTo', SIZE_KG[z]))), () => {
            if (v.step !== 'size') return;
            if (z !== v.size) return fault(v, 'dp.err.size');
            sfx.ok();
            v.step = 'dest';
            renderPanel();
          }),
        ),
      );
      panel.appendChild(h('div', { class: 'weigh-row' }, scaleEl(v, () => weigh(v, 'size'), v.step === 'weigh'), sizes));
      return;
    }
    if (v.step === 'dest') {
      panel.appendChild(taskOf(t('dp.s.dest')));
      panel.appendChild(
        h(
          'div',
          { class: 'dests' },
          v.opts.map((o, i) =>
            tap(
              h(
                'button',
                { type: 'button', class: 'dest' },
                h('span', { class: 'ico', html: I.pin }),
                h('b', null, o.id),
                h('span', { class: 'dest-name' }, tr(districtOf(o.id).name)),
                h('em', null, km(o.m)),
              ),
              () => {
                if (v.step !== 'dest') return;
                if (i !== v.best) return fault(v, 'dp.err.far');
                sfx.ok();
                v.step = 'pay';
                renderPanel();
              },
            ),
          ),
        ),
      );
      return;
    }
    // pay
    panel.appendChild(taskOf(t('dp.s.pay')));
    panel.appendChild(
      h(
        'div',
        { class: 'book-card' },
        h('span', { class: 'p-parcel book-box', html: parcelSvg(v.size, v.boxLook, false, 'depo') }),
        h('div', null, h('b', null, v.opts[v.best].id + ' · ' + t('dp.size', v.size)), h('span', null, kg(v.weight) + ' · ' + place)),
        h('em', null, som(v.price)),
      ),
    );
    panel.appendChild(
      h(
        'div',
        { class: 'p-actions' },
        big([h('span', { class: 'ico', html: I.printer }), t('dp.s.takePay', som(v.price))], () => {
          if (v.step !== 'pay') return;
          sfx.cash();
          startLabel(v);
        }),
      ),
    );
  };

  const renderPanel = (): void => {
    clear(panel);
    const v = active;
    panel.className = 'shop-panel' + (v ? ' panel-' + v.kind + ' step-' + v.step : ' panel-idle');
    if (!v) {
      const closing = phase === 'lastcall';
      panel.appendChild(
        h(
          'div',
          { class: 'p-idle' },
          h('span', { class: 'ico', html: closing ? I.door : I.clock }),
          h('b', null, t(closing ? 'dp.idle.closing' : 'dp.idle.title')),
          h('span', null, t(closing ? 'dp.idle.closingSub' : 'dp.idle.sub')),
        ),
      );
      return;
    }
    if (v.kind === 'courier') renderCourier(v);
    else if (v.kind === 'pickup') renderPickup(v);
    else renderSend(v);
  };

  // ---- Tutorial: the first twenty seconds ------------------------------------------------------

  const tutorialCustomer = (): void => {
    if (phase !== 'tutorial') return;
    const v = makePickup({ cod: false, qr: false });
    if (!v) {
      endTutorial();
      return;
    }
    v.patience = v.max = cfg.patience;
    enter(v);
    say(t('dp.tut.customer'), 'info', 2600);
  };

  const endTutorial = (): void => {
    if (phase !== 'tutorial') return;
    phase = 'open';
    d.tutorialDone = true;
    persist();
    spawnIn = 2.8;
    lastCourierAt = 0;
    sfx.fanfare();
    confetti(fx, 24);
    banner(t('dp.tut.done'), t('dp.tut.doneSub'), 'good');
  };

  // ---- Customers arriving ----------------------------------------------------------------------

  const spawn = (): void => {
    let v: Visitor | null = null;
    const next = script.shift();
    if (next) {
      if (next === 'cod') v = makePickup({ cod: true, qr: false });
      else if (next === 'qr') v = makePickup({ cod: false, qr: true });
      else if (next === 'pickup') v = makePickup();
      else if (next === 'booked') v = makeBooked();
      else v = makeWalkin();
      if (!v) v = makeWalkin();
    } else {
      const full = slots.filter((s) => s.parcel).length / slots.length;
      const wantPickup = Math.random() < (full > 0.7 ? Math.max(day.pickup, 0.8) : day.pickup);
      if (wantPickup) v = makePickup({ wrong: shiftNo > 0 && Math.random() < 0.14 });
      if (!v) {
        const r = Math.random();
        v = r < 0.5 ? makeWalkin() : r < 0.85 || (rank === 0 && shiftNo < 2) ? makeBooked() : makeReturn();
      }
    }
    enter(v);
  };

  const spawnGap = (): number => {
    const frac = clamp(time / duration, 0, 1);
    const base = cfg.spawnSlow + (cfg.spawnFast - cfg.spawnSlow) * frac;
    return base * (rushOn ? 0.5 : 1) * rand(0.8, 1.2);
  };

  // ---- Closing ---------------------------------------------------------------------------------

  const closeTill = (): void => {
    phase = 'till';
    active = null;
    held = null;
    renderPanel();
    paintWall();
    sfx.offer();
    const diff = ledger.actual - ledger.expected;
    const elTill = h('b', null, '?');
    const elDiff = h('b', null, '—');
    const rowDiff = h('div', { class: 'till-row till-diff' }, h('span', null, t('dp.till.diff')), elDiff);
    const actions = h('div', { class: 'sheet-actions' });
    const handover = (): void => {
      sfx.cash();
      vibrate(30);
      tillSheet?.close();
      tillSheet = null;
      phase = 'over';
      const rs = stats.ratings;
      let stars = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 5;
      if (diff !== 0) stars -= 0.3;
      stars = clamp(r1(stars), 1, 5);
      const money = Math.max(0, stats.money + Math.min(0, diff));
      sc.after(250, () =>
        cb.done({
          points: stats.points,
          stars,
          handed: stats.handed,
          sent: stats.sent,
          received: stats.received,
          lost: stats.lost,
          avgWait: stats.served ? stats.waitSum / stats.served : 0,
          money,
          fees: { ...stats.fees },
          tillDiff: diff,
          codCount: stats.codCount,
          bestCombo: stats.bestCombo,
          errors: stats.errors,
        }),
      );
    };
    const count = (): void => {
      clear(actions);
      countUp(elTill, 0, ledger.actual, som, 900);
      for (let i = 0; i < 6; i++) sc.after(i * 140, () => sfx.tick());
      sc.after(950, () => {
        if (diff === 0) {
          elDiff.textContent = t('dp.till.none');
          rowDiff.classList.add('good');
          stats.points += POINTS.till;
          sfx.fanfare();
          confetti(fx, 18);
        } else {
          elDiff.textContent = (diff > 0 ? '+' : '') + som(diff);
          rowDiff.classList.add('bad');
          sfx.bad();
        }
        note.textContent = t(diff === 0 ? 'dp.till.okNote' : diff < 0 ? 'dp.till.shortNote' : 'dp.till.overNote');
        actions.appendChild(big([h('span', { class: 'ico', html: I.cash }), t('dp.till.handover')], handover, 'btn btn-primary btn-lg btn-block'));
      });
    };
    const note = h('p', { class: 'sheet-text small' }, t('dp.till.note', tr(courierName)));
    actions.appendChild(big(t('dp.till.count'), count, 'btn btn-primary btn-lg btn-block'));
    tillSheet = sheet(
      [
        h(
          'div',
          { class: 'till-head' },
          h('span', { class: 'till-ava', html: personSvg(COURIER_LOOK, 'happy') }),
          h('div', null, h('b', null, t('dp.till.closed')), h('span', null, t('dp.till.sub', tr(courierName)))),
        ),
        h(
          'div',
          { class: 'till-rows' },
          h('div', { class: 'till-row' }, h('span', null, t('dp.till.ledger', stats.codCount)), h('b', null, som(ledger.expected))),
          h('div', { class: 'till-row' }, h('span', null, t('dp.till.inTill')), elTill),
          rowDiff,
        ),
        note,
        actions,
      ],
      { title: t('dp.till.title'), host: root, cls: 'dp-sheet' },
    );
  };

  // ---- Pause -----------------------------------------------------------------------------------

  const pause = (): void => {
    if (paused || phase === 'till' || phase === 'over') return;
    paused = true;
    root.classList.add('paused');
    sfx.tap();
    const resume = (): void => {
      pauseSheet?.close();
      pauseSheet = null;
      paused = false;
      root.classList.remove('paused');
    };
    pauseSheet = sheet(
      [
        h('p', { class: 'sheet-text' }, t('dp.pause.text')),
        h('div', { class: 'row pause-row' }, langButton(), soundButton()),
        h(
          'div',
          { class: 'sheet-actions' },
          big(t('ui.continue'), resume, 'btn btn-primary btn-lg btn-block'),
          big(t('dp.pause.quit'), () => {
            pauseSheet?.close();
            pauseSheet = null;
            cb.quit();
          }, 'btn btn-block'),
        ),
      ],
      { title: t('dp.pause'), host: root, cls: 'dp-sheet' },
    );
  };

  // ---- The loop --------------------------------------------------------------------------------

  const moodOf = (v: Visitor): Mood => {
    const f = v.patience / v.max;
    return f > 0.6 ? 'happy' : f > 0.35 ? 'ok' : f > 0.15 ? 'sad' : 'angry';
  };

  const tick = (dt: number): void => {
    if (paused || phase === 'over') return;
    clockT += dt;
    for (let i = pending.length - 1; i >= 0; i--) {
      if (pending[i].at <= clockT) {
        const job = pending.splice(i, 1)[0];
        job.fn();
      }
    }
    if (phase === 'till') return;

    if (phase === 'open') {
      time += dt;
      const frac = time / duration;
      // rush hour
      if (!rushDone && !rushOn && frac >= day.rush[0] && shiftNo + (firstEver ? 0 : 1) > 0) {
        rushOn = true;
        sfx.ring();
        banner(t('dp.rush'), tr(day.note), 'rush');
        root.classList.add('rush');
        spawnIn = Math.min(spawnIn, 1);
      }
      if (rushOn && frac >= day.rush[1]) {
        rushOn = false;
        rushDone = true;
        root.classList.remove('rush');
      }
      // customers
      spawnIn -= dt;
      if (!queue.length && spawnIn > 1.6) spawnIn = 1.6;
      if (spawnIn <= 0) {
        if (queue.length < cfg.queueCap) {
          spawn();
          spawnIn = spawnGap();
        } else {
          spawnIn = 0.6;
        }
      }
      // the courier comes back when the shelves run low or the OUT shelf fills up
      if (!courier && time < duration - 16) {
        const since = time - lastCourierAt;
        const due = courierVisits === 0 ? time > 0.7 : since > (rank >= 1 ? 15 : 20) && (stock() <= 2 || out.length >= 4 || since > 55);
        if (due && freeSlots().length + out.length > 0) sendCourier();
      }
      if (time >= duration) {
        phase = 'lastcall';
        rushOn = false;
        root.classList.remove('rush');
        root.classList.add('lastcall');
        sfx.door();
        banner(t('dp.close.title'), t('dp.close.sub'));
        if (!active) renderPanel();
      }
    } else if (phase === 'lastcall') {
      if (!queue.length && !courier) {
        closeTill();
        return;
      }
    }

    // patience
    if (phase !== 'tutorial') {
      for (const v of queue.slice()) {
        if (v.helped) continue;
        v.waited += dt;
        const rate = v === active ? 0.35 : 1;
        v.patience -= dt * rate;
        if (v === active && v.patience < v.max * 0.04) v.patience = v.max * 0.04;
        if (v.patience <= 0) {
          expire(v);
          continue;
        }
        if (v.bar) {
          const f = clamp(v.patience / v.max, 0, 1);
          v.bar.style.width = (f * 100).toFixed(1) + '%';
          v.bar.className = f > 0.5 ? '' : f > 0.25 ? 'mid' : 'low';
        }
        const m = moodOf(v);
        if (m !== v.mood) {
          v.mood = m;
          if (v.ava) v.ava.innerHTML = personSvg(v.look, m);
        }
      }
    }
    // the app starts blinking the right shelf if the player hesitates
    const a = active;
    if (a && a.kind === 'pickup' && a.step === 'find' && !a.hinted && cfg.findHint > 0 && clockT - a.t0 > cfg.findHint) {
      a.hinted = true;
      paintWall();
    }
    // helper
    if (helperBusy) {
      helperT -= dt;
      if (helperT <= 0) helperDone(helperBusy);
    } else if (helperCool > 0) {
      helperCool -= dt;
      if (helperCool <= 0) helperEl?.classList.remove('cool');
    }
    paintHud();
  };

  // ---- Start -----------------------------------------------------------------------------------

  buildWall();
  // Yesterday's parcels are still on the shelf.
  const pre: ShelfSize[] = firstEver ? ['S', 'M'] : shuffle<ShelfSize>(['S', 'S', 'M', 'M', 'L']).slice(0, 3 + Math.min(rank, 1));
  for (const z of pre) {
    const s = pick(freeSlots(z));
    if (s) s.parcel = newParcel(z);
  }
  paintWall();
  paintHud();
  renderPanel();

  if (firstEver) {
    const s = sheet(
      [
        h('p', { class: 'sheet-text' }, t('dp.tut.text')),
        h(
          'div',
          { class: 'tut-steps' },
          h('div', null, h('span', { class: 'ico', html: I.truck }), t('dp.tut.s1')),
          h('div', null, h('span', { class: 'ico', html: I.box }), t('dp.tut.s2')),
          h('div', null, h('span', { class: 'ico', html: I.user }), t('dp.tut.s3')),
        ),
        h(
          'div',
          { class: 'sheet-actions' },
          big(t('dp.tut.go'), () => {
            s.close();
            sfx.ok();
            sc.after(350, () => sendCourier());
          }, 'btn btn-primary btn-lg btn-block'),
        ),
      ],
      { title: t('dp.tut.title'), host: root, cls: 'dp-sheet' },
    );
    sc.add(() => s.el.remove());
  } else {
    banner(tr(day.name), t('dp.open.sub'));
    sfx.door();
    if (cfg.helper) later(5, () => say(t('dp.helper.hint'), 'info', 3200));
  }

  sc.loop(tick);
  const onHide = (): void => {
    if (document.hidden && phase !== 'tutorial') pause();
  };
  document.addEventListener('visibilitychange', onHide);
  sc.add(() => document.removeEventListener('visibilitychange', onHide));
  sc.add(
    onLang(() => {
      outSub.textContent = t('dp.out.sub');
      for (const v of courier ? [courier] : []) {
        const lab = v.el?.querySelector('.vis-label');
        if (lab) lab.textContent = t('dp.courier');
      }
      paintHud();
      elMoney.textContent = som(stats.money);
      paintCombo();
      renderPanel();
      if (pauseSheet) {
        const el = pauseSheet.el;
        pauseSheet = null;
        el.remove();
        paused = false;
        pause();
      }
    }),
  );

  return () => {
    window.clearTimeout(sayTimer);
    pauseSheet?.el.remove();
    tillSheet?.el.remove();
    sc.dispose();
    root.remove();
  };
}
