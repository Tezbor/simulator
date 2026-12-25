// What stands on the billboards: fifty posters for Tezbor, Fargo and Depo+, painted on one sheet.
// A poster is a line of data below; a layout paints it. People and cars on them come from the picture
// pack: without it a poster shows the mark of its company instead.
import * as THREE from 'three';
import { asset } from '../shared/asset';
import { FARGO } from '../shared/ui';

type Brand = 'tezbor' | 'fargo' | 'depo' | 'all';
type Layout = 'side' | 'talk' | 'num' | 'type' | 'car' | 'phone' | 'box' | 'trio';
export interface Ad {
  b: Brand;
  l: Layout;
  /** which of the company's colour schemes */
  c: number;
  /** the headline: a new line at \n, *words* that stand out */
  t: string;
  s?: string;
  /** a picture of the pack */
  p?: string;
  /** the number, the sticker, or what the telephone shows */
  x?: string;
  /** the picture on the left */
  flip?: boolean;
}

export const CONTACT: Record<Exclude<Brand, 'all'>, { site: string; tel: string }> = {
  tezbor: { site: 'tezbor.uz', tel: '+998 55 500 50 51' },
  fargo: { site: 'fargo.uz', tel: '+998 71 200 00 37' },
  depo: { site: 'depoplus.uz', tel: '+998 71 200 00 37' },
};

