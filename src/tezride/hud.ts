// What the driver sees over the road: route, comfort, speed, passengers and the cards that ask
// for a decision. Plain DOM; numbers are written only when they change.
import { btn, clear, h } from '../shared/dom';
import { clock, t, tr } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { CITIES } from './config';
import type { Persona } from './people';
import type { Trip } from './trip';
import { TI, avatar, faceSvg, ico, moodOf, kms } from './ui';

export interface CardOption {
  label: string;
  sub?: string;
  cls?: string;
}

export interface CardOpts {
  who?: Persona;
  /** a line above the text: who is speaking or what is happening */
  kicker?: string;
  text: string;
  options: CardOption[];
  cls?: string;
  /** extra element under the text (the hidden-number strip of a call) */
  extra?: HTMLElement;
}

export class Hud {
  el: HTMLElement;
  private speedEl: HTMLElement;
  private limitEl: HTMLElement;
  private speedBox: HTMLElement;
  private comfortBar: HTMLElement;
  private comfortNum: HTMLElement;
  private comfortBox: HTMLElement;
  private comfortLbl: HTMLElement;
  private facesEl: HTMLElement;
  private faces: HTMLElement[] = [];
  private dot: HTMLElement;
  private kmEl: HTMLElement;
  private clockEl: HTMLElement;
  private chip: HTMLElement;
  private chipText: HTMLElement;
  private chipDist: HTMLElement;
  private badgeEl: HTMLElement;
  private sayEl: HTMLElement;
  private fuelEl: HTMLElement;
  private fuelBar: HTMLElement;
  private flashEl: HTMLElement;
  private fadeEl: HTMLElement;
  private hintEl: HTMLElement;
  private cardHost: HTMLElement;
  private fromEl: HTMLElement;
  private toEl: HTMLElement;
  private sayTimer = 0;
  private last = { speed: -1, limit: -1, comfort: -1, km: -1, clock: -1, chip: '', dist: '', fuel: -1, over: false, face: '' };
  private boarded: boolean[];
  cardOpen = false;

  constructor(host: HTMLElement, private trip: Trip, onPause: () => void) {
    this.boarded = trip.passengers.map(() => false);
    this.speedEl = h('b', null, '0');
    this.limitEl = h('span', { class: 'tz-limit' }, '70');
    this.speedBox = h('div', { class: 'tz-speed' }, h('div', { class: 'tz-speed-num' }, this.speedEl, h('small', null, t('tz.hud.kmh'))), this.limitEl);
    this.comfortBar = h('i');
    this.comfortNum = h('b', null, '0');
    this.comfortLbl = h('span', null, t('tz.hud.comfort'));
    this.facesEl = h('div', { class: 'tz-faces' });
    this.comfortBox = h(
      'div',
      { class: 'tz-comfort' },
      h('div', { class: 'tz-comfort-top' }, ico(TI.smile), this.comfortLbl, this.comfortNum),
      h('div', { class: 'bar' }, this.comfortBar),
      this.facesEl,
    );
    this.dot = h('i', { class: 'tz-route-dot' });
    this.kmEl = h('span', null, '');
    this.clockEl = h('span', null, '');
    this.fromEl = h('span', null, '');
    this.toEl = h('span', null, '');
    this.fuelBar = h('i');
    this.fuelEl = h('div', { class: 'tz-fuel' }, ico(TI.fuel), h('div', { class: 'bar' }, this.fuelBar));
    const route = h(
      'div',
      { class: 'tz-route' },
      h('div', { class: 'tz-route-names' }, this.fromEl, h('span', { class: 'tz-route-meta' }, this.kmEl, ' · ', this.clockEl), this.toEl),
      h('div', { class: 'tz-route-bar' }, this.dot),
    );
    this.chipText = h('span', null, '');
    this.chipDist = h('b', null, '');
    this.chip = h('div', { class: 'tz-chip hidden' }, ico(TI.pin), this.chipText, this.chipDist);
    this.badgeEl = h('div', { class: 'tz-badge hidden' });
    this.sayEl = h('div', { class: 'tz-say hidden' });
    this.flashEl = h('div', { class: 'tz-flash' });
    this.fadeEl = h('div', { class: 'tz-fade' });
    this.hintEl = h('div', { class: 'tz-hint hidden' });
    this.cardHost = h('div', { class: 'tz-cards' });
    this.el = h(
      'div',
      { class: 'tz-hud' },
      h('div', { class: 'tz-hud-top' }, btn(ico(TI.pause), onPause, 'icon-btn tz-pause', { 'aria-label': t('tz.pause.title') }), route),
      h('div', { class: 'tz-hud-row' }, this.comfortBox, h('div', { class: 'tz-hud-right' }, this.speedBox, this.fuelEl)),
      this.chip,
      this.badgeEl,
      this.sayEl,
      this.hintEl,
      this.flashEl,
      this.fadeEl,
      this.cardHost,
    );
    host.appendChild(this.el);
    this.relabel();
    this.renderFaces(80);
  }

