// The shell around the game: which screen is up, the trip being planned, the save, and the
// test hook `window.__tz`.
import { disposeCarCaches } from '../engine/cars';
import { disposePeopleCaches } from '../engine/people';
import { preload } from '../engine/preload';
import { stopEngine } from '../shared/audio';
import { reached } from '../shared/count';
import { clear, h, mulberry32 } from '../shared/dom';
import { onLang, t } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { CARS, ROUTES, carById, routeById, type RouteDef, type TzCar } from './config';
import { DriveSession } from './drive';
import { crashScreen, homeScreen, postScreen, requestsScreen, setupScreen, showHow, summaryScreen, type RequestState } from './screens';
import { storyScreen, type StoryState } from './story';
import { accept, makeRequests, suggestFor, summarise, toPassenger, type DriveResult, type Summary, type Trip, type TripPlan } from './trip';

export type ScreenName = 'home' | 'setup' | 'post' | 'requests' | 'summary' | 'crash' | 'story' | 'drive';

export interface Draft {
  carId: string;
  routeId: string;
  seats: 3 | 4;
  price: number;
  /** the player moved the price away from the suggestion */
  priceTouched: boolean;
  onePoint: boolean;
  parcels: boolean;
  depart: number;
  day: 0 | 1;
}

export interface Gains {
  summary: Summary;
  newRoutes: RouteDef[];
  /** a car the player can now afford, or the next one to save for */
  affordable: TzCar | null;
  nextCar: TzCar | null;
}

export function routeOpen(r: RouteDef): boolean {
  return save().tezride.trips >= r.needTrips;
}

export function departTimes(r: RouteDef): number[] {
  return r.km > 150 ? [7 * 60 + 30, 11 * 60, 14 * 60 + 30] : [9 * 60, 15 * 60, 18 * 60];
}

export class App {
  el: HTMLElement;
  draft: Draft;
  trip: Trip | null = null;
  result: DriveResult | null = null;
  gains: Gains | null = null;
  session: DriveSession | null = null;
  reqs: RequestState | null = null;
  story: StoryState | null = null;
  screen: ScreenName = 'home';
  private body: HTMLElement;
  private leave: (() => void)[] = [];
  private offLang: () => void;
  private disposed = false;

  constructor(root: HTMLElement, public exit: () => void) {
    this.el = h('div', { class: 'tz game-ui' });
    this.body = h('div', { class: 'tz-body' });
    this.el.appendChild(this.body);
    root.appendChild(this.el);
    const sv = save().tezride;
    if (!CARS.some((c) => c.id === sv.car) || !sv.cars.includes(sv.car)) sv.car = sv.cars[0] ?? 'nexia';
    const route = ROUTES.find((r) => routeOpen(r)) ?? ROUTES[0];
    this.draft = { carId: sv.car, routeId: route.id, seats: 3, price: 0, priceTouched: false, onePoint: true, parcels: false, depart: departTimes(route)[2], day: 0 };
    this.draft.price = suggestFor(this.plan());
    this.offLang = onLang(() => this.refresh());
    this.installDebug();
    this.go('home');
  }

  plan(): TripPlan {
    const d = this.draft;
    return { route: routeById(d.routeId), car: carById(d.carId), seats: d.seats, price: d.price, onePoint: d.onePoint, parcels: d.parcels, depart: d.depart };
  }

  /** Something to undo when the screen changes: a timer, a listener. */
  onLeave(fn: () => void): void {
    this.leave.push(fn);
  }

  private clearScreen(): void {
    for (const fn of this.leave) fn();
    this.leave.length = 0;
    this.el.querySelectorAll('.sheet-wrap, .tz-how').forEach((e) => e.remove());
    // words about the last screen have no place on the next one
    document.querySelectorAll('.toasts .toast').forEach((e) => e.remove());
    clear(this.body);
  }

