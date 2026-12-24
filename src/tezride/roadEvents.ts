// What happens on the way: talk, music, tea, a sleeping child, sheep, a tractor, cameras, the
// police post, a gas stop and a call that never shows a phone number.
import { sfx } from '../shared/audio';
import { h } from '../shared/dom';
import { clock, som, t, tr } from '../shared/i18n';
import { toast } from '../shared/ui';
import { Actor, Flock } from './actors';
import { COMFORT, PRICE, roundTo } from './config';
import type { DriveSession, Target } from './drive';
import { sample, type Feature } from './path';
import type { Persona } from './people';
import type { Blocker } from './traffic';
import type { Passenger } from './trip';
import { TI, ico } from './ui';

interface Ev {
  s: number;
  run: () => void;
}

export class RoadEvents {
  flock: Flock | null = null;
  private shepherd: Actor | null = null;
  private blocker: Blocker | null = null;
  private list: Ev[] = [];
  private next = 0;
  private started = false;
  private cams: { s: number; done: boolean; warned: boolean }[];
  private ypx: Feature | null;
  private ypxDone = false;
  private ypxWarned = false;
  private tractor: Feature | null;
  private tractorDone = false;
  private sheepState: 'wait' | 'crossing' | 'done' = 'wait';
  private waited = 0;
  private scattered = false;
  private promised: Persona | null = null;
  private sleepEnd = -1;
  private sleepWho: Persona | null = null;
  private sleepRough = 0;
  private needMetan: boolean;
  private metanAsked = false;
  private fuelBase = 0;
  private used = new Set<string>();

  constructor(private d: DriveSession) {
    const plan = d.plan;
    this.cams = plan.features.filter((f) => f.kind === 'camera').map((f) => ({ s: f.s, done: false, warned: false }));
    this.ypx = plan.features.find((f) => f.kind === 'ypx') ?? null;
    this.tractor = plan.features.find((f) => f.kind === 'tractor') ?? null;
    const car = d.trip.car;
    this.needMetan = !!plan.metan && car.fuel === 'methane' && car.range < d.trip.route.km;
    const sheep = plan.features.find((f) => f.kind === 'sheep');
    if (sheep) {
      this.flock = new Flock(d.world.scene, d.path, sheep.s, d.rnd, d.world.quality === 'low' ? 9 : 13);
      this.blocker = { s: sheep.s, active: false };
      d.traffic.blockers.push(this.blocker);
      const er = sample(d.path.er, d.path, sheep.s);
      const a = new Actor({ shirt: 0xc9c2b2, pants: 0x4a4036, skin: 0xc9956a, hair: 0x17120f, hat: 'doppi', hatColor: 0x1b1c1f }, d.world.scene);
      a.placeOn(d.path, sheep.s + 5, -(er + 2.6), 0.05, sample(d.path.h, d.path, sheep.s) + Math.PI / 2);
      this.shepherd = a;
    }
  }

  // ---- Who speaks -----------------------------------------------------------------------------------

  private riders(): Passenger[] {
    return this.d.aboard().map((i) => this.d.trip.passengers[i]);
  }

  /** A passenger who has not had a moment yet, preferring one that fits. */
  private someone(fit?: (p: Passenger) => boolean): Passenger | null {
    const all = this.riders();
    if (!all.length) return null;
    const fresh = all.filter((p) => !this.used.has(p.persona.id));
    const pool = fresh.length ? fresh : all;
    const best = (fit ? pool.find(fit) : undefined) ?? pool[0];
    this.used.add(best.persona.id);
    return best;
  }

  // ---- The plan for this road ------------------------------------------------------------------------