  /** Texts that do not change while driving: call again when the language changes. */
  relabel(): void {
    this.fromEl.textContent = tr(CITIES[this.trip.route.from].name);
    this.toEl.textContent = tr(CITIES[this.trip.route.to].name);
    this.comfortLbl.textContent = t('tz.hud.comfort');
    this.last.km = -1;
    this.last.clock = -1;
    this.last.chip = '';
  }

  private moodAt(i: number, comfort: number): number {
    return this.boarded[i] ? moodOf(comfort + (this.trip.passengers[i].mood - 62) * 0.3) : -1;
  }

  private paintFace(i: number, mood: number): void {
    const el = this.faces[i];
    if (!el) return;
    el.classList.toggle('off', mood < 0);
    el.innerHTML = mood < 0 ? '' : faceSvg(mood);
  }

  private renderFaces(comfort: number): void {
    clear(this.facesEl);
    this.faces = this.trip.passengers.map((p) => {
      const el = h('span', { class: 'tz-face', title: p.persona.name });
      this.facesEl.appendChild(el);
      return el;
    });
    this.faces.forEach((_, i) => this.paintFace(i, this.moodAt(i, comfort)));
    this.last.face = '';
  }

  setBoarded(i: number, on: boolean, comfort: number): void {
    this.boarded[i] = on;
    this.paintFace(i, this.moodAt(i, comfort));
    this.last.face = '';
    const el = this.faces[i];
    if (el) {
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
    }
  }

  setSpeed(kmh: number, limit: number, over: boolean): void {
    const v = Math.round(kmh);
    if (v !== this.last.speed) {
      this.last.speed = v;
      this.speedEl.textContent = String(v);
    }
    if (limit !== this.last.limit) {
      this.last.limit = limit;
      this.limitEl.textContent = String(limit);
      this.limitEl.classList.remove('pop');
      void this.limitEl.offsetWidth;
      this.limitEl.classList.add('pop');
    }
    if (over !== this.last.over) {
      this.last.over = over;
      this.speedBox.classList.toggle('over', over);
    }
  }

  setComfort(value: number): void {
    const v = Math.round(value);
    if (v === this.last.comfort) return;
    const drop = v < this.last.comfort - 1;
    this.last.comfort = v;
    this.comfortNum.textContent = String(v);
    this.comfortBar.style.width = v + '%';
    this.comfortBox.dataset.level = v >= 75 ? 'good' : v >= 50 ? 'mid' : 'low';
    if (drop) {
      this.comfortBox.classList.remove('hit');
      void this.comfortBox.offsetWidth;
      this.comfortBox.classList.add('hit');
    }
    let key = '';
    for (let i = 0; i < this.faces.length; i++) key += this.moodAt(i, v);
    if (key !== this.last.face) {
      this.last.face = key;
      for (let i = 0; i < this.faces.length; i++) this.paintFace(i, this.moodAt(i, v));
    }
  }

  setProgress(frac: number, kmLeft: number, minutes: number): void {
    this.dot.style.left = Math.max(0, Math.min(100, frac * 100)).toFixed(1) + '%';
    const km = Math.round(kmLeft);
    if (km !== this.last.km) {
      this.last.km = km;
      this.kmEl.textContent = kms(km);
    }
    const m = Math.floor(minutes);
    if (m !== this.last.clock) {
      this.last.clock = m;
      this.clockEl.textContent = clock(m);
    }
  }