  go(name: ScreenName): void {
    if (this.disposed) return;
    if (name !== 'drive') this.closeSession();
    this.clearScreen();
    this.screen = name;
    this.el.dataset.screen = name;
    if (name === 'requests') reached('tezride', 2);
    let node: HTMLElement;
    switch (name) {
      case 'setup': node = setupScreen(this); break;
      case 'post': node = postScreen(this); break;
      case 'requests': node = requestsScreen(this); break;
      case 'summary': node = summaryScreen(this); break;
      case 'crash': node = crashScreen(this); break;
      case 'story': node = storyScreen(this); break;
      default: node = homeScreen(this);
    }
    this.body.appendChild(node);
  }

  /** The language changed: say everything again. */
  refresh(): void {
    if (this.screen === 'drive') this.session?.relabel();
    else this.go(this.screen);
  }

  startDrive(): void {
    const trip = this.trip;
    if (!trip) return;
    const run = (): void => {
      if (this.disposed) return;
      this.closeSession();
      this.clearScreen();
      this.screen = 'drive';
      this.el.dataset.screen = 'drive';
      reached('tezride', 3);
      const build = (): void => {
        if (this.disposed || this.screen !== 'drive' || this.session) return;
        for (const p of trip.passengers) p.talk = 0;
        this.session = new DriveSession(this.body, trip, {
          onDone: (r) => this.finish(r),
          onCrash: (r) => {
            save().tezride.crashes++;
            persist();
            this.result = r;
            this.go('crash');
          },
          onQuit: () => this.go('home'),
          onHelp: (host, done) => showHow(host, done),
        });
        this.session.start();
      };
      // cars, people and trees come first; the road is built when they are there
      this.onLeave(preload(this.body, { cars: [...new Set([trip.car.model ?? 'nexia', 'cobalt', 'nexia', 'lacetti', 'spark', 'damas'])], later: ['malibu', 'matiz', 'tracker', 'bus'], people: true, trees: true }, build));
      this.buildNow = build;
    };
    run();
  }

  /** Set while the road is loading: lets a test build it without waiting for a timer. */
  private buildNow: (() => void) | null = null;

  private finish(r: DriveResult): void {
    const trip = this.trip;
    if (!trip) return;
    const sv = save().tezride;
    const before = sv.trips;
    const summary = summarise(trip, r);
    sv.coins += summary.coins;
    sv.trips += 1;
    reached('tezride', sv.trips >= 5 ? 5 : 4);
    sv.starSum += summary.reviews.reduce((a, x) => a + x.stars, 0);
    sv.starCount += summary.reviews.length;
    sv.bestComfort = Math.max(sv.bestComfort, r.comfort);
    sv.savedTotal += summary.saved;
    sv.fuelCovered += Math.min(summary.paid, summary.fuel);
    const newRoutes = ROUTES.filter((x) => x.needTrips > before && x.needTrips <= sv.trips);
    sv.routes = ROUTES.filter((x) => x.needTrips <= sv.trips).map((x) => x.id);
    persist();
    const locked = CARS.filter((c) => !sv.cars.includes(c.id)).sort((a, b) => a.price - b.price);
    const affordable = locked.filter((c) => c.price <= sv.coins).pop() ?? null;
    const nextCar = affordable ? null : locked[0] ?? null;
    this.result = r;
    this.gains = { summary, newRoutes, affordable, nextCar };
    this.go('summary');
  }

  private closeSession(): void {
    if (this.session) {
      this.session.dispose();
      this.session = null;
    }
    this.buildNow = null;
    stopEngine();
  }

  // ---- For tests: window.__tz --------------------------------------------------------------------------