  start(): void {
    if (this.started) return;
    this.started = true;
    const d = this.d;
    const plan = d.plan;
    const a = plan.leaveS + 40;
    const b = plan.enterS - 160;
    const at = (k: number): number => a + (b - a) * k;
    const long = d.trip.route.km > 150;
    const ev: Ev[] = [];
    ev.push({ s: at(long ? 0.03 : 0.04), run: () => this.music() });
    ev.push({ s: at(long ? 0.12 : 0.2), run: () => this.talk() });
    if (long) ev.push({ s: at(0.21), run: () => this.air() });
    if (plan.stop) ev.push({ s: plan.stop.s - 340, run: () => this.askStop() });
    ev.push({ s: at(long ? 0.56 : 0.52), run: () => this.sleep() });
    if (long) ev.push({ s: at(0.66), run: () => this.talk() });
    ev.push({ s: at(long ? 0.86 : 0.82), run: () => this.call() });
    if (this.needMetan && plan.metan) ev.push({ s: plan.metan.s - 340, run: () => this.askMetan() });
    ev.sort((x, y) => x.s - y.s);
    // never two at once
    for (let i = 1; i < ev.length; i++) if (ev[i].s < ev[i - 1].s + 130) ev[i].s = ev[i - 1].s + 130;
    this.list = ev.filter((e) => e.s < plan.enterS - 60);
    this.next = 0;
    while (this.next < this.list.length && this.list[this.next].s < d.s - 5) this.next++;
  }

  /** After a jump along the road (tests): forget what lies behind. */
  resync(): void {
    const s = this.d.s;
    while (this.next < this.list.length && this.list[this.next].s < s - 5) this.next++;
    for (const c of this.cams) if (c.s < s) c.done = true;
    if (this.ypx && this.ypx.s < s) this.ypxDone = true;
    if (this.tractor && this.tractor.s < s + 60) this.tractorDone = true;
    if (this.flock && this.flock.s < s + 30 && this.sheepState !== 'done') {
      this.sheepState = 'done';
      if (this.blocker) this.blocker.active = false;
    }
  }

  update(dt: number): void {
    const d = this.d;
    const s = d.s;
    if (this.started && this.next < this.list.length && s >= this.list[this.next].s && !d.hud.cardOpen) {
      const e = this.list[this.next++];
      if (d.phase === 'road') e.run();
    }

    // speed cameras
    for (let i = 0; i < this.cams.length; i++) {
      const c = this.cams[i];
      if (c.done) continue;
      if (!c.warned && s > c.s - 210) {
        c.warned = true;
        if (i === 0 && d.kmh > d.limit - 8) {
          const who = d.randomAboard();
          if (who) d.say(who, t('tz.ev.cam.warn'));
        }
      }
      if (s >= c.s) {
        c.done = true;
        if (d.kmh > 70 + 5) this.fine(PRICE.fineSpeed, 'tz.ev.cam.fine');
      }
    }

    // the police post at the foot of the pass
    if (this.ypx && !this.ypxDone) {
      if (!this.ypxWarned && s > this.ypx.s - 280) {
        this.ypxWarned = true;
        const who = d.randomAboard();
        if (who) d.say(who, t('tz.ev.ypx.warn'));
      }
      if (s >= this.ypx.s - 6) {
        this.ypxDone = true;
        const officer = d.officerObj;
        if (d.kmh > 60 + 6) {
          void d.ask({
            kicker: t('tz.ev.ypx.k'),
            text: t('tz.ev.ypx.q', Math.round(d.kmh), som(PRICE.fineYpx)),
            options: [{ label: t('tz.ev.ypx.o'), cls: 'btn-primary' }],
          }).then(() => {
            d.fines += PRICE.fineYpx;
            d.fineCount++;
            d.lateMin += 5;
            d.car.stop();
            d.addComfort(-5);
            sfx.bad();
            if (officer) d.bubbles.say(officer, t('tz.ev.ypx.bye'), 2.6);
          });
        } else if (officer) {
          d.bubbles.say(officer, t('tz.ev.ypx.ok'), 2.4);
          d.addComfort(1);
        }
      }
    }

    if (this.tractor && !this.tractorDone && s > this.tractor.s - 440) {
      this.tractorDone = true;
      if (d.phase === 'road') d.traffic.startTractor(this.tractor.s);
    }

    this.sheep(dt);

    if (this.sleepEnd > 0 && s > this.sleepEnd) {
      this.sleepEnd = -1;
      d.sensitive = 1;
      d.hud.setBadge(null);
      const rough = d.roughness - this.sleepRough;
      if (rough < 1.6) {
        d.addComfort(5);
        toast(t('tz.ev.sleep.ok'), 'good', 2400);
      } else if (this.sleepWho) {
        d.addComfort(-2);
        d.say(this.sleepWho, t('tz.ev.sleep.woke'));
      }
    }
  }