export const ADS: Ad[] = [
  // ---- Tezbor ----
  { b: 'tezbor', l: 'side', c: 0, t: 'Tez bor –\n*tez kel!*', s: 'Toshkent bo‘ylab shu kunning o‘zida', p: 'trunner' },
  { b: 'tezbor', l: 'box', c: 1, t: 'Birinchi posilka\n*bepul*', s: 'Ro‘yxatdan o‘ting, 10 kg gacha', x: '0\nso‘m' },
  { b: 'tezbor', l: 'side', c: 2, t: 'Qaynonaga\nsovg‘ami?\n*Bugun* yetkazamiz', s: 'Kechiksak, o‘zingiz tushuntirasiz :)', p: 'xola' },
  { b: 'tezbor', l: 'phone', c: 0, t: 'Posilka qayerda?\n*Xaritada!*', s: 'Har qadamini telefoningizda kuzating', x: 'map' },
  { b: 'tezbor', l: 'num', c: 1, x: '300 000+', t: 'posilka *yetkazildi*', s: 'Google bahosi: 4,8 ★' },
  { b: 'tezbor', l: 'car', c: 1, t: 'Toshkentdan Nukusgacha –\n*ertaga*', s: 'Butun O‘zbekiston bo‘ylab', p: 'labo' },
  { b: 'tezbor', l: 'side', c: 3, t: 'Do‘konim – onlayn.\nKuryerim – *Tezbor*', s: 'WooCommerce, OpenCart, Magento, API', p: 'qiz' },
  { b: 'tezbor', l: 'num', c: 2, x: '50%', t: 'gacha *arzon*\nyetkazish', s: 'Onlayn do‘konlar uchun' },
  { b: 'tezbor', l: 'side', c: 1, t: 'Pulni *eshikda*\nto‘laysiz', s: 'Naqd to‘lov bilan yetkazib beramiz', p: 'tcourier' },
  { b: 'tezbor', l: 'type', c: 2, t: 'Tiqilinchdamisiz?\nPosilka *yetib bordi*', s: 'Siz ham yetib borasiz. Sabr :)' },
  { b: 'tezbor', l: 'side', c: 1, t: 'Osh sovimaydi.\n*Posilka ham*', s: 'Shu kunning o‘zida yetkazamiz', p: 'oshpaz', flip: true },
  { b: 'tezbor', l: 'talk', c: 0, t: 'Buvi, nima qilyapsiz?\n*Onlayn* buyurtma, bolam!', s: 'Buvimlar ham Tezborda', p: 'buvi' },
  { b: 'tezbor', l: 'phone', c: 2, t: 'Ilovani oching –\n*kuryer yo‘lda*', s: 'App Store va Google Play’da', x: 'map', flip: true },
  { b: 'tezbor', l: 'num', c: 3, x: '260+', t: 'kuryer yo‘lda.\n*Bittasi* – sizga', s: 'Choy qo‘yib turing :)' },
  { b: 'tezbor', l: 'car', c: 0, t: 'Отправьте сегодня –\nполучат *завтра*', s: 'По всему Узбекистану', p: 'gspark' },
  { b: 'tezbor', l: 'side', c: 3, t: 'Посылка едет.\nВы *пьёте чай*', s: 'От двери до двери', p: 'ota' },
  { b: 'tezbor', l: 'type', c: 0, t: 'Kayfiyat yo‘qmi?\nO‘zingizga *posilka*\nyuboring!' },
  // ---- Fargo ----
  { b: 'fargo', l: 'car', c: 0, t: 'Toshkent bo‘ylab\n*4 soat* ichida', s: 'Fargo Ekspress', p: 'spark' },
  { b: 'fargo', l: 'side', c: 2, t: 'Siz o‘ylaguncha –\n*yetkazib bo‘ldik*', s: '98% posilka ertasi kuni egasida', p: 'runner' },
  { b: 'fargo', l: 'num', c: 0, x: '120', t: 'shahar –\n*bitta raqam*', s: 'Qo‘ng‘iroq qiling, olib ketamiz' },
  { b: 'fargo', l: 'side', c: 1, t: 'Eshikkacha.\nHatto *9-qavatga*', s: 'Lift ishlamasa ham :)', p: 'courier' },
  { b: 'fargo', l: 'side', c: 0, t: 'Ichvoganmisiz,\nokam?\n*Rulga o‘tirmang!*', s: 'Posilkani biz olib boramiz', p: 'stop' },
  { b: 'fargo', l: 'talk', c: 2, t: 'Qalay ketutti?\n*Zo‘r* ketutti!', s: 'Har bir posilka nazoratda', p: 'sodiq' },
  { b: 'fargo', l: 'side', c: 1, t: '*1 300+* hamkor\nbiz bilan. Siz-chi?', s: 'Do‘koningiz uchun yetkazib berish', p: 'aka', flip: true },
  { b: 'fargo', l: 'side', c: 2, t: 'Yoqmadimi?\n*Qaytarib olamiz*', s: 'Qaytarish ham oson', p: 'ramil' },
  { b: 'fargo', l: 'car', c: 1, t: 'Mashinangiz bormi?\nEndi *ishingiz* ham bor', s: 'Fargo kuryeri bo‘ling', p: 'damas' },
  { b: 'fargo', l: 'side', c: 0, t: 'Og‘ir posilkami?\n*Bizga yengil*', s: 'Sodiq akadan so‘rang :)', p: 'flex' },
  { b: 'fargo', l: 'type', c: 1, x: 'zebra', t: 'Kennoyi, *zebradan* o‘ting.\nPosilka kutib turadi' },
  { b: 'fargo', l: 'side', c: 1, t: 'Posilka ham butun,\n*ko‘ngil ham*', s: 'Ehtiyotkorlik bilan yetkazamiz', p: 'qiz', flip: true },
  { b: 'fargo', l: 'side', c: 0, t: 'Мы не летаем.\nНо *очень*\n*стараемся*', s: 'Доставка по всему Узбекистану', p: 'wave' },
  { b: 'fargo', l: 'car', c: 2, t: 'Заберём у продавца –\nпривезём *вам*', s: 'Доставка для интернет-магазинов', p: 'damas' },
  { b: 'fargo', l: 'type', c: 0, t: 'Kamarni *taqing!*\nBizga tirik mijoz kerak :)' },
  { b: 'fargo', l: 'type', c: 2, t: 'Telefonni qo‘ying,\n*yo‘lga qarang!*', s: 'Raqamni svetoforda yozib olasiz :)' },
  { b: 'fargo', l: 'num', c: 2, x: '100 000+', t: 'posilka *har oy*', s: 'Bittasi ham zerikmaydi :)' },
  // ---- Depo+ ----
  { b: 'depo', l: 'side', c: 0, t: 'Posilkangiz\n*uy yonida*\nkutyapti', s: 'Depo+ – posilka punkti', p: 'seller' },
  { b: 'depo', l: 'type', c: 2, t: 'Uyda yo‘qmisiz?\n*Depo+ bor!*', s: 'Posilkani biz olib qo‘yamiz' },
  { b: 'depo', l: 'phone', c: 1, t: 'Kodni ko‘rsating –\n*oling-keting*', s: 'Qog‘ozsiz, asabsiz', x: 'code' },
  { b: 'depo', l: 'side', c: 1, t: 'Do‘koningiz bormi?\n*Depo+ oching*', s: 'Har posilkadan daromad', p: 'seller2', flip: true },
  { b: 'depo', l: 'side', c: 2, t: 'Bitta do‘kondan –\n*butun tarmoqqa*', s: 'Depo+ hamkori bo‘ling', p: 'rich' },
  { b: 'depo', l: 'talk', c: 0, t: 'Yana posilkami?!\nBu *oxirgisi*, rost!', s: 'Depo+ sir saqlaydi ;)', p: 'qiz' },
  { b: 'depo', l: 'talk', c: 1, t: 'Qo‘shniga qoldiraymi?\n*Yo‘q!* Depo+ ga qoldir', s: 'Qo‘shningiz ham xursand', p: 'aka' },
  { b: 'depo', l: 'side', c: 0, t: 'Lag‘monga\nnavbat bor.\nDepo+ da – *yo‘q*', s: 'Tushlikda kirib o‘ting', p: 'oshpaz' },
  { b: 'depo', l: 'box', c: 0, t: 'Yuborish ham,\nolish ham *shu yerda*', s: 'Uyingizga yaqin punkt', x: '+' },
  { b: 'depo', l: 'side', c: 1, t: 'Shippakda ham\n*kelavering!*', s: 'Depo+ uyingizga yaqin', p: 'ota' },
  { b: 'depo', l: 'box', c: 2, t: 'Посылка ждёт.\nИ *не нервничает*', s: 'Пункт выдачи рядом с домом' },
  { b: 'depo', l: 'type', c: 0, t: '*+* ish\n*+* daromad\n*+* hurmat', s: 'Depo+ hamkori bo‘ling' },
  { b: 'depo', l: 'num', c: 1, x: '0', t: 'navbat,\n*0* asab', s: 'Kirdingiz, oldingiz, ketdingiz' },
  { b: 'depo', l: 'side', c: 2, t: 'Nevaram yubordi,\nDepo+ *topshirdi*', s: 'Samarqanddan mahallamizgacha', p: 'buvi', flip: true },
  { b: 'depo', l: 'side', c: 1, t: 'Buyurtma\nberdingizmi?\n*Kelib oling!*', s: 'Kechki non bilan birga :)', p: 'phone' },
  // ---- all three ----
  { b: 'all', l: 'trio', c: 0, t: 'Tezbor *jo‘natadi*.\nFargo *yetkazadi*.\nDepo+ *topshiradi*.' },
];

