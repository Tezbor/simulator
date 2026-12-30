// What keeps a courier coming back: three goals for today, medals for the long run, and the
// sights of Tashkent to find. All of it is counted on the player's own device.
import { km, num, som, t, tr } from '../shared/i18n';
import { EMOTES, open } from '../shared/emotes';
import { persist, save, type CourierSave, type DayCount } from '../shared/store';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { CARS, FAMILY_GOAL, REWARDS, nextMile } from './config';
import type { Game } from './game';

export type Metric = keyof DayCount;

export interface Goal {
  id: Metric;
  target: number;
  reward: number;
  have: number;
  done: boolean;
  text: string;
  /** progress as the player reads it: "3 / 5" */
  count: string;
}

export interface Sight {
  id: string;
  name: string;
  x: number;
  z: number;
}

/** The player's own calendar day, not Greenwich's: a new day starts at midnight in Tashkent. */
export function dayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

export function seeded(text: string): () => number {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// One goal from each group, so every day asks for some work, some good driving and some heart.
const GROUPS: { id: Metric; targets: number[]; rewards: number[] }[][] = [
  [
    { id: 'delivered', targets: [20, 25, 30], rewards: [40_000, 50_000, 60_000] },
    { id: 'onTime', targets: [15, 20, 25], rewards: [40_000, 50_000, 60_000] },
    { id: 'earned', targets: [400_000, 600_000, 800_000], rewards: [40_000, 50_000, 60_000] },
  ],
  [
    { id: 'signals', targets: [8, 10, 12], rewards: [25_000, 30_000, 40_000] },
    { id: 'km', targets: [4, 5, 6], rewards: [25_000, 30_000, 40_000] },
    { id: 'clean', targets: [1], rewards: [50_000] },
  ],
  [
    { id: 'kind', targets: [3, 4, 5], rewards: [25_000, 30_000, 40_000] },
    { id: 'family', targets: [100_000, 150_000, 200_000], rewards: [25_000, 30_000, 40_000] },
    { id: 'sight', targets: [1], rewards: [30_000] },
  ],
];

// ---- medals ---------------------------------------------------------------------------------------

const S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const MEDAL_ICON = {
  box: `<svg viewBox="0 0 24 24" ${S}><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9M7.7 5.2l8.6 4.6"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" ${S}><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.2 2"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" ${S}><path d="M12 3l7.5 2.8v5.4c0 4.6-3 8-7.5 9.8-4.5-1.8-7.5-5.2-7.5-9.8V5.8z"/><path d="m8.7 12 2.3 2.3 4.3-4.6"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" ${S}><path d="M20 12H7.5M12 6l-6 6 6 6"/><path d="M20 7v10"/></svg>`,
  coin: `<svg viewBox="0 0 24 24" ${S}><circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.5-1.4-2.8-1.4-1.7 0-2.9.9-2.9 2.1 0 3 5.9 1.3 5.9 4.3 0 1.2-1.3 2.1-3 2.1-1.4 0-2.5-.6-3-1.5M12 6v1.8M12 16.3V18"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" ${S}><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/></svg>`,
  hand: `<svg viewBox="0 0 24 24" ${S}><path d="M3 11.5 7 8l4 1.5 3-1.5 3 1 4 3"/><path d="m7 8-1.5 6.5 5.5 4.5 6.5-4.5L21 12M11 9.5l-2.5 3 2.5 1.5 2-2"/></svg>`,
  car: `<svg viewBox="0 0 24 24" ${S}><path d="M4 16v-3.5l2-5h12l2 5V16M3 16h18v2.5h-3V16M6 16v2.5H3"/><path d="M5 12.5h14"/><circle cx="7.5" cy="14.3" r=".6"/><circle cx="16.5" cy="14.3" r=".6"/></svg>`,
  flame: `<svg viewBox="0 0 24 24" ${S}><path d="M12 21c-3.6 0-6-2.5-6-5.8 0-2.7 1.7-4.3 3-6.2.9-1.3 1.4-2.9 1.2-5 2.8 1.3 4.4 3.6 4.6 6.3.9-.5 1.5-1.4 1.7-2.5 1 1.5 1.5 3.3 1.5 5.4 0 4.2-2.4 7.8-6 7.8z"/></svg>`,
  road: `<svg viewBox="0 0 24 24" ${S}><path d="M8 3 4.5 21M16 3l3.5 18M12 4v3M12 10.5v3M12 17v3"/></svg>`,
  tower: `<svg viewBox="0 0 24 24" ${S}><path d="M12 2v6M9.5 8h5l-1 4h-3zM10.5 12 8 21M13.5 12 16 21M9.3 16.5h5.4M5 21h14"/></svg>`,
  target: `<svg viewBox="0 0 24 24" ${S}><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/></svg>`,
  star: `<svg viewBox="0 0 24 24" ${S}><path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1-4.5-4.3 6.1-.8z"/></svg>`,
};
type IconId = keyof typeof MEDAL_ICON;

export interface MedalDef {
  id: string;
  /** 1 bronze, 2 silver, 3 gold */
  tier: 1 | 2 | 3;
  icon: IconId;
  need: number;
  have: (s: CourierSave, g: Game) => number;
  /** how the number is written under a locked medal */
  fmt?: (n: number) => string;
}

/** the dearest car in the showroom */
const TOP_CAR = CARS.reduce((a, b) => (b.price > a.price ? b : a));
const wholeKm = (n: number) => km(n * 1000).replace(/[.,]0(?=\D)/, '');

export const MEDALS: MedalDef[] = [
  { id: 'first', tier: 1, icon: 'box', need: 1, have: (s) => s.delivered },
  { id: 'p10', tier: 1, icon: 'box', need: 50, have: (s) => s.delivered },
  { id: 'p50', tier: 2, icon: 'box', need: 250, have: (s) => s.delivered },
  { id: 'p100', tier: 3, icon: 'box', need: 1000, have: (s) => s.delivered },
  { id: 'ontime', tier: 2, icon: 'clock', need: 125, have: (s) => s.life.onTime },
  { id: 'rel', tier: 2, icon: 'star', need: 100, have: (s) => (s.delivered >= 50 ? Math.floor(s.reliability) : Math.min(99, Math.floor(s.reliability))), fmt: (n) => n + '%' },
  { id: 'clean', tier: 1, icon: 'shield', need: 1, have: (s) => s.life.clean },
  { id: 'clean5', tier: 2, icon: 'shield', need: 5, have: (s) => s.life.clean },
  { id: 'signal', tier: 2, icon: 'arrow', need: 50, have: (s) => s.life.signals },
  { id: 'km100', tier: 2, icon: 'road', need: 100, have: (s) => Math.floor(s.life.km), fmt: wholeKm },
  { id: 'shift200', tier: 2, icon: 'coin', need: 1_000_000, have: (s) => s.bestShift, fmt: som },
  { id: 'earn', tier: 3, icon: 'coin', need: 10_000_000, have: (s) => s.life.earned, fmt: som },
  { id: 'family', tier: 2, icon: 'heart', need: FAMILY_GOAL, have: (s) => s.family, fmt: som },
  { id: 'family1m', tier: 3, icon: 'heart', need: 2_000_000, have: (s) => s.family, fmt: som },
  { id: 'kind', tier: 2, icon: 'hand', need: 25, have: (s) => s.kind },
  { id: 'peace', tier: 2, icon: 'hand', need: 1, have: (s) => s.life.calmed },
  { id: 'sticker', tier: 1, icon: 'star', need: 100, have: (s) => s.life.sticker },
  { id: 'cars3', tier: 2, icon: 'car', need: 3, have: (s) => Math.max(s.cars.length, 1 + CARS.findIndex((c) => c.id === s.car)) },
  { id: 'top', tier: 3, icon: 'car', need: 1, have: (s) => (s.cars.includes(TOP_CAR.id) ? 1 : 0), fmt: () => TOP_CAR.make + ' ' + TOP_CAR.name },
  { id: 'biz1', tier: 2, icon: 'coin', need: 1, have: (s) => s.biz.length },
  { id: 'biz5', tier: 3, icon: 'coin', need: 5, have: (s) => s.biz.length },
  { id: 'catch', tier: 1, icon: 'box', need: 5, have: (s) => s.caught },
  { id: 'floors', tier: 2, icon: 'arrow', need: 30, have: (s) => s.life.floors },
  { id: 'fly', tier: 1, icon: 'tower', need: 1, have: (s) => s.air.n },
  { id: 'fly200', tier: 3, icon: 'tower', need: 200, have: (s) => Math.floor(s.air.km), fmt: wholeKm },
  { id: 'drone10', tier: 2, icon: 'box', need: 10, have: (s) => s.air.drops },
  { id: 'stars', tier: 3, icon: 'star', need: 6, have: (s) => s.met.length },
  { id: 'streak3', tier: 1, icon: 'flame', need: 3, have: (s) => s.streak },
  { id: 'streak7', tier: 3, icon: 'flame', need: 7, have: (s) => s.streak },
  { id: 'goals', tier: 1, icon: 'target', need: 1, have: (s) => s.life.goalDays },
  { id: 'goals7', tier: 3, icon: 'target', need: 7, have: (s) => s.life.goalDays },
  { id: 'sights', tier: 3, icon: 'tower', need: 0, have: (s) => s.sights.length },
];

export const medalIcon = (m: MedalDef): string => MEDAL_ICON[m.icon];
export const GOAL_ICON: Record<Metric, string> = {
  delivered: MEDAL_ICON.box, onTime: MEDAL_ICON.clock, earned: MEDAL_ICON.coin, signals: MEDAL_ICON.arrow, km: MEDAL_ICON.road,
  clean: MEDAL_ICON.shield, kind: MEDAL_ICON.hand, family: MEDAL_ICON.heart, sight: MEDAL_ICON.tower,
};
export const FLAME = MEDAL_ICON.flame;
export const TARGET = MEDAL_ICON.target;

export class Progress {
  /** medals won since the shift began, for the summary */
  won: string[] = [];
  private kmAcc = 0;
  /** the dances that are open already */
  private moves = new Set(EMOTES.filter(open).map((e) => e.id));
  private sightsAll: Sight[];

  constructor(private g: Game) {
    this.sightsAll = g.sights;
    this.roll();
  }

  /** A new day wipes the counters and deals three new goals. */
  roll(): void {
    const s = save().courier;
    const today = dayKey();
    if (s.daily.date === today) return;
    s.daily = { date: today, paid: [], bonus: false, delivered: 0, onTime: 0, earned: 0, signals: 0, kind: 0, family: 0, km: 0, clean: 0, sight: 0 };
    persist();
  }

  /** The sight today's goal sends the courier to (the same one all day). */
  sightOfDay(): Sight | null {
    const list = this.sightsAll;
    if (!list.length) return null;
    return list[Math.floor(seeded(save().courier.daily.date + ':sight')() * list.length)];
  }

  goals(): Goal[] {
    const s = save().courier;
    const rnd = seeded(s.daily.date + ':goals');
    const out: Goal[] = [];
    for (const group of GROUPS) {
      let pool = group;
      if (!this.sightsAll.length) pool = group.filter((d) => d.id !== 'sight');
      const d = pool[Math.floor(rnd() * pool.length)];
      const k = Math.floor(rnd() * d.targets.length);
      const target = d.targets[k];
      const have = Math.min(target, s.daily[d.id]);
      const big = d.id === 'earned' || d.id === 'family';
      const text = d.id === 'sight' ? t('c.goal.sight', this.sightOfDay()?.name ?? '') : t('c.goal.' + d.id, big ? som(target) : num(target));
      const shown = d.id === 'km' ? km(Math.floor(have * 10) * 100).replace(/\s*(km|км)$/, '') : String(have);
      out.push({
        id: d.id, target, reward: d.rewards[k], have, done: s.daily.paid.includes(d.id), text,
        count: big ? num(Math.floor(have / 1000)) + ' / ' + num(target / 1000) + ' ' + t('c.goal.k') : shown + ' / ' + target,
      });
    }
    return out;
  }

  /** How many of today's goals are done. */
  doneToday(): number {
    return this.goals().filter((x) => x.done).length;
  }

  /** Something countable happened. */
  bump(metric: Metric, n = 1): void {
    this.roll();
    const s = save().courier;
    s.daily[metric] += n;
    if (metric === 'km') s.life.km += n;
    else if (metric === 'onTime') s.life.onTime += n;
    else if (metric === 'signals') s.life.signals += n;
    else if (metric === 'clean') s.life.clean += n;
    else if (metric === 'earned') s.life.earned += n;
    const goals = this.goals();
    for (const goal of goals) {
      if (goal.id !== metric || goal.done || s.daily[metric] < goal.target) continue;
      s.daily.paid.push(goal.id);
      goal.done = true;
      this.g.pay(goal.reward, 'bonus', true);
      sfx.fanfare();
      toast(t('c.goal.done', goal.text, som(goal.reward)), 'money', 4600);
    }
    if (!s.daily.bonus && goals.every((x) => x.done)) {
      s.daily.bonus = true;
      s.life.goalDays++;
      this.g.pay(REWARDS.allGoals, 'bonus', true);
      toast(t('c.goal.all', som(REWARDS.allGoals)), 'money', 5200);
    }
    this.check();
  }

  /** So many parcels are worth a bonus: the money is his at once, and the director phones about it. */
  miles(): void {
    const c = save().courier;
    let sum = 0, at = c.miles;
    for (let m = nextMile(at); m.at <= c.delivered; m = nextMile(at)) { at = m.at; sum += m.sum; }
    if (!sum) return;
    c.miles = at;
    this.g.pay(sum, 'miles', true);
    this.g.calls.cheer(at, sum);
  }

  /** Metres driven: counted in steps of 100 m so the save is not rewritten every frame. */
  drove(metres: number): void {
    this.kmAcc += metres;
    if (this.kmAcc >= 100) { this.kmAcc -= 100; this.bump('km', 0.1); }
  }

  /** The courier is near a sight: the first time ever it is a find, and it may be today's goal. */
  near(sight: Sight): void {
    const s = save().courier;
    if (!s.sights.includes(sight.id)) {
      s.sights.push(sight.id);
      this.g.pay(REWARDS.sight, 'bonus', true);
      sfx.ok();
      toast(t('c.sight.found', sight.name, som(REWARDS.sight)) + ' · ' + this.sightsAll.filter((q) => s.sights.includes(q.id)).length + ' / ' + this.sightsAll.length, 'good', 4600);
      this.check();
    }
    if (s.daily.sight === 0 && this.sightOfDay()?.id === sight.id && this.goals().some((x) => x.id === 'sight')) this.bump('sight');
  }

  need(m: MedalDef): number {
    return m.id === 'sights' ? 12 : m.need;
  }

  /** A medal as the player reads it: its name, what it asks for, and how far along they are. */
  medal(m: MedalDef): { name: string; text: string; have: boolean; progress: string; reward: number } {
    const s = save().courier;
    const need = this.need(m);
    const fmt = m.fmt ?? num;
    const got = Math.min(need, m.have(s, this.g));
    return {
      name: t('c.md.' + m.id),
      text: t('c.md.' + m.id + '.d', fmt(need)),
      have: s.achievements.includes(m.id),
      progress: need > 1 ? fmt(got) + ' / ' + fmt(need) : '',
      reward: REWARDS.medal[m.tier],
    };
  }

  /** Hand out any medal that has just been earned. */
  check(): void {
    const s = save().courier;
    for (const m of MEDALS) {
      if (s.achievements.includes(m.id) || m.have(s, this.g) < this.need(m)) continue;
      s.achievements.push(m.id);
      this.won.push(m.id);
      const reward = REWARDS.medal[m.tier];
      this.g.pay(reward, 'bonus', true);
      sfx.fanfare();
      toast(t('c.md.won', t('c.md.' + m.id), som(reward)), 'good', 5200);
    }
    // a dance that has just been earned; a code opens them all, and that is said once
    const fresh = EMOTES.filter((e) => !this.moves.has(e.id) && open(e));
    for (const e of fresh) { this.moves.add(e.id); if (fresh.length < 3) toast(`${e.sign} ${t('emo.new', tr(e.name))}`, 'good', 4200); }
    persist();
  }
}