  /** A few times a second: the fuel gauge. */
  slow(): void {
    const d = this.d;
    const car = d.trip.car;
    const done = d.progress() * d.trip.route.km;
    const left = Math.max(0.03, Math.min(1, 1 - (done - this.fuelBase) / car.range));
    d.hud.setFuel(left, left < 0.16);
    const fl = this.flock;
    if (fl) fl.mesh.visible = Math.abs(fl.s - d.s) < 520;
    if (this.shepherd && fl) this.shepherd.obj.visible = Math.abs(fl.s - d.s) < 300;
  }

  private fine(sum: number, key: string): void {
    const d = this.d;
    d.fines += sum;
    d.fineCount++;
    d.hud.flash();
    sfx.flash();
    d.addComfort(-4);
    toast(t(key, som(sum)), 'bad', 3000);
    const who = d.randomAboard();
    if (who) d.say(who, t('tz.ev.cam.say'));
  }

  private sheep(dt: number): void {
    const fl = this.flock;
    if (!fl || this.sheepState === 'done') return;
    const d = this.d;
    const gap = fl.s - d.s;
    if (this.sheepState === 'wait') {
      if (gap < 180 && gap > 20 && d.phase === 'road') {
        this.sheepState = 'crossing';
        fl.start();
        if (this.blocker) this.blocker.active = true;
        this.shepherd?.pose('wave');
        const who = d.randomAboard();
        if (who) d.say(who, t('tz.ev.sheep.see'));
      } else if (gap < -20) this.sheepState = 'done';
      return;
    }
    fl.update(dt);
    this.shepherd?.update(dt);
    if (fl.onRoad) {
      if (gap < 45 && gap > 3 && d.kmh < 9) this.waited += dt;
      if (!this.scattered && Math.abs(gap) < 5.5 && Math.abs(d.d - fl.centre) < 6.5 && d.car.v > 2.5) {
        this.scattered = true;
        d.car.v = Math.min(d.car.v, 1.2);
        d.addComfort(-COMFORT.bump);
        sfx.bump();
        toast(t('tz.ev.sheep.hit'), 'bad', 2800);
      }
    }
    if (fl.time > fl.duration * 0.86 && this.blocker) this.blocker.active = false;
    if (fl.time > fl.duration) {
      this.sheepState = 'done';
      if (this.waited > 0.7 && !this.scattered) {
        d.addComfort(4);
        toast(t('tz.ev.sheep.ok'), 'good', 2400);
        if (this.shepherd) d.bubbles.say(this.shepherd.obj, t('tz.ev.sheep.thanks'), 2.8);
      }
    }
  }

  // ---- Moments with a choice -------------------------------------------------------------------------

  private music(): void {
    const d = this.d;
    const p = this.someone((x) => !x.persona.quiet);
    if (!p) return;
    const quiet = this.riders().find((x) => x.persona.quiet || x.persona.child);
    void d.ask({
      who: p.persona,
      kicker: t('tz.ev.music.k'),
      text: t('tz.ev.music.q'),
      options: [{ label: t('tz.ev.music.calm') }, { label: t('tz.ev.music.fun') }, { label: t('tz.ev.music.none') }],
    }).then((i) => {
      if (i === 0) {
        d.addComfort(2);
        d.say(p.persona, t('tz.ev.music.calmR'));
      } else if (i === 1) {
        if (quiet) {
          d.addComfort(-2);
          d.say(quiet.persona, t('tz.ev.music.funBad'));
        } else {
          d.addComfort(3);
          p.talk += 1;
          d.say(p.persona, t('tz.ev.music.funR'));
        }
      } else if (quiet) {
        d.addComfort(3);
        d.say(quiet.persona, t('tz.ev.music.noneGood'));
      } else d.say(p.persona, t('tz.ev.music.noneR'));
    });
  }