type G = CanvasRenderingContext2D;
interface Theme { a: string; b: string; ink: string; hot: string; /** the words that stand out sit in a box of this colour */ box?: string; shape: string; foot: string; footInk: string; light: boolean }
const THEMES: Record<Brand, Theme[]> = {
  tezbor: [
    { a: '#37a823', b: '#1d7a10', ink: '#ffffff', hot: '#17440d', box: '#ffc52e', shape: '#4dbb38', foot: '#ffffff', footInk: '#17440d', light: false },
    { a: '#ffffff', b: '#e9f5e4', ink: '#17330f', hot: '#ffffff', box: '#35a320', shape: '#cfeac5', foot: '#2f9a1d', footInk: '#ffffff', light: true },
    { a: '#ffc52e', b: '#f9a70a', ink: '#1a3410', hot: '#ffffff', box: '#23860f', shape: '#ffd968', foot: '#17440d', footInk: '#ffffff', light: true },
    { a: '#17440d', b: '#0b2706', ink: '#ffffff', hot: '#ffc52e', shape: '#235e15', foot: '#ffffff', footInk: '#17440d', light: false },
  ],
  fargo: [
    { a: '#ef343a', b: '#bd1219', ink: '#ffffff', hot: '#c4161d', box: '#ffffff', shape: '#fb5a58', foot: '#ffffff', footInk: '#1a1410', light: false },
    { a: '#ffffff', b: '#f1ece7', ink: '#1a1410', hot: '#ffffff', box: '#e52a2f', shape: '#ffd6d3', foot: '#e52a2f', footInk: '#ffffff', light: true },
    { a: '#2a2320', b: '#120e0c', ink: '#ffffff', hot: '#ff5a55', shape: '#43352f', foot: '#ffffff', footInk: '#1a1410', light: false },
  ],
  depo: [
    { a: '#ff7a1c', b: '#ee4f00', ink: '#ffffff', hot: '#ff6501', box: '#16181c', shape: '#ff9a4d', foot: '#16181c', footInk: '#ffffff', light: false },
    { a: '#fffaf4', b: '#ffe7cf', ink: '#1b1d21', hot: '#ffffff', box: '#ff6501', shape: '#ffd2a6', foot: '#16181c', footInk: '#ffffff', light: true },
    { a: '#23262c', b: '#0e0f12', ink: '#ffffff', hot: '#ff7a1c', shape: '#383d46', foot: '#ffffff', footInk: '#16181c', light: false },
  ],
  all: [{ a: '#ffffff', b: '#eceff2', ink: '#1b1d21', hot: '#1b1d21', shape: '#dfe5ea', foot: '#1b1d21', footInk: '#ffffff', light: true }],
};

/** Every poster is laid out on a sheet of 1000 × 500. */
const W = 1000, H = 500, FOOT = 92, TOP = H - FOOT;
const font = (px: number, weight = 800): string => `${weight} ${px}px "Montserrat Variable", Montserrat, "Inter Variable", Arial, sans-serif`;

