// The courier sings, dances and greets: the wheel of moves in the street. Whoever is near stops to look, claps, says
// what he thinks of it, and with the right code the whole pavement joins in.
import * as THREE from 'three';
import { h } from '../shared/dom';
import { addTable, getLang, som, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { save } from '../shared/store';
import { toast } from '../shared/ui';
import { EMOTES, type Emote } from '../shared/emotes';
import { Music, lengthOf, words, type SongId, type Verse } from '../shared/song';
import { Wheel } from '../shared/wheel';
import { holdIn, speak, type Person } from '../engine/people';
import { held } from '../life/held';
import { heard, lineOf, voice } from '../talk/talk';
import { streetVoice } from '../talk/who';
import { PARTY } from './config';
import type { Game } from './game';
import type { Action } from './hud';
import type { Ped } from './peds';

addTable({
  'c.pt.stop': ['Yetar', 'Хватит', 'That will do'],
  'c.pt.tips': ['Tomoshabinlar tashlab ketdi', 'Зрители накидали', 'From the crowd'],
});
const REACT: Record<string, string> = { pm1: 'er.1.pm1', pm2: 'er.2.pm2', pm3: 'er.3.pm3', pf1: 'er.4.pf1', pf2: 'er.5.pf2', pf3: 'er.6.pf3' };
/** what each move looks like: its own name, or a neighbour's */
export const moveOf = (e: Emote): string => (e.kind === 'sing' ? 'sing' : e.id);
/** Dances for a crowd: something everybody knows. */
export const CROWD = ['davra', 'yelka', 'qarsak', 'lazgi', 'polka'];
/** Where the people from the street stand: metres to the side of the dancer and behind him, seen from the camera. */
const SPOTS = [[-1.15, 1.9], [1.15, 1.9], [0.1, 2.9], [-2.2, 2.3], [2.2, 2.3], [-1.3, 3.4], [1.4, 3.5], [-3.3, 2], [3.3, 2]];

/** Banknotes that turn over in the air on their way down. */
export class Notes {
  private m: THREE.InstancedMesh;
  private at: { x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; b: number; w: number; t: number }[] = [];
  constructor(private scene: THREE.Scene, private max = 46) {
    this.m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.15, 0.07), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), max);
    this.m.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < max; i++) this.m.setColorAt(i, c.setHex([0x7ba889, 0x7f9fb8, 0xc99a7a, 0x9a8fc0][i % 4]));
    this.m.count = 0;
  }
  throw(x: number, y: number, z: number, heading: number): void {
    if (!this.at.length) this.scene.add(this.m);
    if (this.at.length >= this.max) this.at.shift();
    const a = heading + (Math.random() - 0.5) * 1.7, v = 0.7 + Math.random() * 1.1;
    this.at.push({ x, y, z, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: 1.8 + Math.random() * 1.2, a: Math.random() * 6, b: Math.random() * 6, w: 3 + Math.random() * 5, t: 0 });
  }
  update(dt: number, floor = 0): void {
    if (!this.at.length) return;
    this.at.forEach((n, i) => {
      n.t += dt;
      const low = floor + 0.02;
      if (n.y > low) {
        n.vy = Math.max(-0.75, n.vy - 5 * dt); n.vx *= 1 - dt * 0.9; n.vz *= 1 - dt * 0.9;
        n.a += n.w * dt; n.b += n.w * 0.6 * dt;
        n.x += (n.vx + Math.sin(n.a) * 0.25) * dt; n.z += (n.vz + Math.cos(n.b) * 0.25) * dt; n.y = Math.max(low, n.y + n.vy * dt);
      }
      const flat = n.y <= low;
      _e.set(flat ? -Math.PI / 2 : n.a, flat ? 0 : n.b, flat ? n.b : 0); _q.setFromEuler(_e);
      this.m.setMatrixAt(i, _m.compose(_p.set(n.x, n.y, n.z), _q, _s));
    });
    this.m.count = this.at.length;
    this.m.instanceMatrix.needsUpdate = true;
    while (this.at.length && this.at[0].t > 9) this.at.shift();
    if (!this.at.length) { this.m.count = 0; this.scene.remove(this.m); }
  }
  dispose(): void { this.scene.remove(this.m); this.m.geometry.dispose(); (this.m.material as THREE.Material).dispose(); this.m.dispose(); }
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();

