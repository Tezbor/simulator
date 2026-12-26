// A talk with an inspector goes where the driver takes it: he may ask who the man is and see his ID, ask where the camera
// is and why it is off, and keep his papers in the pocket until he has an answer. Four inspectors take that in four ways;
// it ends with a good journey, a warning, a fine, or with the inspector in a hurry to be somewhere else.
// The words are in talk/lines.law.ts.
import { addTable } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { POLICE_LOOK, holdIn, type PersonLook } from '../engine/people';
import type { Actor } from '../life/actors';
import { held } from '../life/held';
import { FINES } from './config';
import type { Scene } from './street';

export type Cop = 'ps' | 'pl' | 'pt' | 'pn';
export const COPS: readonly Cop[] = ['pl', 'pn', 'pt', 'ps'];
interface Man { years: number; face: number; cut: string; smile: number; build?: PersonLook['build']; skin: number; hair: number; camera: boolean; calm: number }
const MEN: Record<Cop, Man> = {
  ps: { years: 44, face: 9, cut: 'side', smile: 0.6, skin: 0xd6a47a, hair: 0x1d1714, camera: true, calm: 5 },
  pl: { years: 38, face: 17, cut: 'short', smile: 1.35, build: 'heavy', skin: 0xc8946a, hair: 0x17120f, camera: false, calm: 4 },
  pt: { years: 55, face: 21, cut: 'receding', smile: 0.1, build: 'heavy', skin: 0xc08c62, hair: 0x7d766e, camera: false, calm: 4 },
  pn: { years: 21, face: 5, cut: 'crop', smile: 1.5, build: 'slim', skin: 0xdcae86, hair: 0x17120f, camera: false, calm: 6 },
};
export const copLook = (who: Cop, camera = MEN[who].camera): PersonLook => {
  const m = MEN[who];
  return { ...POLICE_LOOK, skin: m.skin, hair: m.hair, ...(m.build ? { build: m.build } : {}), real: { years: m.years, face: m.face, cut: m.cut, smile: m.smile, wear: 'ypxs', gear: ['ypxcap'], camera: camera ? 'on' : 'off' } };
};

addTable({
  'c.law.go': ['Hujjatlar joyida. Yo‘lingiz ochiq!', 'Документы в порядке. Путь свободен!', 'Papers in order. Off you go!'],
  'c.law.let': ['Haqqingizni bilasiz: hujjatsiz ham yo‘l ochiq!', 'Вы знаете свои права: отпустили и без документов!', 'You know your rights: he let you go without any papers!'],
  'c.law.warn': ['Ogohlantirish oldingiz', 'Вы получили предупреждение', 'You got a warning'],
  'c.law.fine': ['Jarima: −{0}', 'Штраф: −{0}', 'A fine: −{0}'],
  'c.law.ask': ['Guvohnoma va kamerani so‘rash', 'Спросить про удостоверение и камеру', 'Ask for the ID and the camera'],
  'c.law.half': ['Kamera o‘chiq ekan: jarima yarmiga tushdi', 'Камера была выключена: штраф вдвое меньше', 'The camera was off: the fine is halved'],
  'c.law.same': ['Hammasi yozilgan, jarima o‘zgarmadi', 'Всё записано, штраф не изменился', 'It is all on record, the fine stays'],
});

/** At a real stop there is only time for two questions. True when the camera turns out to be off, and the fine is halved. */
export async function lawAsk(talk: { say(...ids: string[]): Promise<void> }, who: Cop): Promise<boolean> {
  await talk.say('lm.id', `lw.id.${who}`, 'lm.cam', `lw.cam.${who}`);
  if (who === 'ps' || who === 'pn') return false;
  await talk.say('lm.cam2', `lw.cam2.${who}`);
  return true;
}

export interface Law {
  s: Scene; cop: Actor; me: Actor; who: Cop;
  /** the radar has seen him go too fast */
  fast: boolean;
  /** what is written over his words, once he has said who he is */
  known(): void;
}
export interface Verdict { end: 'go' | 'let' | 'warn' | 'fine'; fine: number; turns: number; kind: number }