type Bit = { t: string; hot: boolean };
const bits = (line: string): Bit[] => line.split('*').map((t, i) => ({ t, hot: i % 2 === 1 })).filter((q) => q.t !== '');
interface TextStyle { max: number; min?: number; weight?: number; gap?: number; align?: 'left' | 'center' }

/** The headline: as large as it fits into the box, words that stand out in a box of their own or in a colour. Returns where it ends. */
function headline(g: G, text: string, x: number, y: number, w: number, h: number, th: Theme, o: TextStyle): number {
  const lines = text.split('\n').map(bits), gap = o.gap ?? 1.16, weight = o.weight ?? 850;
  let px = o.max;
  const pad = (): number => (th.box ? px * 0.16 : 0);
  const wide = (l: Bit[]): number => l.reduce((s, q) => s + g.measureText(q.t).width + (q.hot ? pad() * 2 : 0), 0);
  for (; px > (o.min ?? 30); px -= 2) { g.font = font(px, weight); if (px * gap * lines.length <= h && Math.max(...lines.map(wide)) <= w) break; }
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const tall = px * gap * lines.length;
  let cy = y + (h - tall) / 2 + px * (0.36 + gap / 2);
  for (const l of lines) {
    let cx = o.align === 'center' ? x + (w - wide(l)) / 2 : x;
    for (const q of l) {
      const tw = g.measureText(q.t).width;
      if (q.hot && th.box) {
        const p = pad(), lead = q.t.length - q.t.trimStart().length ? g.measureText(' ').width : 0;
        g.fillStyle = th.box;
        g.beginPath();
        g.moveTo(cx + lead + px * 0.06, cy - px * 0.86); g.lineTo(cx + tw + p * 2 + px * 0.05, cy - px * 0.86); g.lineTo(cx + tw + p * 2 - px * 0.05, cy + px * 0.25); g.lineTo(cx + lead - px * 0.05, cy + px * 0.25);
        g.closePath(); g.fill();
        g.fillStyle = th.hot;
        g.fillText(q.t, cx + p, cy);
        cx += tw + p * 2;
      } else {
        g.fillStyle = q.hot ? th.hot : th.ink;
        g.fillText(q.t, cx, cy);
        cx += tw;
      }
    }
    cy += px * gap;
  }
  return y + (h + tall) / 2;
}
/** One plain line, smaller if it has to be. */
function line(g: G, text: string, x: number, y: number, w: number, px: number, color: string, weight = 650, align: CanvasTextAlign = 'left'): void {
  let s = px;
  for (g.font = font(s, weight); g.measureText(text).width > w && s > 16; g.font = font(--s, weight));
  g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic';
  g.fillText(text, x, y);
}
const plus = (g: G, x: number, y: number, r: number, k = 0.36): void => { const a = r * k; g.fillRect(x - a, y - r, a * 2, r * 2); g.fillRect(x - r, y - a, r * 2, a * 2); };
const pin = (g: G, x: number, y: number, r: number): void => { g.beginPath(); g.arc(x, y, r, Math.PI * 0.86, Math.PI * 2.14); g.quadraticCurveTo(x + r * 0.62, y + r * 1.05, x, y + r * 2.1); g.quadraticCurveTo(x - r * 0.62, y + r * 1.05, x - Math.cos(Math.PI * 0.14) * r, y + Math.sin(Math.PI * 0.14) * r); g.fill(); };
const plane = (g: G, x: number, y: number, w: number): void => { g.save(); g.translate(x, y); g.scale(w / 26, w / 26); g.fill(new Path2D(FARGO.red)); g.fill(new Path2D(FARGO.ink)); g.restore(); };
function burst(g: G, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color; g.beginPath();
  for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2, q = i % 2 ? r * 0.88 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fill();
}

type Pics = Map<string, HTMLImageElement | null>;
interface Kit { pics: Pics; logos: Record<'tezbor' | 'tezborL' | 'fargo' | 'fargoL' | 'depo' | 'depoL', HTMLImageElement | null> }