  setObjective(text: string | null, dist = '', urgent = false): void {
    if (text === null) {
      if (this.last.chip !== '') {
        this.last.chip = '';
        this.chip.classList.add('hidden');
      }
      return;
    }
    if (text !== this.last.chip) {
      this.last.chip = text;
      this.chipText.textContent = text;
      this.chip.classList.remove('hidden');
    }
    if (dist !== this.last.dist) {
      this.last.dist = dist;
      this.chipDist.textContent = dist;
    }
    this.chip.classList.toggle('urgent', urgent);
  }

  setBadge(text: string | null): void {
    if (text === null) this.badgeEl.classList.add('hidden');
    else {
      this.badgeEl.textContent = text;
      this.badgeEl.classList.remove('hidden');
    }
  }

  setFuel(frac: number, low: boolean): void {
    const v = Math.round(frac * 100);
    if (v === this.last.fuel) return;
    this.last.fuel = v;
    this.fuelBar.style.width = v + '%';
    this.fuelEl.classList.toggle('low', low);
  }

  /** A passenger speaks: a bubble under the faces. */
  say(who: Persona | null, text: string, ms = 3200): void {
    clear(this.sayEl);
    if (who) this.sayEl.appendChild(avatar(who, 'sm'));
    this.sayEl.appendChild(h('span', null, who ? h('b', null, who.name + ': ') : null, text));
    this.sayEl.classList.remove('hidden', 'in');
    void this.sayEl.offsetWidth;
    this.sayEl.classList.add('in');
    window.clearTimeout(this.sayTimer);
    this.sayTimer = window.setTimeout(() => this.sayEl.classList.add('hidden'), ms);
  }

  /** Black out the picture for a cut: a stop for tea, a tow back to the road. */
  fade(on: boolean): void {
    this.fadeEl.classList.toggle('on', on);
  }

  /** A line of help at the bottom, above the pedals. `null` hides it. */
  hint(text: string | null): void {
    if (text === null) this.hintEl.classList.add('hidden');
    else {
      if (this.hintEl.textContent !== text) this.hintEl.textContent = text;
      this.hintEl.classList.remove('hidden');
    }
  }

  flash(): void {
    this.flashEl.classList.remove('on');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('on');
  }

  /** A decision. Resolves with the index of the option taken. */
  card(o: CardOpts): Promise<number> {
    this.cardOpen = true;
    return new Promise((resolve) => {
      const pickOption = (i: number): void => {
        if (!card.isConnected) return;
        sfx.tap();
        card.classList.add('out');
        window.setTimeout(() => card.remove(), 180);
        this.cardOpen = false;
        resolve(i);
      };
      const card = h(
        'div',
        { class: 'tz-card ' + (o.cls ?? ''), role: 'dialog' },
        h(
          'div',
          { class: 'tz-card-head' },
          o.who ? avatar(o.who) : null,
          h('div', { class: 'grow' }, o.kicker ? h('span', { class: 'tz-card-kicker' }, o.kicker) : null, o.who ? h('b', null, o.who.name) : null),
        ),
        h('p', { class: 'tz-card-text' }, o.text),
        o.extra ?? null,
        h(
          'div',
          { class: 'tz-card-opts' },
          o.options.map((op, i) => btn([h('span', null, op.label), op.sub ? h('small', null, op.sub) : null], () => pickOption(i), 'btn tz-opt ' + (op.cls ?? ''))),
        ),
      );
      card.dataset.options = String(o.options.length);
      (card as unknown as { pick: (i: number) => void }).pick = pickOption;
      clear(this.cardHost);
      this.cardHost.appendChild(card);
    });
  }

  /** For the self-driving test mode: take an option of the open card. */
  pick(i: number): boolean {
    const card = this.cardHost.firstElementChild as (HTMLElement & { pick?: (i: number) => void }) | null;
    if (!card || !card.pick) return false;
    card.pick(i);
    return true;
  }

  show(on: boolean): void {
    this.el.classList.toggle('cine', !on);
  }

  dispose(): void {
    window.clearTimeout(this.sayTimer);
    this.el.remove();
  }
}