  private talk(): void {
    const d = this.d;
    const p = this.someone();
    if (!p) return;
    void d.ask({
      who: p.persona,
      kicker: t('tz.ev.talk.k'),
      text: tr(p.persona.open),
      options: [{ label: t('tz.ev.talk.ask'), cls: 'btn-primary' }, { label: t('tz.ev.talk.nod') }, { label: t('tz.ev.talk.no') }],
    }).then((i) => {
      if (i === 0) {
        p.talk += 1;
        d.addComfort(2);
        d.say(p.persona, tr(p.persona.story), 7000);
      } else if (i === 1) {
        d.say(p.persona, t('tz.ev.talk.nodR'));
      } else {
        p.talk -= 1;
        d.addComfort(-2);
        d.say(p.persona, t('tz.ev.talk.noR'));
      }
    });
  }

  private air(): void {
    const d = this.d;
    const p = this.someone();
    if (!p) return;
    void d.ask({
      who: p.persona,
      kicker: t('tz.ev.air.k'),
      text: t('tz.ev.air.q'),
      options: [{ label: t('tz.ev.air.ac') }, { label: t('tz.ev.air.win') }, { label: t('tz.ev.air.no') }],
    }).then((i) => {
      if (i === 0) {
        d.addComfort(3);
        d.say(p.persona, t('tz.ev.air.acR'));
      } else if (i === 1) {
        if (d.kmh > 75) d.say(p.persona, t('tz.ev.air.winLoud'));
        else {
          d.addComfort(2);
          d.say(p.persona, t('tz.ev.air.winR'));
        }
      } else {
        d.addComfort(-3);
        p.talk -= 1;
        d.say(p.persona, t('tz.ev.air.noR'));
      }
    });
  }

  private askStop(): void {
    const d = this.d;
    const stop = d.plan.stop;
    const p = this.someone();
    if (!stop || !p || d.s > stop.s - 90) return;
    const tea = stop.kind === 'choyxona';
    void d.ask({
      who: p.persona,
      kicker: t(tea ? 'tz.ev.tea.k' : 'tz.ev.melon.k'),
      text: t(tea ? 'tz.ev.tea.q' : 'tz.ev.melon.q'),
      options: [{ label: t('tz.ev.stop.yes'), cls: 'btn-primary' }, { label: t('tz.ev.stop.no') }],
    }).then((i) => {
      if (i === 0) {
        this.promised = p.persona;
        d.setTarget({ kind: 'stop', s: stop.s, idx: 0, must: false });
        d.say(p.persona, t('tz.ev.stop.yesR'));
      } else {
        d.addComfort(-2);
        d.say(p.persona, t('tz.ev.stop.noR'));
      }
    });
  }

  private askMetan(): void {
    const d = this.d;
    const m = d.plan.metan;
    if (!m || d.s > m.s - 90) return;
    this.metanAsked = true;
    // tea comes first if it is still ahead; gas is next
    if (!d.target) d.setTarget({ kind: 'metan', s: m.s, idx: 0, must: false });
    toast(t('tz.ev.metan.low'), 'info', 3600);
    sfx.nav();
  }

  private sleep(): void {
    const d = this.d;
    const all = this.riders();
    if (!all.length) return;
    const p = all.find((x) => x.persona.child) ?? all.find((x) => x.persona.quiet) ?? all[all.length - 1];
    this.sleepWho = p.persona;
    this.sleepRough = d.roughness;
    this.sleepEnd = d.s + 420;
    d.sensitive = 1.8;
    d.say(p.persona, t(p.persona.child ? 'tz.ev.sleep.child' : 'tz.ev.sleep.self'), 4200);
    d.hud.setBadge(t('tz.ev.sleep.badge'));
  }