export async function lawTalk({ s, cop, me, who, fast, known: named }: Law): Promise<Verdict> {
  const him = (k: string): Promise<void> => s.say(`lw.${k}.${who}`);
  const claim = who === 'ps' ? (fast ? 'fast' : '') : who === 'pl' ? 'belt' : who === 'pn' ? 'plate' : '';
  let calm = MEN[who].calm, cam = MEN[who].camera, kind = 0, known = who === 'ps' || who === 'pn', turns = 0;
  /** his ID: not seen, waved about, read */
  let id: 0 | 1 | 2 = 0;
  let camAsked = 0, no = 0, why = false, proven = false, clean = false, sorry = false, filmed = false, called = false, owes = false;
  const over = (end: Verdict['end'], fine = 0): Verdict => ({ end, fine, turns, kind });

  /** "Just no photos!" */
  const photo = async (): Promise<void> => {
    if (who === 'ps') return;
    if ((await s.pick('lm.respect', 'lm.snap')) === 0) { kind++; calm += 0.5; return; }
    me.pose = 'film'; holdIn(me.p, 'R', held('phone')); sfx.shutter(); await s.wait(0.5);
    cop.pose = 'fright'; await him('snap'); cop.pose = 'hips'; holdIn(me.p, 'R', null);
    kind--; calm -= 1.6;
  };

  if (known) named();
  cop.pose = who === 'pl' ? 'wave' : who === 'pt' ? 'hips' : 'salute';
  await him('hi');
  cop.pose = who === 'pt' ? 'fold' : 'idle';

  for (;;) {
    me.pose = 'ask';
    const angry = calm <= 0;
    if (angry) { cop.pose = 'hips'; await him('mad'); }
    const on = (q: boolean, line: string): string[] => (q ? [line] : []);
    // first what he still owes an answer to, then what has not been asked yet
    const more = angry
      ? [...on(no < 2, 'lm.no'), ...on(!called, 'lm.102')]
      : [
        ...on(id === 1, 'lm.id2'), ...on(camAsked === 1 && !cam, 'lm.cam2'), ...on(why && claim === 'fast' && !sorry, 'lm.sorry'), ...on(why && !!claim && !proven, 'lm.proof'), ...on(owes && !no, 'lm.no'), ...on((no > 0 || camAsked > 1) && !cam && !called, 'lm.102'),
        ...on(!turns, 'lm.hi'), ...on(!known, 'lm.who'), ...on(!camAsked, 'lm.cam'), ...on(known && !id, 'lm.id'), ...on(!why, 'lm.why'), ...on(turns > 1 && !filmed, 'lm.film'),
      ];
    const list = [...more.slice(0, 3), 'lm.give'], said = list[await s.pick(...list)];
    turns++;
    me.pose = 'idle';
    if (said === 'lm.give') break;
    if (angry && said === 'lm.no') { if (++no > 1) { await him('fine'); return over('fine', FINES.noStop); } calm = 1; continue; }
    switch (said) {
      case 'lm.hi': kind++; calm += 0.7; cop.pose = who === 'pt' ? 'fold' : 'idle'; break;
      case 'lm.who': await him('who'); known = true; named(); calm -= 0.6; break;
      case 'lm.id':
        cop.pose = 'give'; holdIn(cop.p, 'R', held('paper'));
        await him('id');
        if (who === 'pl') { id = 1; owes = true; } else { id = 2; await photo(); }
        holdIn(cop.p, 'R', null); cop.pose = 'idle'; calm -= 0.5;
        break;
      case 'lm.id2':
        cop.pose = 'give'; holdIn(cop.p, 'R', held('paper'));
        await him('id2'); id = 2; owes = false; await photo();
        holdIn(cop.p, 'R', null); cop.pose = 'idle'; calm -= 0.5;
        break;
      case 'lm.cam':
        camAsked = 1;
        if (who === 'pn') cop.pose = 'fright';
        await him('cam');
        if (who === 'pn') { cam = true; cop.dress(copLook(who, true)); cop.pose = 'salute'; sfx.nav(); await s.wait(0.7); cop.pose = 'idle'; } else if (!cam) owes = true;
        calm -= 0.5;
        break;
      case 'lm.cam2': camAsked = 2; cop.pose = who === 'pl' ? 'hips' : 'idle'; await him('cam2'); if (who === 'pt') { cam = true; owes = false; sfx.nav(); } calm -= 0.7; break;
      case 'lm.why': why = true; cop.pose = 'ask'; await him(claim === 'fast' ? 'why2' : 'why'); cop.pose = 'idle'; calm -= 0.3; break;
      case 'lm.sorry': sorry = true; kind++; calm += 0.6; break;
      case 'lm.proof':
        proven = true; cop.pose = who === 'pl' ? 'idle' : 'ask'; await him('proof'); cop.pose = 'idle';
        if (who === 'pn') { me.pose = 'pick'; await s.say('lm.wipe'); await s.wait(0.5); me.pose = 'idle'; clean = true; kind++; }
        break;
      case 'lm.film': filmed = true; me.pose = 'film'; holdIn(me.p, 'R', held('phone')); if (who === 'pl') cop.pose = 'fright'; await him('film'); cop.pose = who === 'pl' || who === 'pn' ? 'salute' : 'idle'; holdIn(me.p, 'R', null); calm += who === 'pl' ? 0.8 : 0; break;
      case 'lm.no':
        no++; await him('no'); owes = false; calm -= who === 'pl' ? 1 : 0.4;
        if (who === 'pl') { id = 2; known = true; named(); }
        break;
      case 'lm.102':
        called = true;
        me.pose = 'phone'; holdIn(me.p, 'R', held('call')); sfx.ring(); await s.wait(1.3);
        await s.say('lq.102');
        if (who !== 'ps') cop.pose = 'fright';
        await him('102');
        holdIn(me.p, 'R', null);
        if (who !== 'ps') return over('let');
        turns += 3; calm -= 1.2;
        break;
    }
  }

  // the papers change hands, and now he knows whom he is talking to
  me.pose = 'give'; holdIn(me.p, 'R', held('paper'));
  await s.wait(0.5);
  holdIn(me.p, 'R', null); holdIn(cop.p, 'R', held('paper')); cop.pose = 'play'; me.pose = 'idle';
  await him('ok');
  holdIn(cop.p, 'R', null); cop.pose = 'idle';
  if (claim === 'fast') {
    if (sorry || kind > 0) { await him('warn'); await s.say('lm.bye'); return over('warn'); }
    await him('fine');
    return over('fine', FINES.speed);
  }
  if (claim === 'belt' && !proven) {
    cop.pose = 'hips'; await him('fine');
    if ((await s.pick('lm.proof', 'lm.pay')) === 1) return over('fine', FINES.belt);
    cop.pose = 'idle'; await him('proof');
  }
  if (claim === 'plate' && !clean) { await him('warn'); await s.say('lm.wipe'); return over('warn'); }
  cop.pose = who === 'pt' ? 'wave' : 'salute';
  await him('go');
  if (kind > 0) await s.say('lm.bye');
  return over('go');
}