function ground(g: G, ad: Ad, th: Theme): void {
  const gr = g.createLinearGradient(0, 0, W * 0.35, H);
  gr.addColorStop(0, th.a); gr.addColorStop(1, th.b);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // each company has its own ornament
  g.save();
  g.globalAlpha = th.light ? 0.5 : 0.42;
  g.fillStyle = th.shape;
  if (ad.b === 'depo') for (let i = 0; i < 9; i++) plus(g, 60 + ((i * 373) % 940), 40 + ((i * 197) % 360), 16 + ((i * 29) % 34));
  if (ad.b === 'fargo') for (let i = 0; i < 6; i++) { const y = 30 + i * 74, x = (i * 331) % 620; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 330, y - 34); g.lineTo(x + 336, y - 26); g.lineTo(x + 4, y + 12); g.fill(); }
  if (ad.b === 'tezbor') {
    g.strokeStyle = th.shape; g.lineWidth = 9; g.setLineDash([4, 24]); g.lineCap = 'round';
    g.beginPath(); g.moveTo(-20, 330); g.bezierCurveTo(260, 420, 330, 40, 640, 120); g.bezierCurveTo(800, 160, 900, 60, 1030, 20); g.stroke(); g.setLineDash([]);
    pin(g, 520, 60, 26); pin(g, 74, 310, 20);
  }
  g.restore();
}
function footer(g: G, ad: Ad, th: Theme, kit: Kit): void {
  g.fillStyle = th.foot; g.fillRect(0, TOP, W, FOOT);
  if (ad.b === 'all') return;
  const c = CONTACT[ad.b], dark = th.footInk === '#ffffff', logo = kit.logos[(ad.b + (dark ? 'L' : '')) as 'tezbor'];
  const lh = ad.b === 'tezbor' ? 74 : ad.b === 'fargo' ? 34 : 60;
  if (logo) g.drawImage(logo, 34, TOP + (FOOT - lh) / 2, (logo.width / logo.height) * lh, lh);
  else line(g, ad.b === 'depo' ? 'Depo+' : ad.b === 'fargo' ? 'FARGO' : 'tezbor', 34, TOP + 62, 240, 48, th.footInk, 900);
  line(g, c.tel, W - 34, TOP + 62, 420, 46, th.footInk, 850, 'right');
  g.font = font(46, 850);
  line(g, c.site, W - 34 - g.measureText(c.tel).width - 34, TOP + 61, 260, 36, th.footInk, 650, 'right');
}
/** A person or a car from the pack, standing on the footer; `cx` is its middle, `h` its height. */
function figure(g: G, ad: Ad, th: Theme, kit: Kit, cx: number, base: number, h: number, wide = 460): void {
  const im = ad.p ? kit.pics.get(ad.p) : null;
  if (!im) {
    g.fillStyle = th.shape;
    if (ad.b === 'tezbor') pin(g, cx, base - 236, 104); else if (ad.b === 'depo') plus(g, cx, base - 180, 128); else plane(g, cx - 170, base - 300, 340);
    return;
  }
  const k = Math.min(h / im.height, wide / im.width);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.34)'; g.shadowBlur = 26; g.shadowOffsetX = 7; g.shadowOffsetY = 5;
  g.drawImage(im, cx - (im.width * k) / 2, base - im.height * k, im.width * k, im.height * k);
  g.restore();
}

