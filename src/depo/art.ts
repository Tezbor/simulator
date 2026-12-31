// Everything on screen is drawn here with inline SVG: people, parcels, icons, the collection.
import { mulberry32 } from '../shared/dom';
import { FARGO } from '../shared/ui';
import type { Size } from './data';

// ---- Icons (24 × 24, stroke) --------------------------------------------------------------------

const S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const ico = (body: string, attrs = S) => `<svg viewBox="0 0 24 24" ${attrs}>${body}</svg>`;

export const I = {
  pause: ico('<path d="M8 5v14M16 5v14"/>', 'fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"'),
  star: ico('<path d="m12 2.6 2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z"/>', 'fill="currentColor"'),
  box: ico('<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>'),
  boxDown: ico('<path d="M4 12v7h16v-7"/><path d="M12 3v10M8 9.5l4 4 4-4"/>'),
  send: ico('<path d="M4 12v7h16v-7"/><path d="M12 14V4M8 7.5l4-4 4 4"/>'),
  qr: ico('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"/><path d="M14 14h2v2h-2zM18 14h2M14 18v2M18 18h2v2"/>'),
  ret: ico('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  cash: ico('<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>'),
  check: ico('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 'fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"'),
  cross: ico('<path d="M6 6l12 12M18 6 6 18"/>', 'fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"'),
  back: ico('<path d="M12 5 5 12l7 7M5 12h14"/>'),
  del: ico('<path d="M9 5h11v14H9l-6-7z"/><path d="m12 9.5 5 5M17 9.5l-5 5"/>'),
  scale: ico('<path d="M4 19h16M6 19V9h12v10"/><path d="M9 9V6h6v3M10 13.5h4"/>'),
  printer: ico('<path d="M7 8V3.5h10V8"/><rect x="3.5" y="8" width="17" height="8" rx="2"/><path d="M7 13.5h10V20H7z"/>'),
  pin: ico('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.400-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.400"/>'),
  clock: ico('<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>'),
  fire: ico('<path d="M12 2.500c.700 3.500 4.800 5.300 4.800 10a4.800 4.800 0 0 1-9.600 0c0-1.700.700-2.900 1.700-3.800.300 1.400 1 2.100 1.900 2.300-.400-3 .200-6 1.200-8.500z"/>', 'fill="currentColor"'),
  helper: ico('<circle cx="12" cy="7.500" r="3.500"/><path d="M5 20c0-4 3-6.500 7-6.500s7 2.500 7 6.500"/>'),
  door: ico('<path d="M6 21V4h12v17M3.500 21h17"/><path d="M14.500 12.500v.100"/>'),
  lock: ico('<rect x="5" y="10.500" width="14" height="9.500" rx="2"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>'),
  phone: ico('<rect x="6.500" y="2.500" width="11" height="19" rx="2.500"/><path d="M10.500 18.500h3"/>'),
  grid: ico('<rect x="3.500" y="3.500" width="7" height="7" rx="1.500"/><rect x="13.500" y="3.500" width="7" height="7" rx="1.500"/><rect x="3.500" y="13.500" width="7" height="7" rx="1.500"/><rect x="13.500" y="13.500" width="7" height="7" rx="1.500"/>'),
  arrow: ico('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  trophy: ico('<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4c0 3 1.500 4.500 3.500 4.800M17 6h3c0 3-1.500 4.500-3.500 4.800M12 14v4M8.500 20h7"/>'),
  truck: ico('<path d="M2.500 6.500h11v9.500h-11zM13.500 10h4.500l3.500 3.500V16h-8z"/><circle cx="7" cy="17.500" r="1.800"/><circle cx="17" cy="17.500" r="1.800"/>'),
  home: ico('<path d="M4 11.500 12 4l8 7.500"/><path d="M6.500 10v9.500h11V10"/>'),
  card: ico('<rect x="2.500" y="5.500" width="19" height="13" rx="2.500"/><path d="M2.500 10h19M6.500 14.500h4"/>'),
  sms: ico('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.500h8M8 12.500h5"/>'),
  user: ico('<circle cx="12" cy="8" r="3.600"/><path d="M5 20c.500-4 3.200-6 7-6s6.500 2 7 6"/>'),
  calendar: ico('<rect x="3.500" y="5" width="17" height="15" rx="2.500"/><path d="M3.500 10h17M8 3v4M16 3v4"/>'),
  bolt: ico('<path d="M13 2.500 5 13.500h6l-1 8 8-11h-6z"/>', 'fill="currentColor"'),
  undo: ico('<path d="M4 9h10a5.500 5.500 0 0 1 0 11H8"/><path d="M8 5 4 9l4 4"/>'),
};

// ---- People ---------------------------------------------------------------------------------------

export type Hair = 'short' | 'long' | 'scarf' | 'doppi' | 'grey' | 'bun' | 'cap';
export type Mood = 'happy' | 'ok' | 'sad' | 'angry';

export interface Look {
  skin: string;
  hair: Hair;
  hairCol: string;
  top: string;
  apron?: string;
}

const SKINS = ['#f2c7a0', '#e3ae84', '#d19a6c', '#f6d3b3'];
const HAIRS = ['#1f1a17', '#2e211a', '#3b2a20', '#151312'];
const TOPS = ['#2f6bff', '#1f7a35', '#8a4fd6', '#d94f70', '#0e8f9a', '#6b6560', '#c2410c', '#27548a', '#b8860b'];
const SCARVES = ['#d94f70', '#0e8f9a', '#8a4fd6', '#e8b93c', '#2f6bff', '#f1ebe2'];

export function randomLook(female: boolean, rnd: () => number = Math.random): Look {
  const p = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
  const r = rnd();
  let hair: Hair;
  if (female) hair = r < 0.36 ? 'scarf' : r < 0.74 ? 'long' : 'bun';
  else hair = r < 0.58 ? 'short' : r < 0.8 ? 'doppi' : 'grey';
  return {
    skin: p(SKINS),
    hair,
    hairCol: hair === 'scarf' ? p(SCARVES) : hair === 'grey' ? '#a9a39b' : p(HAIRS),
    top: p(TOPS),
  };
}

export const COURIER_LOOK: Look = { skin: '#e3ae84', hair: 'cap', hairCol: '#1f1a17', top: '#ed1f2b' };
export const STAFF_LOOK: Look = { skin: '#f2c7a0', hair: 'short', hairCol: '#2e211a', top: '#ffffff', apron: '#ff6501' };
export const HELPER_LOOK: Look = { skin: '#e3ae84', hair: 'bun', hairCol: '#1f1a17', top: '#ffffff', apron: '#ff6501' };
export const YOU_LOOK: Look = { skin: '#f2c7a0', hair: 'short', hairCol: '#1f1a17', top: '#2f6bff' };
export const FRIEND_LOOK: Look = { skin: '#e3ae84', hair: 'long', hairCol: '#2e211a', top: '#d94f70' };

export function personSvg(l: Look, mood: Mood = 'ok'): string {
  const ink = '#1c1c1c';
  const mouth =
    mood === 'happy'
      ? `<path d="M19.500 26q4.500 4.200 9 0" fill="none" stroke="${ink}" stroke-width="1.800" stroke-linecap="round"/>`
      : mood === 'ok'
        ? `<path d="M20.500 27.500h7" fill="none" stroke="${ink}" stroke-width="1.800" stroke-linecap="round"/>`
        : `<path d="M19.800 28.800q4.200-3.600 8.400 0" fill="none" stroke="${ink}" stroke-width="1.800" stroke-linecap="round"/>`;
  const brows =
    mood === 'angry'
      ? `<path d="M16.800 16.800l5 2.200M31.200 16.800l-5 2.200" stroke="${ink}" stroke-width="1.800" stroke-linecap="round"/>`
      : '';
  let back = '';
  let front = '';
  const c = l.hairCol;
  switch (l.hair) {
    case 'short':
      front = `<path d="M12.600 21.500C11.600 12 17 7.500 24 7.500S36.400 12 35.400 21.500C33.500 16.500 30 14.500 24 14.500s-9.500 2-11.400 7z" fill="${c}"/>`;
      break;
    case 'grey':
      front = `<path d="M12.600 21.500C11.600 12 17 7.500 24 7.500S36.400 12 35.400 21.500C33.500 16.500 30 14.500 24 14.500s-9.500 2-11.400 7z" fill="${c}"/><path d="M19.500 25.200q4.500-2.200 9 0" fill="none" stroke="${c}" stroke-width="2.200" stroke-linecap="round"/>`;
      break;
    case 'doppi':
      front = `<path d="M12.800 21C12 13.500 17 10 24 10s12 3.500 11.200 11C33.500 17 30 15.500 24 15.500S14.500 17 12.800 21z" fill="${c}"/><path d="M14.500 13.500 17 5.500h14l2.500 8z" fill="#1c1c1c"/><path d="M17.500 11.500h13" stroke="#fff" stroke-width="1.200" stroke-dasharray="2.200 1.600"/><path d="M21 8.200q1.500-1.600 3 0t3 0" fill="none" stroke="#fff" stroke-width="1"/>`;
      break;
    case 'long':
      back = `<path d="M11.500 22C11.500 12.500 17 7 24 7s12.500 5.500 12.500 15v15c0 2-2.500 3.500-5 3.500h-15c-2.500 0-5-1.500-5-3.500z" fill="${c}"/>`;
      front = `<path d="M12.800 20.500C13.800 13 18.500 10 24 10s10.200 3 11.200 10.500C31.500 16.500 28 15 24 15s-7.500 1.500-11.200 5.500z" fill="${c}"/>`;
      break;
    case 'bun':
      back = `<circle cx="24" cy="7" r="5.500" fill="${c}"/>`;
      front = `<path d="M12.600 21.500C12 13 17.500 9 24 9s12 4 11.400 12.500C32 17 28.500 15.500 24 15.500S16 17 12.600 21.500z" fill="${c}"/>`;
      break;
    case 'scarf':
      back = `<path d="M9.500 24C9.500 13 15.500 6 24 6s14.500 7 14.500 18c0 8-3 14-6.500 18H16c-3.500-4-6.500-10-6.500-18z" fill="${c}"/>`;
      front = `<path d="M12.500 20C14 13.500 18.500 10.500 24 10.500S34 13.500 35.500 20C32 16.500 28.500 15.500 24 15.500S16 16.500 12.500 20z" fill="${c}"/>`;
      break;
    case 'cap':
      front = `<path d="M12.800 21.500c-.500-3 .200-5 1.200-6.500h20c1 1.500 1.700 3.500 1.200 6.500-1-2.500-2.200-3.500-3.200-4H16c-1 .500-2.200 1.500-3.200 4z" fill="${c}"/><path d="M12.500 16.500C12.500 10 17.500 6 24 6s11.500 4 11.500 10.500z" fill="#ed1f2b"/><path d="M33 14.500h8.500c1.500 0 1.500 2.500 0 2.500H33z" fill="#c21420"/><path d="M20 11.500h8" stroke="#fff" stroke-width="1.600" stroke-linecap="round"/>`;
      break;
  }
  const apron = l.apron
    ? `<path d="M15.500 56V46.500c0-1.500 1-2.500 2.500-2.500h12c1.500 0 2.500 1 2.500 2.500V56z" fill="${l.apron}"/><path d="M18 44l-2.500-4.500M30 44l2.500-4.500" stroke="${l.apron}" stroke-width="2.400" stroke-linecap="round"/>`
    : '';
  const outline = l.top === '#ffffff' ? ' stroke="#e4dfd9" stroke-width="1"' : '';
  return (
    `<svg viewBox="0 0 48 56" xmlns="http://www.w3.org/2000/svg">${back}` +
    `<path d="M5 56c0-10.500 8-16 19-16s19 5.500 19 16z" fill="${l.top}"${outline}/>` +
    apron +
    `<rect x="20.200" y="31" width="7.600" height="11" rx="3.500" fill="${l.skin}"/>` +
    `<path d="M20.200 36.500q3.800 2.500 7.600 0v2q-3.800 2.500-7.600 0z" fill="#000" opacity=".1"/>` +
    `<circle cx="24" cy="22" r="11.200" fill="${l.skin}"/>` +
    front +
    `<circle cx="19.800" cy="22" r="1.500" fill="${ink}"/><circle cx="28.200" cy="22" r="1.500" fill="${ink}"/>` +
    brows +
    mouth +
    `</svg>`
  );
}

// ---- Parcels --------------------------------------------------------------------------------------

interface BoxLook {
  body: string;
  side: string;
  tape: string;
  bag?: boolean;
}

const BOXES: readonly BoxLook[] = [
  { body: '#d9ad72', side: '#c99a5b', tape: '#a87b3f' },
  { body: '#e6c08a', side: '#d3aa6f', tape: '#ff6501' },
  { body: '#cfd4dc', side: '#b9bfc9', tape: '#8f98a6', bag: true },
  { body: '#c99a5b', side: '#b78748', tape: '#8f6a34' },
  { body: '#ffffff', side: '#ebe6df', tape: '#ff6501' },
  { body: '#2c2c2c', side: '#1c1c1c', tape: '#ff6501', bag: true },
];

export const BOX_LOOKS = BOXES.length;

const DIMS: Record<Size, readonly [number, number]> = { S: [30, 24], M: [42, 34], L: [56, 46], XL: [62, 58] };

/** A parcel standing on the bottom edge of a 64 × 64 box. */
export function parcelSvg(size: Size, look = 0, label = false, mark: 'fargo' | 'depo' = label ? 'depo' : 'fargo'): string {
  const [w, hh] = DIMS[size];
  const x = (64 - w) / 2;
  const y = 63 - hh;
  const b = BOXES[look % BOXES.length];
  let body: string;
  if (b.bag) {
    body =
      `<rect x="${x}" y="${y + 2}" width="${w}" height="${hh - 2}" rx="${Math.min(8, hh / 4)}" fill="${b.body}"/>` +
      `<path d="M${x + 3} ${y + 7}h${w - 6}" stroke="${b.side}" stroke-width="2.500" stroke-linecap="round"/>` +
      `<path d="M${x + 4} ${y + hh - 5}q${w / 2 - 4} -5 ${w - 8} 0" fill="none" stroke="${b.side}" stroke-width="1.800" stroke-linecap="round"/>`;
  } else {
    body =
      `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="2.500" fill="${b.body}"/>` +
      `<rect x="${x}" y="${y}" width="${w}" height="${Math.max(5, hh * 0.2)}" rx="2.500" fill="${b.side}"/>` +
      `<rect x="${32 - w * 0.08}" y="${y}" width="${w * 0.16}" height="${hh}" fill="${b.tape}" opacity=".9"/>`;
  }
  const lw = Math.min(16, w * 0.38);
  const lh = Math.min(11, hh * 0.34);
  const lx = x + w - lw - 3;
  const ly = y + hh - lh - 3;
  const tag =
    `<rect x="${lx}" y="${ly}" width="${lw}" height="${lh}" rx="1.500" fill="#fff" stroke="#e4dfd9" stroke-width=".600"/>` +
    `<path d="M${lx + 2} ${ly + 2.500}v${lh - 5}M${lx + 4.500} ${ly + 2.500}v${lh - 5}M${lx + 6.500} ${ly + 2.500}v${lh - 5}M${lx + 9.500} ${ly + 2.500}v${lh - 5}" stroke="#1c1c1c" stroke-width="1"/>`;
  // the mark of the company on every box: always the same share of its width, on a light field
  const mw = w * 0.76, mh = mw / (mark === 'depo' ? 426 / 128 : 95 / 15.4), mx = 32 - mw / 2, my = y + hh * (b.bag ? 0.26 : 0.27);
  const sticker = `<rect x="${mx - 1.6}" y="${my - 1.4}" width="${mw + 3.2}" height="${mh + 2.8}" rx="1.2" fill="#fffdf7"/>` +
    (mark === 'depo' ? `<image href="./brand/depo-plus-logo.svg" x="${mx}" y="${my}" width="${mw}" height="${mh}"/>`
      : `<g transform="translate(${mx} ${my}) scale(${mw / 95})"><path fill="#282a2d" fill-rule="evenodd" d="${FARGO.ink}${FARGO.word}"/><path fill="#e52a2f" d="${FARGO.red}"/></g>`);
  const xl =
    size === 'XL'
      ? `<path d="M${x + 5} ${y + 8}l8 8m0-8-8 8" stroke="#b42318" stroke-width="2.400" stroke-linecap="round"/>`
      : '';
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${body}${tag}${sticker}${xl}</svg>`;
}

// ---- A QR picture (decorative, not a real code) --------------------------------------------------

export function qrSvg(seed: number, fg = '#1c1c1c'): string {
  const rnd = mulberry32(seed * 7919 + 13);
  const n = 11;
  let cells = '';
  const finder = (r: number, c: number) => (r < 3 && c < 3) || (r < 3 && c >= n - 3) || (r >= n - 3 && c < 3);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (finder(r, c)) continue;
      if (rnd() < 0.48) cells += `<rect x="${c}" y="${r}" width="1.050" height="1.050"/>`;
    }
  }
  const f = (x: number, y: number) =>
    `<rect x="${x}" y="${y}" width="3" height="3"/><rect x="${x + 0.6}" y="${y + 0.6}" width="1.800" height="1.800" fill="#fff"/><rect x="${x + 1.050}" y="${y + 1.050}" width=".900" height=".900"/>`;
  return `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" rx="1" fill="#fff"/><g fill="${fg}">${cells}${f(0, 0)}${f(n - 3, 0)}${f(0, n - 3)}</g></svg>`;
}

// ---- Role cards ----------------------------------------------------------------------------------

export const ART_STAFF = `
<svg viewBox="0 0 400 150" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="150" fill="#fff0e6"/>
  <g fill="#e4dfd9"><rect x="16" y="20" width="232" height="5" rx="2"/><rect x="16" y="62" width="232" height="5" rx="2"/><rect x="16" y="104" width="232" height="5" rx="2"/></g>
  <g fill="#cfc8bf"><rect x="16" y="20" width="4" height="89"/><rect x="244" y="20" width="4" height="89"/><rect x="130" y="20" width="4" height="89"/></g>
  <g>
    <rect x="28" y="34" width="30" height="28" rx="3" fill="#d9ad72"/><rect x="41" y="34" width="5" height="28" fill="#a87b3f"/>
    <rect x="64" y="42" width="24" height="20" rx="3" fill="#c99a5b"/><rect x="94" y="46" width="26" height="16" rx="5" fill="#cfd4dc"/>
    <rect x="144" y="36" width="44" height="26" rx="3" fill="#e6c08a"/><rect x="163" y="36" width="6" height="26" fill="#ff6501"/>
    <rect x="196" y="44" width="22" height="18" rx="3" fill="#ff6501"/>
    <rect x="26" y="80" width="42" height="24" rx="3" fill="#e6c08a"/><rect x="44" y="80" width="6" height="24" fill="#ff6501"/>
    <rect x="76" y="76" width="22" height="28" rx="3" fill="#c99a5b"/>
    <rect x="144" y="82" width="28" height="22" rx="6" fill="#2c2c2c"/><rect x="180" y="74" width="32" height="30" rx="3" fill="#d9ad72"/><rect x="194" y="74" width="5" height="30" fill="#a87b3f"/>
    <rect x="218" y="88" width="20" height="16" rx="3" fill="#c99a5b"/>
  </g>
  <g font-family="Montserrat, sans-serif" font-weight="800" font-size="8" fill="#b83f00"><text x="22" y="17">A1</text><text x="138" y="17">A2</text><text x="22" y="59" opacity="0">.</text></g>
  <rect x="0" y="122" width="400" height="28" fill="#1c1c1c"/><rect x="0" y="118" width="400" height="8" fill="#ff6501"/>
  <g transform="translate(292 30)">
    <path d="M6 96c0-18 13-27 31-27s31 9 31 27z" fill="#fff" stroke="#e4dfd9"/>
    <path d="M22 96V80c0-2 2-4 4-4h22c2 0 4 2 4 4v16z" fill="#ff6501"/>
    <rect x="31" y="52" width="12" height="18" rx="6" fill="#f2c7a0"/><circle cx="37" cy="38" r="19" fill="#f2c7a0"/>
    <path d="M18 37C16 21 25 13 37 13s21 8 19 24c-3-8-9-11-19-11s-16 3-19 11z" fill="#2e211a"/>
    <circle cx="30" cy="38" r="2.400" fill="#1c1c1c"/><circle cx="44" cy="38" r="2.400" fill="#1c1c1c"/>
    <path d="M29 45q8 7 16 0" fill="none" stroke="#1c1c1c" stroke-width="2.600" stroke-linecap="round"/>
  </g>
  <g transform="translate(258 84)"><rect width="46" height="34" rx="4" fill="#d9ad72"/><rect x="19" width="8" height="34" fill="#a87b3f"/><rect x="28" y="19" width="14" height="10" rx="2" fill="#fff"/></g>
</svg>`;

export const ART_CUSTOMER = `
<svg viewBox="0 0 400 150" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="150" fill="#f5f3f0"/>
  <circle cx="330" cy="40" r="70" fill="#fff0e6"/><circle cx="60" cy="130" r="60" fill="#fff0e6"/>
  <g transform="translate(40 14)">
    <rect width="92" height="150" rx="14" fill="#1c1c1c"/><rect x="5" y="5" width="82" height="140" rx="10" fill="#fff"/>
    <rect x="34" y="9" width="24" height="5" rx="2.500" fill="#1c1c1c"/>
    <rect x="11" y="24" width="70" height="48" rx="8" fill="#fff0e6"/>
    <rect x="17" y="31" width="30" height="5" rx="2.500" fill="#ff6501"/><rect x="17" y="41" width="56" height="4" rx="2" fill="#cfc8bf"/><rect x="17" y="49" width="44" height="4" rx="2" fill="#cfc8bf"/>
    <text x="17" y="66" font-family="Montserrat, sans-serif" font-weight="800" font-size="11" fill="#1c1c1c">4821</text>
    <rect x="11" y="80" width="70" height="20" rx="8" fill="#f5f3f0"/><rect x="11" y="106" width="52" height="20" rx="8" fill="#f5f3f0"/>
  </g>
  <g transform="translate(176 34)">
    <ellipse cx="62" cy="104" rx="70" ry="8" fill="#1c1c1c" opacity=".08"/>
    <path d="M6 42 62 26l56 16v52l-56 14L6 94z" fill="#d9ad72"/><path d="M6 42l56 16v50L6 94z" fill="#c99a5b"/>
    <path d="M6 42 62 26l56 16-56 16z" fill="#e6c08a"/><path d="M34 34l56 16v16L34 50z" fill="#ff6501" opacity=".92"/>
    <path d="M6 42-6 26 50 10l12 16zM118 42l14-14-56-16-14 14z" fill="#e6c08a" stroke="#c99a5b"/>
    <g transform="translate(48 -24)"><path d="m14 0 4 9 10 1.400-7.200 7 1.700 10L14 22.600 5.500 27.400l1.700-10L0 10.400 10 9z" fill="#ff6501"/></g>
    <circle cx="100" cy="-6" r="4" fill="#ffb37a"/><circle cx="22" cy="-2" r="3" fill="#ffb37a"/><circle cx="126" cy="14" r="2.500" fill="#ff6501"/>
  </g>
  <g transform="translate(318 70)"><path d="M17 44S0 29 0 16.500a17 17 0 0 1 34 0C34 29 17 44 17 44z" fill="#ff6501"/><circle cx="17" cy="16.500" r="7" fill="#fff"/></g>
</svg>`;

// ---- The neighbourhood map for the customer story (320 × 170) -----------------------------------

export const MAP_BASE = `
  <rect width="320" height="170" fill="#ece8e1"/>
  <rect x="16" y="14" width="64" height="38" rx="8" fill="#d5e8cf"/><rect x="204" y="96" width="34" height="56" rx="8" fill="#d5e8cf"/>
  <path d="M-4 158C60 140 92 162 150 150s90-34 176-22" fill="none" stroke="#bfdcec" stroke-width="9" stroke-linecap="round"/>
  <g stroke="#fff" stroke-linecap="round">
    <path d="M-4 84h328" stroke-width="11"/><path d="M134-4v178" stroke-width="11"/>
    <path d="M-4 40h328M-4 118h200M70-4v178M214-4v100M276-4v178" stroke-width="6"/>
    <path d="M214 96 276 44" stroke-width="5"/>
  </g>
  <g fill="#dcd6cd">
    <rect x="84" y="50" width="16" height="22" rx="3"/><rect x="146" y="50" width="26" height="22" rx="3"/><rect x="146" y="98" width="20" height="12" rx="3"/>
    <rect x="226" y="52" width="38" height="20" rx="3"/><rect x="286" y="52" width="26" height="24" rx="3"/><rect x="18" y="96" width="40" height="14" rx="3"/>
    <rect x="84" y="126" width="38" height="18" rx="3"/><rect x="286" y="96" width="26" height="40" rx="3"/><rect x="146" y="12" width="56" height="18" rx="3"/><rect x="226" y="12" width="40" height="18" rx="3"/>
  </g>`;

// ---- The collection: 20 small pictures (64 × 64) -------------------------------------------------

const it = (body: string) => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

export const ITEM_ART: Record<string, string> = {
  teaset: it(
    '<path d="M13 34C5 33 3 24 7 19" fill="none" stroke="#1b4f9c" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M41 28c9-2 10 12 0 12" fill="none" stroke="#1b4f9c" stroke-width="3.500" stroke-linecap="round"/>' +
      '<ellipse cx="27" cy="36" rx="16" ry="14" fill="#fff" stroke="#1b4f9c" stroke-width="2.500"/>' +
      '<rect x="19" y="18" width="16" height="5" rx="2.500" fill="#1b4f9c"/><circle cx="27" cy="15.500" r="3" fill="#e8b93c"/>' +
      '<circle cx="27" cy="36" r="5" fill="#1b4f9c"/><circle cx="21" cy="31" r="3" fill="#1b4f9c"/><circle cx="33" cy="31" r="3" fill="#1b4f9c"/><circle cx="23" cy="42" r="3" fill="#1b4f9c"/><circle cx="31" cy="42" r="3" fill="#1b4f9c"/><circle cx="27" cy="36" r="2" fill="#e8b93c"/>' +
      '<path d="M40 47h20c0 8-4 12-10 12s-10-4-10-12z" fill="#fff" stroke="#1b4f9c" stroke-width="2.500"/><path d="M44 51h12" stroke="#e8b93c" stroke-width="2" stroke-linecap="round"/>',
  ),
  doppi: it(
    '<path d="M10 46 16 18c.500-2 2-3 4-3h24c2 0 3.500 1 4 3l6 28z" fill="#1c1c1c"/>' +
      '<path d="M8 46h48v7c0 2-1.500 3-3 3H11c-1.500 0-3-1-3-3z" fill="#2c2c2c"/>' +
      '<path d="M12 51h4M20 51h4M28 51h4M36 51h4M44 51h4" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/>' +
      '<path d="M24 40c-5-3-5-12 2-15 1 5 5 5 4 10-.500 3-3 5-6 5z" fill="#fff"/><path d="M42 40c-5-3-5-12 2-15 1 5 5 5 4 10-.500 3-3 5-6 5z" fill="#fff" transform="translate(-2 0)"/>' +
      '<path d="M32 15v31" stroke="#fff" stroke-width="1" opacity=".5"/>',
  ),
  boots: it(
    '<path d="M8 40c0-6 3-9 8-9l6-13c1-2 3-3 5-2l5 2-3 11 20 8c5 2 7 5 7 9v2H8z" fill="#ff6501"/>' +
      '<path d="M22 22l8 3M20 27l8 3" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/>' +
      '<path d="M8 46h48v3H8z" fill="#1c1c1c"/><path d="M13 49v5M23 49v5M33 49v5M43 49v5M52 49v5" stroke="#1c1c1c" stroke-width="3.500" stroke-linecap="round"/>' +
      '<path d="M32 40l12 5" stroke="#1c1c1c" stroke-width="3" stroke-linecap="round"/>',
  ),
  phone: it(
    '<rect x="18" y="5" width="28" height="54" rx="6" fill="#1c1c1c"/><rect x="21" y="9" width="22" height="46" rx="3.500" fill="#2f6bff"/>' +
      '<path d="M21 34 43 16v35.500a3.500 3.500 0 0 1-3.500 3.500h-15a3.500 3.500 0 0 1-3.500-3.500z" fill="#6f9bff"/>' +
      '<rect x="28" y="11" width="8" height="2.600" rx="1.300" fill="#1c1c1c"/><circle cx="32" cy="29" r="6" fill="#fff" opacity=".9"/><path d="M29.500 29l2 2 3.500-4" fill="none" stroke="#2f6bff" stroke-width="1.800" stroke-linecap="round"/>',
  ),
  damas: it(
    '<ellipse cx="32" cy="52" rx="26" ry="3" fill="#1c1c1c" opacity=".12"/>' +
      '<path d="M6 44V26c0-5 3-8 8-8h28c4 0 6 1 8 4l6 10c1 2 2 4 2 6v6z" fill="#fff" stroke="#cfc8bf" stroke-width="1.500"/>' +
      '<path d="M38 22h5c2 0 3 .500 4 2l5 9H38zM12 22h22v11H12z" fill="#27548a"/><path d="M6 38h52" stroke="#ff6501" stroke-width="3.500"/>' +
      '<circle cx="18" cy="46" r="6.500" fill="#1c1c1c"/><circle cx="18" cy="46" r="2.600" fill="#cfc8bf"/><circle cx="46" cy="46" r="6.500" fill="#1c1c1c"/><circle cx="46" cy="46" r="2.600" fill="#cfc8bf"/>' +
      '<rect x="54" y="36" width="4" height="4" rx="1.500" fill="#e8b93c"/>',
  ),
  atlas: it(
    '<path d="M8 16c8-4 16 4 24 0s16-4 24 0v32c-8-4-16 4-24 0s-16-4-24 0z" fill="#e8b93c"/>' +
      '<path d="M14 15v32M24 17v32M34 17v32M44 14v32M52 15v32" stroke="#fff" stroke-width="1" opacity=".5"/>' +
      '<path d="M14 22l5 6-5 6-5-6zM14 36l5 6-5 5" fill="#d94f70"/><path d="M29 20l6 8-6 8-6-8zM29 38l5 7h-10z" fill="#1f7a35"/><path d="M45 20l6 8-6 8-6-8zM45 38l5 6-5 3-5-3z" fill="#2f6bff"/>' +
      '<path d="M29 24l3 4-3 4-3-4zM14 26l2 2-2 2-2-2zM45 24l3 4-3 4-3-4z" fill="#fff"/>' +
      '<path d="M8 48v6M14 47v6M20 48v6M26 49v6M32 48v6M38 47v6M44 47v6M50 47v6M56 48v6" stroke="#d94f70" stroke-width="1.600" stroke-linecap="round"/>',
  ),
  lagan: it(
    '<circle cx="32" cy="32" r="27" fill="#fff" stroke="#0e6f8f" stroke-width="3"/><circle cx="32" cy="32" r="20" fill="#19a3b8"/>' +
      '<circle cx="32" cy="32" r="13" fill="#fff"/><circle cx="32" cy="32" r="6" fill="#0e6f8f"/>' +
      '<g fill="#0e6f8f"><circle cx="32" cy="15.500" r="2.400"/><circle cx="32" cy="48.500" r="2.400"/><circle cx="15.500" cy="32" r="2.400"/><circle cx="48.500" cy="32" r="2.400"/><circle cx="20.300" cy="20.300" r="2.400"/><circle cx="43.700" cy="20.300" r="2.400"/><circle cx="20.300" cy="43.700" r="2.400"/><circle cx="43.700" cy="43.700" r="2.400"/></g>' +
      '<path d="M32 22v20M22 32h20M25 25l14 14M39 25 25 39" stroke="#19a3b8" stroke-width="1.600"/>',
  ),
  dutor: it(
    '<path d="M44 6l6 6-24 26-6-6z" fill="#8a5a2b"/><path d="M47 4l5 5M43 8l-3-3M51 12l3 3" stroke="#1c1c1c" stroke-width="2.600" stroke-linecap="round"/>' +
      '<path d="M26 30c8 4 11 13 6 21-5 9-17 10-23 4s-4-17 5-22c4-2 8-4 12-3z" fill="#c98a3f"/>' +
      '<path d="M24 34c5 3 7 9 4 14s-11 6-15 2" fill="none" stroke="#8a5a2b" stroke-width="1.600"/><circle cx="20" cy="43" r="3.500" fill="#5c3a17"/>' +
      '<path d="M46 9 17 45M48 11 19 47" stroke="#fff" stroke-width=".900" opacity=".9"/>',
  ),
  doll: it(
    '<path d="M14 58 22 30h20l8 28z" fill="#d94f70"/><path d="M19 42h26M17 50h30" stroke="#e8b93c" stroke-width="2.600"/>' +
      '<path d="M26 36l6 8 6-8" fill="none" stroke="#fff" stroke-width="2"/>' +
      '<path d="M21 20c-3 6-4 12-3 18M43 20c3 6 4 12 3 18" stroke="#1f1a17" stroke-width="3.500" stroke-linecap="round" fill="none"/>' +
      '<circle cx="32" cy="20" r="10" fill="#f2c7a0"/><path d="M22 18c1-7 5-10 10-10s9 3 10 10c-3-3-6-4-10-4s-7 1-10 4z" fill="#1f1a17"/>' +
      '<path d="M24 11l2-6h12l2 6z" fill="#1c1c1c"/><path d="M26.500 9h11" stroke="#fff" stroke-width="1.200" stroke-dasharray="2 1.500"/>' +
      '<circle cx="28.500" cy="21" r="1.300" fill="#1c1c1c"/><circle cx="35.500" cy="21" r="1.300" fill="#1c1c1c"/><path d="M29 25q3 2.500 6 0" fill="none" stroke="#b42318" stroke-width="1.600" stroke-linecap="round"/>',
  ),
  book: it(
    '<path d="M12 10c0-2 2-4 4-4h34v46H16c-2 0-4 2-4 4z" fill="#1f7a35"/><path d="M12 56c0-2 2-4 4-4h34v6H16c-2 0-4-.500-4-2z" fill="#fff" stroke="#cfc8bf"/>' +
      '<rect x="20" y="14" width="24" height="14" rx="2" fill="#e8b93c"/><path d="M24 19h16M24 23h10" stroke="#1f7a35" stroke-width="1.800" stroke-linecap="round"/>' +
      '<path d="M32 34c-5 0-7 4-7 7 4-1 6 1 7 4 1-3 3-5 7-4 0-3-2-7-7-7z" fill="#e8b93c"/><path d="M40 6v16l-3.500-3-3.500 3V6z" fill="#b42318"/>',
  ),
  headphones: it(
    '<path d="M12 40V30a20 20 0 0 1 40 0v10" fill="none" stroke="#1c1c1c" stroke-width="5" stroke-linecap="round"/>' +
      '<rect x="6" y="34" width="14" height="22" rx="6" fill="#ff6501"/><rect x="44" y="34" width="14" height="22" rx="6" fill="#ff6501"/>' +
      '<rect x="9" y="39" width="4" height="12" rx="2" fill="#1c1c1c"/><rect x="51" y="39" width="4" height="12" rx="2" fill="#1c1c1c"/>',
  ),
  sneakers: it(
    '<path d="M6 42c0-5 2-8 6-8 3 0 5 2 8 2 5 0 8-6 12-12l6 3c2 6 7 9 14 11 4 1 6 4 6 8v2H6z" fill="#fff" stroke="#cfc8bf" stroke-width="1.500"/>' +
      '<path d="M6 46h52v3c0 2-1.500 3-3 3H9c-1.500 0-3-1-3-3z" fill="#1c1c1c"/><path d="M20 38c6 3 14 3 22 0l5 2c-10 5-22 5-30 1z" fill="#2f6bff"/>' +
      '<path d="M30 27l5 3M27 31l5 3" stroke="#2f6bff" stroke-width="2.200" stroke-linecap="round"/><circle cx="12" cy="40" r="2" fill="#2f6bff"/>',
  ),
  chopon: it(
    '<path d="M22 8h20l14 10-4 22-6-2v20H18V38l-6 2-4-22z" fill="#27548a"/>' +
      '<path d="M22 8l10 16L42 8" fill="none" stroke="#e8b93c" stroke-width="3.500"/><path d="M32 24v34" stroke="#e8b93c" stroke-width="3.500"/>' +
      '<g stroke="#e8b93c" stroke-width="1.600" opacity=".9"><path d="M22 28v30M26.500 30v28M37.500 30v28M42 28v30M12 22l2 14M52 22l-2 14"/></g>' +
      '<path d="M18 54h28" stroke="#e8b93c" stroke-width="3"/>',
  ),
  qozon: it(
    '<path d="M22 14c0-4 4-4 4-8M32 15c0-4 4-4 4-8M42 14c0-4 4-4 4-8" fill="none" stroke="#cfc8bf" stroke-width="2.400" stroke-linecap="round"/>' +
      '<path d="M12 28c2-7 10-9 20-9s18 2 20 9z" fill="#e8b93c"/><circle cx="24" cy="24" r="2" fill="#ff6501"/><circle cx="36" cy="23" r="2" fill="#ff6501"/><circle cx="30" cy="26" r="1.500" fill="#1f7a35"/><circle cx="42" cy="26" r="1.500" fill="#1f7a35"/>' +
      '<path d="M6 28h52c0 16-10 26-26 26S6 44 6 28z" fill="#1c1c1c"/><path d="M4 28h56" stroke="#3a3a3a" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M6 32H2M58 32h4" stroke="#1c1c1c" stroke-width="4" stroke-linecap="round"/><path d="M16 38c2 6 6 9 12 10" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".25"/>',
  ),
  samovar: it(
    '<rect x="27" y="4" width="10" height="9" rx="2" fill="#b8860b"/><path d="M22 13h20l2 6H20z" fill="#e8b93c"/>' +
      '<path d="M18 19h28c5 8 5 20 0 28H18c-5-8-5-20 0-28z" fill="#e8b93c"/><path d="M24 21c-3 8-3 16 0 24" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round" opacity=".6"/>' +
      '<path d="M14 26c-7 0-7 12 0 12M50 26c7 0 7 12 0 12" fill="none" stroke="#b8860b" stroke-width="3.500" stroke-linecap="round"/>' +
      '<path d="M32 38v8h-6" fill="none" stroke="#b8860b" stroke-width="3.500" stroke-linecap="round"/><circle cx="32" cy="36" r="2.600" fill="#b8860b"/>' +
      '<path d="M22 47h20l4 8H18z" fill="#b8860b"/><rect x="14" y="55" width="36" height="5" rx="2" fill="#8a6408"/><path d="M19 29h26" stroke="#b8860b" stroke-width="2"/>',
  ),
  doira: it(
    '<circle cx="32" cy="32" r="27" fill="#c98a3f"/><circle cx="32" cy="32" r="21" fill="#f6ead7"/>' +
      '<g fill="#e8b93c" stroke="#8a5a2b" stroke-width="1"><circle cx="32" cy="8.500" r="3"/><circle cx="32" cy="55.500" r="3"/><circle cx="8.500" cy="32" r="3"/><circle cx="55.500" cy="32" r="3"/><circle cx="15.400" cy="15.400" r="3"/><circle cx="48.600" cy="15.400" r="3"/><circle cx="15.400" cy="48.600" r="3"/><circle cx="48.600" cy="48.600" r="3"/></g>' +
      '<path d="M22 26c6-4 14-4 20 0" fill="none" stroke="#e4d2b4" stroke-width="2.400" stroke-linecap="round"/><circle cx="32" cy="34" r="5" fill="#e4d2b4"/>',
  ),
  suzani: it(
    '<rect x="6" y="6" width="52" height="52" rx="4" fill="#f6ead7" stroke="#b42318" stroke-width="3"/>' +
      '<circle cx="32" cy="32" r="13" fill="#b42318"/><circle cx="32" cy="32" r="7" fill="#e8b93c"/><circle cx="32" cy="32" r="3" fill="#1c1c1c"/>' +
      '<g fill="#b42318"><circle cx="15" cy="15" r="4.500"/><circle cx="49" cy="15" r="4.500"/><circle cx="15" cy="49" r="4.500"/><circle cx="49" cy="49" r="4.500"/></g>' +
      '<g fill="#1f7a35"><path d="M32 12c3 2 3 5 0 7-3-2-3-5 0-7zM32 45c3 2 3 5 0 7-3-2-3-5 0-7zM12 32c2-3 5-3 7 0-2 3-5 3-7 0zM45 32c2-3 5-3 7 0-2 3-5 3-7 0z"/></g>' +
      '<g fill="#e8b93c"><circle cx="15" cy="15" r="1.800"/><circle cx="49" cy="15" r="1.800"/><circle cx="15" cy="49" r="1.800"/><circle cx="49" cy="49" r="1.800"/></g>',
  ),
  watch: it(
    '<rect x="23" y="2" width="18" height="16" rx="4" fill="#6b6560"/><rect x="23" y="46" width="18" height="16" rx="4" fill="#6b6560"/>' +
      '<rect x="15" y="14" width="34" height="36" rx="10" fill="#1c1c1c"/><rect x="19" y="18" width="26" height="28" rx="7" fill="#fff0e6"/>' +
      '<path d="M32 24v9l6 4" fill="none" stroke="#ff6501" stroke-width="3" stroke-linecap="round"/><rect x="49" y="27" width="3.500" height="9" rx="1.700" fill="#1c1c1c"/>',
  ),
  backpack: it(
    '<path d="M22 14c0-6 4-9 10-9s10 3 10 9" fill="none" stroke="#1c1c1c" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M12 26c0-8 6-13 14-13h12c8 0 14 5 14 13v26c0 4-3 6-6 6H18c-3 0-6-2-6-6z" fill="#1f7a35"/>' +
      '<rect x="19" y="36" width="26" height="17" rx="4" fill="#176129"/><path d="M19 42h26" stroke="#1f7a35" stroke-width="2"/><rect x="29" y="40" width="6" height="6" rx="1.500" fill="#e8b93c"/>' +
      '<path d="M22 22h20" stroke="#176129" stroke-width="3" stroke-linecap="round"/>',
  ),
  fruits: it(
    '<rect x="6" y="18" width="52" height="38" rx="5" fill="#c99a5b"/><rect x="10" y="22" width="44" height="30" rx="3" fill="#f6ead7"/>' +
      '<path d="M32 22v30M10 37h44" stroke="#c99a5b" stroke-width="2.400"/>' +
      '<g fill="#e8892b"><circle cx="17" cy="29" r="3.500"/><circle cx="25" cy="31" r="3.500"/><circle cx="20" cy="33" r="3.500"/></g>' +
      '<g fill="#5c3a17"><circle cx="38" cy="28" r="2.200"/><circle cx="43" cy="30" r="2.200"/><circle cx="48" cy="28" r="2.200"/><circle cx="40" cy="33" r="2.200"/><circle cx="46" cy="33" r="2.200"/></g>' +
      '<g fill="#c9a26b"><ellipse cx="17" cy="44" rx="4" ry="2.600"/><ellipse cx="25" cy="46" rx="4" ry="2.600"/><ellipse cx="20" cy="48" rx="4" ry="2.200"/></g>' +
      '<g fill="#7a9a3a"><circle cx="38" cy="43" r="2.200"/><circle cx="44" cy="45" r="2.200"/><circle cx="49" cy="43" r="2.200"/><circle cx="40" cy="48" r="2.200"/><circle cx="47" cy="48" r="2.200"/></g>' +
      '<path d="M22 18c2-6 6-9 10-9s8 3 10 9" fill="none" stroke="#ff6501" stroke-width="3" stroke-linecap="round"/>',
  ),
};

/** The big parcel on the unboxing screen. `open` 0..3: taped, torn, flaps up, open. */
export function unboxSvg(open: number): string {
  const tape = open === 0 ? '<path d="M96 62h28v96H96z" fill="#ff6501"/>' : open === 1 ? '<path d="M96 96h28v62H96z" fill="#ff6501"/><path d="M96 96l5-6 5 6 4-7 5 7 4-6 5 6z" fill="#ff6501"/>' : '';
  const flaps =
    open >= 2
      ? '<path d="M30 62 12 30l92-18 6 26zM190 62l18-32-92-18-6 26z" fill="#e6c08a" stroke="#c99a5b" stroke-width="2"/>' +
        (open >= 3 ? '<path d="M30 62h160v14H30z" fill="#8f6a34" opacity=".55"/>' : '')
      : '<path d="M30 62h160L170 38H50z" fill="#e6c08a" stroke="#c99a5b" stroke-width="2"/>';
  return (
    `<svg viewBox="0 0 220 180" xmlns="http://www.w3.org/2000/svg"><ellipse cx="110" cy="166" rx="92" ry="10" fill="#1c1c1c" opacity=".1"/>` +
    flaps +
    `<path d="M30 62h160v96H30z" fill="#d9ad72"/><path d="M30 62h160v12H30z" fill="#c99a5b"/>` +
    tape +
    `<rect x="136" y="116" width="42" height="30" rx="3" fill="#fff"/><path d="M142 123v16M146 123v16M149 123v16M154 123v16M158 123v16M161 123v16M166 123v16M171 123v16" stroke="#1c1c1c" stroke-width="1.600"/>` +
    `<rect x="40" y="126" width="34" height="20" rx="3" fill="#ff6501"/><path d="M46 136h22" stroke="#1c1c1c" stroke-width="3" stroke-linecap="round"/></svg>`
  );
}
