// One loudspeaker for the street: the courier, the people he meets and the drivers he annoys take turns.
import { t } from '../shared/i18n';
import { heard, lineOf, voice, whoOf } from '../talk/talk';
import { streetVoice } from '../talk/who';
import type { Person } from '../engine/people';
import type { Game } from './game';
import type { Ped } from './peds';

/** Whoever says it. The words follow him when he moves. */
export interface Speaker { x: number; z: number; y?: number; p?: Person | null }

export class Mouth {
  private till = 0;
  private n = 0;

  constructor(private g: Game) {}

  /** Somebody is talking, or a scene has the word. */
  get busy(): boolean { return this.shut || this.g.time < this.till; }
  private get shut(): boolean { const g = this.g; return g.street.talks || g.calls.on || g.blocking > 0 || g.mode === 'stage' || g.mode === 'menu'; }

  /** A recorded line, with its words over the head. `now` cuts off whoever is talking. False if there was no room for it. */
  say(id: string, who: Speaker, cls = '', now = false): boolean {
    const g = this.g;
    if (this.shut || (!now && g.time < this.till)) return false;
    const cam = g.world.camera.position, d = Math.hypot(who.x - cam.x, who.z - cam.z), mine = ++this.n;
    const write = (): void => { if (mine === this.n) g.hud.bubble(who.x, 2.3, who.z, lineOf(id), 3300, cls, who); };
    if (!heard(id)) write();
    this.till = g.time + 2.4;
    void voice(id, { volume: Math.max(0.35, 1.08 - d / 50), p: who.p }, heard(id) ? write : undefined).then((s) => { if (mine === this.n) this.till = g.time + s + 0.15; });
    return true;
  }

  /** The same, but not again within a minute. */
  once(id: string, who: Speaker, cls = '', sec = 60): void {
    if ((this.said.get(id) ?? -1) > this.g.time) return;
    if (this.say(id, who, cls)) this.said.set(id, this.g.time + sec);
  }
  private said = new Map<string, number>();
  /** Somebody else is being listened to. */
  mute(sec: number): void { this.till = Math.max(this.till, this.g.time + sec); }
  /** One line of a few, none twice before all have had their turn. */
  next(...ids: string[]): string {
    const key = ids.join(), left = this.used.get(key) ?? [];
    if (!left.length) left.push(...ids.slice().sort(() => Math.random() - 0.5));
    const id = left.pop()!;
    this.used.set(key, left);
    return id;
  }
  private used = new Map<string, string[]>();

  /** The one of these lines that suits this person: a line belongs to a voice, and a voice to a body. */
  fit(p: Ped, ids: string[]): string | null {
    const v = streetVoice(p.p.look), his = ids.filter((id) => whoOf(id) === v);
    return his.length ? this.next(...his) : null;
  }
  /** Somebody in the street says whichever of these is his. False if none is, or if there is no room for it. */
  by(p: Ped, ids: string[], cls = 'b-angry', now = false): boolean {
    const id = this.shut || (!now && this.g.time < this.till) ? null : this.fit(p, ids);
    return !!id && this.say(id, p, cls, now);
  }

  /** Only the words. */
  text(key: string, who: Speaker, cls = ''): void { this.g.hud.bubble(who.x, 2.3, who.z, t(key), 2700, cls, who); }

  clear(): void { this.till = 0; this.n++; this.said.clear(); }
}