/** The words of a song, line by line, at the foot of the picture. */
export class Words {
  private el = h('div', { class: 'karaoke' });
  private i = -1;
  private list: Verse[];
  constructor(host: HTMLElement, id: SongId, second = false) { this.list = words(id, second); this.el.hidden = true; host.appendChild(this.el); }
  /** Shows what is being sung and moves the lips. */
  at(sec: number, p?: Person | null, hush = false): void {
    const i = hush ? -1 : this.list.findIndex((v) => sec >= v.t - 0.1 && sec < v.t + v.len - 0.1);
    if (i === this.i) return;
    this.i = i;
    this.el.hidden = i < 0;
    if (i < 0) return;
    const v = this.list[i], l = getLang();
    this.el.replaceChildren(h('b', null, '♪ ' + v.uz), ...(l === 'uz' ? [] : [h('span', null, v[l])]));
    if (p) speak(p, v.len);
  }
  remove(): void { this.el.remove(); }
}

export class Party {
  on = false;
  /** what has been done at a wedding today */
  seen = new Set<string>();
  /** 0–1: how far the camera has gone round to his face */
  k = 0;
  private wheel: Wheel | null = null;
  private e: Emote | null = null;
  private left = 0;
  private music: Music | null = null;
  private words: Words | null = null;
  private notes: Notes | null = null;
  private noteT = 0;
  private crowd: { ped: Ped; line: boolean; at: number }[] = [];
  private lookT = 0;
  private said = 0;
  private last = '';
  private done: (() => void) | null = null;
  private tipT = 0;

  constructor(private g: Game) {}

  /** The wheel is open or somebody dances: other keys wait. */
  key(k: string): boolean { return !!this.wheel?.key(k); }
  get choosing(): boolean { return !!this.wheel; }

  /** Opens the wheel, or puts an end to the dance. */
  toggle(): void {
    const g = this.g;
    if (this.wheel) { this.wheel.close(); return; }
    if (this.on) { this.stop(); return; }
    if (g.mode !== 'foot' || !g.foot.free || g.foot.loaded || g.throwing.on || g.blocking) return;
    this.wheel = new Wheel(g.el, EMOTES, (e) => void this.play(e), () => { this.wheel = null; });
  }

  /** Does it: with music when there is some, until the song ends, somebody walks off or has had enough. */
  play(e: Emote, sec?: number): Promise<void> {
    const g = this.g, p = g.foot.person;
    if (!p || g.mode !== 'foot') return Promise.resolve();
    this.stop();
    this.e = e; this.on = true; this.said = 0; this.lookT = 0.8; this.tipT = 7;
    let time = sec ?? 0;
    g.el.classList.add('dancing');
    if (e.kind === 'say') {
      // to whoever is nearest, and he answers with his hand
      const near = g.peds.nearest(g.foot.x, g.foot.z, 7);
      if (near) { g.foot.turnTo(near.x, near.z); g.peds.watch(near, e.id === 'salom' ? 'heart' : 'wave', 2.6); near.heading = Math.atan2(g.foot.x - near.x, g.foot.z - near.z); }
      const ids = [1, 2, 3].map((i) => `em.${e.id}.${i}`).filter((id) => lineOf(id) !== 'v.' + id && id !== this.last), id = ids[Math.floor(Math.random() * ids.length)];
      this.last = id;
      g.online?.did(id);
      time ||= 3.4;
      void voice(id, { p }).then((s) => { if (this.e === e && !sec) this.left = Math.max(2.4, s + 0.5); });
      if (!heard(id)) g.hud.bubble(g.foot.x, 2.35, g.foot.z, lineOf(id), 3200, 'b-me', g.foot);
    } else {
      this.music = new Music(e.song ?? e.id, 'me', 0.5);
      if (e.song) { this.words = new Words(g.el, e.song); time ||= lengthOf(e.song) + 0.4; }
      time ||= e.kind === 'dance' ? 30 : 9;
    }
    if (e.id === 'pul') this.notes ??= new Notes(g.world.scene);
    if (e.kind === 'sing') holdIn(p, 'R', held('mic'));
    p.move = moveOf(e); p.beat = 0; p.bpm = this.music?.bpm ?? 104;
    g.foot.pose('dance');
    this.left = time;
    return new Promise((r) => { this.done = r; });
  }
  /** For tests: a move by its name. */
  show(id: string, sec: number): Promise<void> { const e = EMOTES.find((q) => q.id === id || moveOf(q) === id); return e ? this.play(e, sec) : Promise.resolve(); }

  actions(out: Action[]): void { if (this.on && (this.e?.kind !== 'say')) out.push({ id: 'enough', label: t('c.pt.stop'), run: () => this.stop() }); }