  private call(): void {
    const d = this.d;
    const p = this.someone();
    if (!p) return;
    const other = this.riders().find((x) => x !== p) ?? p;
    sfx.ring();
    const eta = clock(d.trip.depart + d.trip.route.hours * 60 + d.lateMin);
    void d.ask({
      cls: 'tz-call',
      kicker: t('tz.call.via'),
      text: t('tz.ev.call.q', p.persona.name, tr(p.persona.relative)),
      extra: h('div', { class: 'tz-masked' }, ico(TI.shield), h('span', null, t('tz.call.hidden'))),
      options: [{ label: t('tz.ev.call.speaker', eta), cls: 'btn-primary' }, { label: t('tz.ev.call.later') }, { label: t('tz.ev.call.hand') }],
    }).then((i) => {
      if (i === 0) {
        p.talk += 1;
        d.addComfort(3);
        d.say(p.persona, t('tz.ev.call.speakerR'));
      } else if (i === 1) {
        d.addComfort(1);
        d.say(p.persona, t('tz.ev.call.laterR'));
      } else {
        d.addComfort(-5);
        other.talk -= 1;
        d.say(other.persona, t('tz.ev.call.handR'));
      }
    });
  }

  // ---- Stops ------------------------------------------------------------------------------------------

  onStopped(tg: Target): void {
    const d = this.d;
    d.hold(true);
    if (tg.kind === 'metan') {
      sfx.fuel();
      d.cut(
        () => {
          this.fuelBase = d.progress() * d.trip.route.km;
          d.lateMin += 6;
          d.addComfort(2);
        },
        () => {
          d.hold(false);
          toast(t('tz.ev.metan.done'), 'good', 2600);
        },
      );
      return;
    }
    const tea = d.plan.stop?.kind === 'choyxona';
    const price = tea ? PRICE.tea : PRICE.melon;
    void d.ask({
      kicker: t(tea ? 'tz.ev.tea.k' : 'tz.ev.melon.k'),
      text: t(tea ? 'tz.ev.tea.at' : 'tz.ev.melon.at'),
      options: [{ label: t(tea ? 'tz.ev.tea.treat' : 'tz.ev.melon.buy'), sub: som(price), cls: 'btn-primary' }, { label: t(tea ? 'tz.ev.tea.each' : 'tz.ev.melon.wait') }],
    }).then((i) => {
      d.cut(
        () => {
          d.lateMin += tea ? 10 : 5;
          d.stopScore = 1;
          if (i === 0) {
            d.spent += price;
            d.addComfort(tea ? 9 : 7);
            if (tea) for (const p of this.riders()) p.talk += 1;
          } else d.addComfort(tea ? 6 : 5);
        },
        () => {
          d.hold(false);
          toast(t(tea ? 'tz.ev.tea.done' : 'tz.ev.melon.done'), 'good', 2600);
          // gas is the next stop if the tank asks for it
          const m = d.plan.metan;
          if (this.metanAsked && m && d.s < m.s - 60 && !d.target) d.setTarget({ kind: 'metan', s: m.s, idx: 0, must: false });
        },
      );
    });
  }

  onMissed(tg: Target): void {
    const d = this.d;
    if (tg.kind === 'stop') {
      if (this.promised) {
        d.stopScore = -1;
        d.addComfort(-6);
        d.say(this.promised, t('tz.ev.stop.missed'));
      }
      const m = d.plan.metan;
      if (this.metanAsked && m && d.s < m.s - 60) d.setTarget({ kind: 'metan', s: m.s, idx: 0, must: false });
    } else if (tg.kind === 'metan') {
      // the car has a small petrol tank for exactly this
      const car = d.trip.car;
      const left = d.trip.route.km * (1 - d.progress());
      const extra = roundTo(left * 600, 1000);
      d.spent += extra;
      d.addComfort(-3);
      this.fuelBase = d.progress() * d.trip.route.km - car.range * 0.55;
      toast(t('tz.ev.metan.missed', som(extra)), 'bad', 3800);
    }
  }

  dispose(): void {
    this.flock?.dispose();
    this.shepherd?.dispose();
  }
}