const LAYOUT: Record<Layout, (g: G, ad: Ad, th: Theme, kit: Kit) => void> = {
  side(g, ad, th, kit) {
    const cx = ad.flip ? 178 : 822, d = ad.flip ? -1 : 1;
    g.fillStyle = th.shape;
    g.beginPath(); g.moveTo(cx - d * 118, 0); g.lineTo(cx + d * 190, 0); g.lineTo(cx + d * 190, TOP); g.lineTo(cx - d * 206, TOP); g.fill();
    g.globalAlpha = 0.35; g.fillStyle = th.light ? '#ffffff' : th.a;
    g.beginPath(); g.arc(cx + d * 6, 210, 158, 0, 7); g.fill(); g.globalAlpha = 1;
    figure(g, ad, th, kit, cx, TOP, 392, 372);
    const x = ad.flip ? 392 : 42, w = 572;
    headline(g, ad.t, x, ad.s ? 26 : 34, w, ad.s ? 282 : 340, th, { max: 104, gap: ad.t.split('\n').length > 2 ? 1.1 : 1.16 });
    if (ad.s) line(g, ad.s, x, 360, w, 36, th.ink);
  },
  talk(g, ad, th, kit) {
    g.fillStyle = th.shape; g.beginPath(); g.arc(846, 260, 230, 0, 7); g.fill();
    figure(g, ad, th, kit, 838, TOP, 386, 330);
    const [q, a] = ad.t.split('\n');
    const bubble = (x: number, y: number, w: number, h: number, color: string, tail: 1 | -1): void => {
      g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, 34); g.fill();
      g.beginPath();
      if (tail > 0) { g.moveTo(x + w - 60, y + h - 40); g.lineTo(x + w + 44, y + h - 4); g.lineTo(x + w - 8, y + h - 74); } else { g.moveTo(x + 50, y + h - 8); g.lineTo(x + 24, y + h + 38); g.lineTo(x + 110, y + h - 8); }
      g.fill();
    };
    const soft: Theme = { ...th, ink: th.light ? '#ffffff' : '#1b1d21', box: undefined, hot: th.light ? '#ffffff' : '#1b1d21' };
    bubble(34, 30, 560, 112, th.light ? th.ink : 'rgba(255,255,255,.9)', -1);
    headline(g, q, 66, 32, 498, 108, soft, { max: 58, weight: 750 });
    bubble(92, 182, 590, 130, th.box ?? th.hot, 1);
    const loud: Theme = { ...th, ink: th.box && !th.light && ad.b !== 'depo' ? th.hot : '#ffffff', hot: th.light ? '#ffffff' : ad.b === 'depo' ? '#ff9a4d' : th.box ? th.hot : '#ffffff', box: undefined };
    headline(g, a, 128, 184, 520, 126, loud, { max: 74, weight: 900 });
    if (ad.s) line(g, ad.s, 42, 370, 600, 36, th.ink);
  },
  num(g, ad, th) {
    g.fillStyle = th.shape; g.beginPath(); g.moveTo(610, 0); g.lineTo(W, 0); g.lineTo(W, TOP); g.lineTo(500, TOP); g.fill();
    const n = ad.x ?? '', long = n.length > 5;
    const solo: Theme = { ...th, ink: th.box ?? th.hot, box: undefined };
    if (long) {
      headline(g, n, 40, 8, W - 80, 214, { ...solo, ink: th.light ? solo.ink : th.box ?? '#ffffff' }, { max: 214, weight: 900, gap: 1.02 });
      headline(g, ad.t, 44, 222, 700, 104, th, { max: 88 });
      if (ad.s) line(g, ad.s, 46, 378, 700, 38, th.ink);
    } else {
      headline(g, n, 34, 4, 500, 380, { ...solo, ink: th.light ? solo.ink : th.box ?? '#ffffff' }, { max: n.length > 1 ? 292 : 400, weight: 900, gap: 1.02, align: 'center' });
      headline(g, ad.t, 552, 44, 420, 226, th, { max: 90 });
      if (ad.s) line(g, ad.s, 554, 340, 412, 34, th.ink);
    }
  },
  type(g, ad, th) {
    if (ad.x === 'zebra') { g.save(); g.transform(1, 0, -0.28, 1, 60, 0); g.fillStyle = '#2b2d31'; g.fillRect(-60, 268, W + 200, TOP - 268); g.fillStyle = '#f4f3ee'; for (let i = 0; i < 9; i++) g.fillRect(20 + i * 124, 278, 66, TOP - 288); g.restore(); }
    const h = ad.x === 'zebra' ? 246 : ad.s ? 300 : TOP - 36;
    headline(g, ad.t, 44, 16, W - 88, h, th, { max: ad.t.split('\n').length > 2 ? 118 : 138, weight: 900 });
    if (ad.s) line(g, ad.s, 48, 368, W - 96, 42, th.ink);
  },
  car(g, ad, th, kit) {
    const y = 336;
    g.fillStyle = '#35383e'; g.fillRect(0, y, W, TOP - y);
    g.fillStyle = '#f2f2ee'; for (let i = 0; i < 9; i++) g.fillRect(i * 126 - 30, y + 38, 70, 8);
    g.fillStyle = th.shape; for (let i = 0; i < 5; i++) g.fillRect(420 - i * 46, 206 + i * 26, 190 + i * 20, 9);
    const im = ad.p ? kit.pics.get(ad.p) : null;
    if (im) {
      g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(772, 372, 206, 20, 0, 0, 7); g.fill();
      const k = Math.min(400 / im.width, 262 / im.height);
      g.drawImage(im, 776 - (im.width * k) / 2, 392 - im.height * k, im.width * k, im.height * k);
    } else figure(g, ad, th, kit, 800, 392, 250);
    headline(g, ad.t, 42, 14, im && ad.t.split('\n')[0].length < 21 ? 596 : 900, 188, th, { max: 90 });
    if (ad.s) line(g, ad.s, 44, 262, 480, 38, th.ink);
  },
  phone(g, ad, th) {
    const d = ad.flip ? -1 : 1, cx = ad.flip ? 196 : 806;
    g.fillStyle = th.shape; g.beginPath(); g.arc(cx, 226, 214, 0, 7); g.fill();
    g.save(); g.translate(cx, 232); g.rotate(d * 0.13);
    g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 26; g.shadowOffsetY = 8;
    g.fillStyle = '#101216'; g.beginPath(); g.roundRect(-112, -212, 224, 440, 34); g.fill();
    g.shadowColor = 'transparent';
    g.beginPath(); g.roundRect(-101, -201, 202, 418, 25); g.clip();
    g.fillStyle = '#ffffff'; g.fillRect(-101, -201, 202, 418);
    if (ad.x === 'map') {
      g.fillStyle = '#e6efe2'; g.fillRect(-101, -201, 202, 300);
      g.fillStyle = '#c6e2bd'; g.fillRect(-90, -120, 60, 74); g.fillRect(34, 10, 70, 60);
      g.strokeStyle = '#ffffff'; g.lineWidth = 13;
      for (const [a, b, c, e] of [[-101, -30, 101, -60], [-40, -201, -10, 110], [54, -201, 70, 110], [-101, 62, 101, 40], [-101, -150, 101, -168]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, e); g.stroke(); }
      g.strokeStyle = '#2f9a1d'; g.lineWidth = 9; g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-70, 58); g.lineTo(-15, 53); g.lineTo(-26, -41); g.lineTo(60, -54); g.lineTo(56, -124); g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(-70, 58, 14, 0, 7); g.fill(); g.fillStyle = '#2f9a1d'; g.beginPath(); g.arc(-70, 58, 8, 0, 7); g.fill();
      g.fillStyle = '#f59a00'; pin(g, 56, -164, 19); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(56, -164, 8, 0, 7); g.fill();
      line(g, 'Kuryer yo‘lda', -84, 136, 170, 25, '#17330f', 800); line(g, '6 daqiqa', -84, 168, 170, 22, '#5d6b58', 600);
      g.fillStyle = '#2f9a1d'; g.beginPath(); g.roundRect(-84, 184, 168, 20, 10); g.fill();
    } else {
      line(g, 'Posilka tayyor!', 0, -148, 176, 25, '#1b1d21', 800, 'center');
      // looks like a code, says nothing
      let s = 9; const n = 15, q = 10.6, x0 = (-n * q) / 2, y0 = -116;
      g.fillStyle = '#1b1d21';
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { s = (s * 73 + 41) % 1009; const eye = (i < 5 && j < 5) || (i > n - 6 && j < 5) || (i < 5 && j > n - 6); if (!eye && s % 2) g.fillRect(x0 + i * q, y0 + j * q, q, q); }
      for (const [i, j] of [[0, 0], [n - 4, 0], [0, n - 4]]) { g.fillRect(x0 + i * q, y0 + j * q, q * 4, q * 4); g.fillStyle = '#ffffff'; g.fillRect(x0 + (i + 0.8) * q, y0 + (j + 0.8) * q, q * 2.4, q * 2.4); g.fillStyle = '#ff6501'; g.fillRect(x0 + (i + 1.4) * q, y0 + (j + 1.4) * q, q * 1.2, q * 1.2); g.fillStyle = '#1b1d21'; }
      line(g, '48 21', 0, 106, 180, 54, '#ff6501', 900, 'center');
      line(g, 'Depo+', 0, 148, 180, 26, '#1b1d21', 800, 'center');
    }
    g.restore();
    const x = ad.flip ? 424 : 42, w = 546;
    headline(g, ad.t, x, 26, w, 260, th, { max: 100 });
    if (ad.s) line(g, ad.s, x, 354, w, 35, th.ink);
  },
  box(g, ad, th, kit) {
    g.fillStyle = th.shape; g.beginPath(); g.arc(790, 300, 250, 0, 7); g.fill();
    const im = kit.pics.get('boxes');
    if (im) { const k = 330 / im.height; g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 24; g.shadowOffsetY = 6; g.drawImage(im, 772 - (im.width * k) / 2, TOP + 6 - im.height * k, im.width * k, im.height * k); g.restore(); } else {
      for (const [x, y, s] of [[660, 262, 146], [806, 282, 126], [730, 150, 112]]) { g.fillStyle = '#c9a36a'; g.fillRect(x, y, s, s); g.fillStyle = '#e52a2f'; g.fillRect(x, y + s * 0.42, s, s * 0.17); }
    }
    headline(g, ad.t, 42, 26, 536, 268, th, { max: 100 });
    if (ad.s) line(g, ad.s, 44, 356, 516, 35, th.ink);
    if (ad.x) {
      const [n, u] = ad.x.split('\n');
      g.save(); g.translate(912, 92); g.rotate(0.16);
      burst(g, 0, 0, 82, th.light ? '#ffc52e' : '#16181c');
      line(g, n, 0, u ? 16 : 40, 150, u ? 84 : 124, th.light ? '#17440d' : '#ff7a1c', 900, 'center');
      if (u) line(g, u, 0, 50, 130, 34, '#17440d', 800, 'center');
      g.restore();
    }
  },
  trio(g, ad, th, kit) {
    const rows = ad.t.split('\n'), logos = [kit.logos.tezbor, kit.logos.fargo, kit.logos.depo], tone = ['#2f9a1d', '#e52a2f', '#ff6501'];
    rows.forEach((r, i) => {
      const y = 22 + i * 128, verb = bits(r).find((q) => q.hot)?.t ?? '', im = logos[i], lh = [104, 42, 78][i];
      g.fillStyle = tone[i]; g.beginPath(); g.moveTo(452, y); g.lineTo(W, y); g.lineTo(W, y + 112); g.lineTo(412, y + 112); g.fill();
      if (im) { const lw = (im.width / im.height) * lh; g.drawImage(im, 214 - lw / 2, y + 56 - lh / 2, lw, lh); }
      headline(g, verb, 476, y, 490, 112, { ...th, ink: '#ffffff' }, { max: 82, weight: 900 });
    });
  },
};