  update(dt: number): void {
    const g = this.g, f = g.foot, p = f.person;
    this.notes?.update(dt, g.city.heightAt(f.x, f.z, 0.14));
    this.k += ((this.on && this.e?.kind !== 'say' ? 1 : 0) - this.k) * Math.min(1, dt * 2.6);
    if (this.k < 0.002) this.k = 0;
    if (this.wheel && (g.mode !== 'foot' || g.blocking > 0 || f.pace > 0.6)) this.wheel.close();
    if (!this.on || !p) return;
    this.left -= dt;
    // he stands while he dances; whoever pushes him on for a moment wants to walk
    const m = g.input.move;
    this.pushT = Math.hypot(m.x, m.y) > 0.4 ? this.pushT + dt : 0;
    if (this.left <= 0 || g.mode !== 'foot' || this.pushT > 0.16 || !f.free) { this.stop(); return; }
    if (this.music) { const s = this.music.tick(dt); p.beat = this.music.beat; this.words?.at(s, p); this.music.set(g.blocking ? 0 : 0.5); }
    if (this.e?.id === 'pul') { this.noteT -= dt; if (this.noteT <= 0) { this.noteT = 0.13; this.notes?.throw(f.x + Math.sin(f.heading) * 0.5, f.y + 1.75, f.z + Math.cos(f.heading) * 0.5, f.heading); } }
    this.gather(dt);
  }

  /** Those who pass by stop, look and clap; one of them says something. */
  private gather(dt: number): void {
    const g = this.g, f = g.foot, wild = save().codes.includes('party');
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.7;
      const max = wild ? 9 : 4;
      for (const q of g.peds.list) {
        if (this.crowd.length >= max) break;
        if (this.crowd.some((c) => c.ped === q) || q.role !== 'none' || (q.state !== 'walk' && q.state !== 'idle')) continue;
        const d = Math.hypot(q.x - f.x, q.z - f.z);
        if (d > (wild ? 26 : 11) || d < 1.2 || (!wild && Math.random() < 0.35)) continue;
        // they come over and make a half circle behind him: whoever films this wants everybody in the picture
        const at = SPOTS.findIndex((_s, i) => !this.crowd.some((c) => c.at === i));
        if (at < 0) break;
        const [side, back] = SPOTS[at], fx = Math.sin(f.heading + 0.42), fz = Math.cos(f.heading + 0.42), e = this.e!;
        let pose: Ped['p']['pose'] = 'cheer';
        if (wild || (e.kind === 'dance' && Math.random() < 0.3)) { q.p.move = wild && e.kind === 'dance' ? moveOf(e) : CROWD[this.crowd.length % CROWD.length]; pose = 'dance'; } else if (Math.random() < 0.35) pose = 'film'; else { q.p.move = 'qarsak'; pose = 'dance'; }
        this.crowd.push({ ped: q, line: false, at });
        g.peds.come(q, f.x - fx * back - fz * side, f.z - fz * back + fx * side, pose);
      }
    }
    for (const c of this.crowd) {
      if (c.ped.spot) continue;
      c.ped.heading = Math.atan2(f.x - c.ped.x, f.z - c.ped.z);
      if (c.ped.p.pose === 'dance') { c.ped.p.beat = this.music ? this.music.beat : (c.ped.p.beat ?? 0) + dt * 2; }
    }
    const e = this.e;
    if (e && this.said < 2 && this.crowd.length && this.left > 1.5 && Math.random() < dt * (this.said ? 0.12 : 0.35)) {
      const c = this.crowd.find((q) => !q.line && REACT[streetVoice(q.ped.p.look) ?? '']);
      if (c && !g.street.talks) { c.line = true; this.said++; g.mouth.say(REACT[streetVoice(c.ped.p.look)!], c.ped); }
    }
    // a good show is worth something, and now and then only
    if (e && e.kind !== 'say' && e.id !== 'pul' && this.crowd.length >= 2 && (this.tipT -= dt) <= 0) {
      this.tipT = 1e9;
      if (g.time - this.paid > PARTY.rest) { this.paid = g.time; const n = PARTY.tip * this.crowd.length; g.pay(n, 'tips', true); sfx.coin(); toast(`${t('c.pt.tips')} · +${som(n)}`, 'money', 3000); g.kind(); }
    }
  }
  private paid = -1e9;
  private pushT = 0;

  stop(): void {
    if (!this.on) return;
    const g = this.g;
    this.on = false; this.e = null;
    this.music?.stop(); this.music = null;
    this.words?.remove(); this.words = null;
    if (g.foot.person) { speak(g.foot.person, 0); if (!g.foot.loaded) holdIn(g.foot.person, 'R', null); }
    g.el.classList.remove('dancing');
    g.foot.pose('idle');
    for (const c of this.crowd) { c.ped.p.pose = 'idle'; g.peds.release(c.ped); }
    this.crowd.length = 0;
    const f = this.done; this.done = null; f?.();
  }
  clear(): void { this.wheel?.close(); this.stop(); this.k = 0; }
  dispose(): void { this.clear(); this.notes?.dispose(); this.notes = null; }
}

