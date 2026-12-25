// Conversations: a voice, the words at the bottom of the picture, and now and then a choice.
import '../styles/talk.css';
import { btn, clear, h } from '../shared/dom';
import { addTable, t } from '../shared/i18n';
import { playClip, sfx, stopClips } from '../shared/audio';
import type { Person } from '../engine/people';
import { speak } from '../engine/people';
import { CAST, LINES, NAMES } from './lines';

addTable(Object.fromEntries(Object.entries(LINES).map(([k, l]) => ['v.' + k, [l[1], l[2], l[3]] as [string, string, string]])));
addTable(Object.fromEntries(Object.entries(NAMES).map(([k, n]) => ['who.' + k, n])));

const FILES = import.meta.glob<string>('./voice/*.mp3', { eager: true, query: '?url', import: 'default' });
export type Who = keyof typeof CAST;

export const lineOf = (id: string): string => t('v.' + id);
export const whoOf = (id: string): string => LINES[id]?.[0] ?? 'me';
/** How long the words take to say when there is no recording, seconds. */
const guess = (id: string): number => 0.7 + (LINES[id]?.[1].length ?? 20) * 0.062;

export interface SayOpts { volume?: number; speaker?: boolean; muffled?: boolean; phone?: boolean; p?: Person | null }
/** Says a line aloud. Resolves at once with the seconds it is going to take. */
export async function voice(id: string, o: SayOpts = {}): Promise<number> {
  const u = FILES[`./voice/${id}.mp3`], g = guess(id);
  if (o.p) speak(o.p, g);
  const sec = u ? await playClip([u], { volume: o.volume ?? 1, speaker: o.speaker, muffled: o.muffled, phone: o.phone }) : 0;
  if (sec && o.p) speak(o.p, sec);
  return sec || g;
}
export const hush = stopClips;

export interface TalkOpts {
  /** seconds on the game's own clock, which stops while the game does */
  wait: (sec: number) => Promise<void>;
  /** whoever says the next line: turn the camera, move the mouth */
  with?: (who: string, id: string) => Person | null | void;
  speaker?: (who: string) => boolean;
  /** heard through the telephone */
  phone?: (who: string) => boolean;
  /** behind a door */
  muffled?: (who: string) => boolean;
  cls?: string;
}

/** The strip with the words. One conversation at a time in one host. */
export class Talk {
  private el = h('div', { class: 'talk' });
  private name = h('b', { class: 'talk-who' });
  private text = h('p', { class: 'talk-text' });
  private opts = h('div', { class: 'talk-opts' });
  private skip: (() => void) | null = null;
  private turn = 0;
  /** left before its end: whoever waits for a line gets out at once */
  gone = false;

  constructor(host: HTMLElement, private o: TalkOpts) {
    if (o.cls) this.el.classList.add(o.cls);
    this.el.append(h('div', { class: 'talk-box' }, this.name, this.text), this.opts);
    this.el.addEventListener('click', () => this.skip?.());
    this.el.hidden = true;
    host.appendChild(this.el);
  }

  /** Somebody is talking, or an answer is expected. */
  get on(): boolean { return !this.gone && !this.el.hidden; }

  show(who: string, text: string): void {
    this.el.hidden = false;
    this.el.dataset.who = who === 'me' ? 'me' : 'them';
    this.name.textContent = t('who.' + who);
    this.text.textContent = text;
    this.text.classList.remove('in');
    void this.text.offsetWidth;
    this.text.classList.add('in');
  }

  /** Lines one after another. A tap goes on to the next. */
  async say(...ids: string[]): Promise<void> {
    const mine = ++this.turn;
    for (const id of ids) {
      if (this.gone || mine !== this.turn) return;
      const who = whoOf(id);
      clear(this.opts);
      this.show(who, lineOf(id));
      const p = this.o.with?.(who, id) ?? null;
      let next = (): void => undefined;
      const tapped = new Promise<void>((r) => { next = r; });
      this.skip = () => { sfx.tap(); next(); };
      const sec = await Promise.race([voice(id, { p, speaker: this.o.speaker?.(who), phone: this.o.phone?.(who), muffled: this.o.muffled?.(who) }), tapped.then(() => 0)]);
      if (sec) await Promise.race([this.o.wait(sec + 0.28), tapped]);
      this.skip = null;
      hush();
      if (p) speak(p, 0);
    }
  }

  /** Two to four things to say; the one picked is then said aloud. */
  async pick(...ids: string[]): Promise<number> {
    const n = await this.choose(ids.map(lineOf));
    await this.say(ids[n]);
    return n;
  }

  /** Buttons only: resolves with the one pressed. */
  choose(labels: string[]): Promise<number> {
    if (this.gone) return Promise.resolve(0);
    this.el.hidden = false;
    return new Promise((r) => {
      this.cancel = () => r(0);
      clear(this.opts);
      labels.forEach((l, i) => this.opts.append(btn(l, (e?: Event) => { e?.stopPropagation(); sfx.tap(); clear(this.opts); this.cancel = null; r(i); }, 'talk-opt')));
    });
  }
  private cancel: (() => void) | null = null;

  hide(): void { this.el.hidden = true; clear(this.opts); }
  /** Cuts off what is being said; whoever waited for it goes on at once. */
  stop(): void { this.turn++; this.skip?.(); this.cancel?.(); hush(); this.hide(); }
  close(): void {
    this.gone = true;
    this.skip?.();
    this.cancel?.();
    hush();
    this.el.remove();
  }
}