export function paintAd(g: G, ad: Ad, x: number, y: number, w: number, h: number, kit: Kit): void {
  const th = THEMES[ad.b][ad.c] ?? THEMES[ad.b][0];
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.translate(x, y); g.scale(w / W, h / H);
  ground(g, ad, th);
  g.save(); g.beginPath(); g.rect(0, 0, W, TOP); g.clip(); LAYOUT[ad.l](g, ad, th, kit); g.restore();
  if (ad.l === 'trio') { footer(g, ad, th, kit); line(g, 'Uchalasi – bitta jamoa', W / 2, TOP + 62, 900, 46, '#ffffff', 800, 'center'); } else footer(g, ad, th, kit);
  g.restore();
}

const image = (src: string): Promise<HTMLImageElement | null> => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const drawn = (code: string): Promise<HTMLImageElement | null> => image('data:image/svg+xml,' + encodeURIComponent(code));
const file = async (name: string): Promise<string> => { try { const r = await fetch(import.meta.env.BASE_URL + 'brand/' + name); const s = await r.text(); return s.includes('<svg') ? s : ''; } catch { return ''; } };

let kitP: Promise<Kit> | null = null;
/** The logos, the letters and the pictures, once for all games. */
export function posterKit(): Promise<Kit> {
  return (kitP ??= (async () => {
    const names = [...new Set([...ADS.flatMap((a) => (a.p ? [a.p] : [])), 'boxes'])];
    const fargo = (ink: string, red: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 95 15.4" width="950" height="154"><path fill-rule="evenodd" fill="${ink}" d="${FARGO.ink}${FARGO.word}"/><path fill="${red}" d="${FARGO.red}"/></svg>`;
    const [tz, dp, dpL] = await Promise.all([file('tezbor-logo.svg'), file('depo-plus-logo.svg'), file('depo-plus-logo-on-dark.svg')]);
    const all = await Promise.all([
      tz ? drawn(tz) : null, tz ? drawn(tz.replace(/#52AD44/gi, '#ffffff')) : null, drawn(fargo('#1a1410', '#e52a2f')), drawn(fargo('#ffffff', '#ffffff')), dp ? drawn(dp) : null, dpL ? drawn(dpL) : null,
    ]);
    const pics: Pics = new Map();
    await Promise.all([
      ...names.map(async (n) => { pics.set(n, await image(asset(`ads/${n}.webp`))); }),
      // the letters for Latin and for Russian come in separate files
      ...['Toshkent o‘g‘il', 'Посылка'].flatMap((s) => [650, 850].map((w) => document.fonts.load(font(40, w), s).catch(() => []))),
    ]);
    return { pics, logos: { tezbor: all[0], tezborL: all[1], fargo: all[2], fargoL: all[3], depo: all[4], depoL: all[5] } };
  })());
}

export interface Sheet { texture: THREE.CanvasTexture; cols: number; rows: number; /** 1 once the posters are on it */ ready: { value: number } }
const sheets = new Map<string, Sheet>();
/** All posters on one picture. It fills up while the game is already running, a poster at a time. */
export function adSheet(quality: 'low' | 'medium' | 'high'): Sheet {
  const had = sheets.get(quality);
  if (had) return had;
  const [cols, rows, w, h] = quality === 'high' ? [5, 10, 4096, 4096] : quality === 'medium' ? [4, 16, 2048, 4096] : [4, 16, 1024, 2048];
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = quality === 'low' ? 2 : 8;
  const s: Sheet = { texture, cols, rows, ready: { value: 0 } };
  sheets.set(quality, s);
  void posterKit().then(async (kit) => {
    for (const [i, ad] of ADS.entries()) {
      paintAd(g, ad, (i % cols) * (w / cols), Math.floor(i / cols) * (h / rows), w / cols, h / rows, kit);
      if (i % 2) await new Promise((r) => setTimeout(r, 12));
    }
    texture.needsUpdate = true;
    s.ready.value = 1;
  });
  return s;
}