  private installDebug(): void {
    const app = this;
    const need = (): DriveSession => {
      if (!app.session && app.buildNow) app.buildNow();
      if (!app.session) throw new Error('no drive is running: call __tz.quick() first');
      return app.session;
    };
    const api = {
      app,
      get session(): DriveSession | null {
        return app.session;
      },
      /** What is going on, as plain data. */
      state(): Record<string, unknown> {
        const s = app.session;
        const sv = save().tezride;
        return {
          screen: app.screen,
          save: { coins: sv.coins, trips: sv.trips, cars: sv.cars, car: sv.car, storyDone: sv.storyDone, tutorialDone: sv.tutorialDone },
          drive: s
            ? {
                phase: s.phase, s: Math.round(s.s), length: Math.round(s.path.length), d: +s.d.toFixed(2), kmh: Math.round(s.kmh), limit: s.limit,
                comfort: Math.round(s.comfort), target: s.target ? s.target.kind + '@' + Math.round(s.target.s) : null, boarded: s.boarded.slice(),
                time: Math.round(s.time), fines: s.fines, card: s.hud.cardOpen, paused: s.paused,
                features: s.plan.features.map((f) => f.kind + '@' + Math.round(f.s)),
              }
            : null,
        };
      },
      /** Straight to the wheel: a trip with passengers already agreed. With `now` off, cars and trees load first, as for a player. */
      quick(routeId = 'nam-and', seats: 3 | 4 = 3, carId = 'nexia', onePoint = true, now = true): void {
        const route = routeById(routeId);
        const car = carById(carId);
        const plan: TripPlan = { route, car, seats, price: 0, onePoint, parcels: false, depart: departTimes(route)[2] };
        plan.price = suggestFor(plan);
        const trip: Trip = { ...plan, passengers: [], parcel: 0 };
        let left: number = seats;
        for (const r of makeRequests(plan, mulberry32(7))) {
          if (r.seats > left) continue;
          accept(r);
          trip.passengers.push(toPassenger(r, trip.passengers.length, onePoint));
          left -= r.seats;
          if (left <= 0) break;
        }
        app.trip = trip;
        save().tezride.tutorialDone = true;
        app.startDrive();
        if (now) need();
      },
      /** Jump along the road: metres, or a share of the whole road if 1 or less. */
      teleport(to: number): void {
        const s = need();
        s.teleport(to <= 1 ? s.path.length * to : to);
        s.events.resync();
      },
      /** Everyone aboard, the car just outside the city of arrival. */
      skip(): Promise<void> {
        return need().debugToArrival();
      },
      comfort(n: number): void {
        const s = need();
        s.comfort = Math.max(0, Math.min(100, n));
      },
      /** Let the game drive itself (and answer its own questions with option `choice`). */
      auto(on = true, choice = 0): void {
        const s = need();
        s.auto = on;
        s.autoChoice = choice;
      },
      /** Run the drive for `seconds` without waiting for frames; works in a hidden tab. */
      async run(seconds: number): Promise<Record<string, unknown>> {
        await need().advance(seconds);
        return api.state();
      },
      /** Drive to the end on autopilot. */
      async finish(maxSeconds = 900): Promise<Record<string, unknown>> {
        const s = need();
        s.auto = true;
        let left = maxSeconds;
        while (left > 0 && app.session === s && s.phase !== 'done' && s.phase !== 'crashed') {
          await s.advance(2);
          left -= 2;
        }
        if (app.session === s) await s.advance(3);
        return api.state();
      },
      unlock(): void {
        const sv = save().tezride;
        sv.coins += 5000;
        sv.trips = Math.max(sv.trips, 3);
        persist();
        app.refresh();
      },
      reset(): void {
        const sv = save().tezride;
        Object.assign(sv, { coins: 0, cars: ['nexia'], car: 'nexia', routes: ['nam-and', 'nam-far'], trips: 0, starSum: 0, starCount: 0, bestComfort: 0, savedTotal: 0, fuelCovered: 0, crashes: 0, storyDone: false, tutorialDone: false });
        persist();
        app.go('home');
      },
      go(name: ScreenName): void {
        app.go(name);
      },
    };
    // Like the courier game's hook: not on the public address, unless ?debug is in the link.
    if (location.hostname !== 'simulator.tezbor.uz' || location.search.includes('debug')) (window as unknown as { __tz?: unknown }).__tz = api;
  }

  dispose(): void {
    if (this.disposed) return;
    this.closeSession();
    this.clearScreen();
    this.disposed = true;
    this.offLang();
    this.el.remove();
    disposeCarCaches();
    disposePeopleCaches();
    delete (window as unknown as { __tz?: unknown }).__tz;
  }
}
