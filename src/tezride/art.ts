// Flat drawings for the 2D screens and the passenger's story. Everything is inline SVG built
// here: no image files.

const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0');

interface CarOpts {
  taxi?: boolean;
  suv?: boolean;
  flip?: boolean;
}

/** A car seen from the side, nose to the right, in a 120 × 46 box whose bottom is the road. */
export function carShape(color: string, o: CarOpts = {}): string {
  const body = o.suv
    ? 'M4 33Q4 24 12 22L28 20Q36 6 52 6L92 6Q102 8 107 20L114 23Q118 25 118 32L118 37L4 37Z'
    : 'M4 34Q4 26 14 24L34 22Q44 9 60 9L82 9Q94 11 102 22L114 25Q118 27 118 34L118 37L4 37Z';
  const win = o.suv
    ? '<path d="M33 20Q40 10 52 10L62 10L62 20Z" fill="#1d2939"/><path d="M66 10L90 10Q98 12 102 20L66 20Z" fill="#1d2939"/>'
    : '<path d="M40 22Q47 13 60 13L68 13L68 22Z" fill="#1d2939"/><path d="M72 13L82 13Q90 15 96 22L72 22Z" fill="#1d2939"/>';
  const taxi = o.taxi ? '<rect x="62" y="4" width="14" height="5" rx="1.500" fill="#f2c318"/>' : '';
  return (
    `<g${o.flip ? ' transform="translate(120 0) scale(-1 1)"' : ''}>` +
    '<ellipse cx="61" cy="45" rx="56" ry="3" fill="#000" opacity=".16"/>' +
    taxi +
    `<path d="${body}" fill="${color}"/>` +
    `<path d="M4 31L118 31L118 37L4 37Z" fill="#000" opacity=".12"/>` +
    win +
    '<rect x="112" y="26" width="6" height="4" rx="1" fill="#ffe08a"/><rect x="4" y="27" width="5" height="4" rx="1" fill="#e5484d"/>' +
    '<circle cx="28" cy="37" r="8.500" fill="#1d2939"/><circle cx="28" cy="37" r="3.600" fill="#98a2b3"/>' +
    '<circle cx="94" cy="37" r="8.500" fill="#1d2939"/><circle cx="94" cy="37" r="3.600" fill="#98a2b3"/>' +
    '</g>'
  );
}

/** A car on its own, for the car picker. */
export function carArt(color: number, suv = false): string {
  return `<svg viewBox="0 0 120 48" xmlns="http://www.w3.org/2000/svg">${carShape(hex(color), { suv })}</svg>`;
}

interface ManOpts {
  wave?: boolean;
  hat?: string;
  scarf?: string;
  sit?: boolean;
  bag?: string;
  dress?: boolean;
}

/** A small person standing at (x, y = feet). */
function man(x: number, y: number, s: number, shirt: string, o: ManOpts = {}): string {
  const skin = '#e0ac84';
  const legs = o.dress
    ? `<path d="M-6 -24L6 -24L8 -4L-8 -4Z" fill="${shirt}"/><rect x="-5" y="-4" width="3.500" height="4" fill="${skin}"/><rect x="1.500" y="-4" width="3.500" height="4" fill="${skin}"/>`
    : o.sit
      ? '<rect x="-6" y="-22" width="14" height="6" rx="2" fill="#344054"/><rect x="4" y="-22" width="5" height="14" rx="2" fill="#344054"/>'
      : '<rect x="-6" y="-22" width="5" height="22" rx="2" fill="#344054"/><rect x="1" y="-22" width="5" height="22" rx="2" fill="#344054"/>';
  const arm = o.wave
    ? `<path d="M6 -40L15 -54" stroke="${shirt}" stroke-width="5" stroke-linecap="round"/><circle cx="16" cy="-56" r="3" fill="${skin}"/>`
    : `<rect x="6" y="-41" width="4.500" height="17" rx="2.200" fill="${shirt}"/>`;
  const head =
    `<circle cx="0" cy="-49" r="7" fill="${skin}"/>` +
    (o.scarf
      ? `<path d="M-7.500 -49A7.500 7.500 0 0 1 7.500 -49L7.500 -43L4 -47L-4 -47L-7.500 -43Z" fill="${o.scarf}"/>`
      : `<path d="M-7 -50A7 7 0 0 1 7 -50L7 -52L-7 -52Z" fill="#1d2939"/>`) +
    (o.hat ? `<rect x="-6" y="-58" width="12" height="5" rx="1.500" fill="${o.hat}"/>` : '');
  const bag = o.bag ? `<rect x="-17" y="-16" width="11" height="12" rx="2" fill="${o.bag}"/><path d="M-15 -16Q-11.500 -22 -8 -16" fill="none" stroke="${o.bag}" stroke-width="1.600"/>` : '';
  return (
    `<g transform="translate(${x} ${y}) scale(${s})">` +
    '<ellipse cx="0" cy="0" rx="10" ry="2.500" fill="#000" opacity=".15"/>' +
    legs +
    `<rect x="-8" y="-42" width="16" height="20" rx="4" fill="${shirt}"/>` +
    `<rect x="-10.500" y="-41" width="4.500" height="17" rx="2.200" fill="${shirt}"/>` +
    arm +
    head +
    bag +
    '</g>'
  );
}

function mountains(y: number, fill: string, snow = true): string {
  const m = (x: number, w: number, hgt: number): string =>
    `<path d="M${x} ${y}L${x + w / 2} ${y - hgt}L${x + w} ${y}Z" fill="${fill}"/>` +
    (snow ? `<path d="M${x + w / 2} ${y - hgt}L${x + w * 0.62} ${y - hgt * 0.74}L${x + w * 0.54} ${y - hgt * 0.8}L${x + w * 0.47} ${y - hgt * 0.7}L${x + w * 0.4} ${y - hgt * 0.78}Z" fill="#fff" opacity=".9"/>` : '');
  return m(-20, 150, 70) + m(80, 170, 96) + m(210, 130, 64) + m(290, 140, 84);
}

const pin = (x: number, y: number, s = 1): string =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0C-9 -13 -13 -19 -13 -26A13 13 0 0 1 13 -26C13 -19 9 -13 0 0Z" fill="#0c73fe"/><circle cx="0" cy="-26" r="8" fill="#fff"/><path d="M2.500 -33L-4 -25L-0.500 -25L-2.500 -19L4.500 -27.500L1 -27.500Z" fill="#fbab0e"/></g>`;

const wrapSvg = (inner: string, vb = '0 0 360 220'): string => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">${inner}</svg>`;

/** The start screen: a calm road into the mountains. */
export function heroArt(): string {
  return wrapSvg(
    '<defs><linearGradient id="tzh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe0ff"/><stop offset="1" stop-color="#eef6ff"/></linearGradient></defs>' +
      '<rect width="360" height="220" fill="url(#tzh)"/>' +
      '<circle cx="292" cy="52" r="20" fill="#ffd66b"/>' +
      mountains(140, '#9db7d6') +
      '<path d="M0 140L360 140L360 220L0 220Z" fill="#b9d98a"/>' +
      '<path d="M0 150Q90 132 180 146T360 140L360 164Q270 156 180 166T0 172Z" fill="#a5cc72"/>' +
      '<path d="M150 220L196 140L208 140L290 220Z" fill="#475467"/>' +
      '<path d="M217 220L202 140" stroke="#fff" stroke-width="2.500" stroke-dasharray="9 9" fill="none"/>' +
      [[40, 150, 0.9], [80, 146, 0.7], [112, 144, 0.55], [300, 150, 0.9], [262, 146, 0.7], [236, 144, 0.55]]
        .map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-1.500" y="-6" width="3" height="8" fill="#7a5a3a"/><path d="M0 -44Q9 -22 0 -4Q-9 -22 0 -44Z" fill="#5d9a4a"/></g>`)
        .join('') +
      `<g transform="translate(186 170) scale(.62)">${carShape('#f2f4f7')}</g>` +
      pin(108, 196, 1.15) +
      pin(304, 128, 0.7),
  );
}

/** The taxi stand: cars in a row and drivers calling out. */
export function pitakArt(): string {
  return wrapSvg(
    '<defs><linearGradient id="tzp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd9a8"/><stop offset="1" stop-color="#ffeeda"/></linearGradient></defs>' +
      '<rect width="360" height="220" fill="url(#tzp)"/>' +
      '<rect x="0" y="70" width="110" height="78" fill="#e7c9a4"/><rect x="110" y="52" width="96" height="96" fill="#dcb98e"/><rect x="206" y="78" width="154" height="70" fill="#e7c9a4"/>' +
      [[12, 84], [44, 84], [76, 84], [122, 66], [154, 66], [122, 98], [154, 98], [222, 92], [258, 92], [294, 92], [330, 92]].map(([x, y]) => `<rect x="${x}" y="${y}" width="18" height="16" rx="2" fill="#8a6a4a" opacity=".55"/>`).join('') +
      '<rect x="0" y="148" width="360" height="72" fill="#5b5f66"/><rect x="0" y="146" width="360" height="5" fill="#c9bfae"/>' +
      '<rect x="18" y="20" width="4" height="52" fill="#667085"/><rect x="92" y="20" width="4" height="52" fill="#667085"/><rect x="10" y="12" width="94" height="26" rx="4" fill="#f2c318"/>' +
      '<text x="57" y="31" font-family="Montserrat Variable, Montserrat, sans-serif" font-weight="800" font-size="15" text-anchor="middle" fill="#1c1c1c">PITAK</text>' +
      `<g transform="translate(6 132) scale(.9)">${carShape('#f2f4f7', { taxi: true })}</g>` +
      `<g transform="translate(124 136) scale(.86)">${carShape('#e4e7ec', { taxi: true })}</g>` +
      `<g transform="translate(240 132) scale(.9)">${carShape('#f2f4f7', { taxi: true })}</g>` +
      man(112, 196, 1.1, '#5a5f66', { wave: true, hat: '#1b1c1f' }) +
      man(226, 200, 1.15, '#3a6b4a', { wave: true }) +
      man(330, 196, 1.05, '#2d4a7a', { wave: true, hat: '#1b1c1f' }) +
      man(52, 206, 1.2, '#b23a48', { dress: true, scarf: '#f2ede4', bag: '#7a1420' }) +
      man(168, 208, 1.25, '#0c73fe', { bag: '#344054' }) +
      '<rect x="282" y="190" width="14" height="10" rx="2" fill="#7a1420"/><rect x="20" y="196" width="12" height="9" rx="2" fill="#2d4a7a"/>',
  );
}

/** Inside the waiting car: three on the back seat, the fourth seat empty. */
export function waitArt(): string {
  const seat = (x: number): string => `<rect x="${x}" y="96" width="62" height="86" rx="12" fill="#6b7280"/><rect x="${x + 10}" y="78" width="42" height="28" rx="9" fill="#7b8394"/>`;
  const head = (x: number, shirt: string, scarf?: string): string =>
    `<rect x="${x - 22}" y="128" width="44" height="60" rx="14" fill="${shirt}"/><circle cx="${x}" cy="112" r="15" fill="#e0ac84"/>` +
    (scarf ? `<path d="M${x - 16} 112A16 16 0 0 1 ${x + 16} 112L${x + 16} 124L${x + 9} 114L${x - 9} 114L${x - 16} 124Z" fill="${scarf}"/>` : `<path d="M${x - 15} 110A15 15 0 0 1 ${x + 15} 110L${x + 15} 104L${x - 15} 104Z" fill="#1d2939"/>`) +
    `<circle cx="${x - 5}" cy="114" r="1.600" fill="#1d2939"/><circle cx="${x + 5}" cy="114" r="1.600" fill="#1d2939"/><path d="M${x - 5} 121Q${x} 118 ${x + 5} 121" stroke="#1d2939" stroke-width="1.600" fill="none" stroke-linecap="round"/>`;
  return wrapSvg(
    '<rect width="360" height="220" fill="#3b3f46"/>' +
      '<path d="M20 20L340 20L360 100L0 100Z" fill="#ffe2b8"/><path d="M0 100L360 100L360 60L340 20L20 20L0 60Z" fill="none" stroke="#2a2d33" stroke-width="10"/>' +
      '<rect x="174" y="14" width="12" height="92" fill="#2a2d33"/>' +
      '<rect x="0" y="100" width="360" height="120" fill="#4b5563"/>' +
      seat(18) + seat(100) + seat(196) + seat(278) +
      head(49, '#b23a48', '#f2ede4') + head(131, '#0c73fe') + head(227, '#3a6b4a') +
      '<path d="M294 150L324 150" stroke="#cbd5e1" stroke-width="3" stroke-dasharray="5 6" stroke-linecap="round"/><text x="309" y="142" font-family="Inter Variable, Inter, sans-serif" font-weight="800" font-size="30" text-anchor="middle" fill="#cbd5e1">?</text>',
  );
}

/** The Tezride point: the car arrives on time. */
export function pickupArt(): string {
  return wrapSvg(
    '<defs><linearGradient id="tzk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe6ff"/><stop offset="1" stop-color="#f3f9ff"/></linearGradient></defs>' +
      '<rect width="360" height="220" fill="url(#tzk)"/>' +
      '<rect x="0" y="62" width="150" height="88" fill="#dfe7f1"/><rect x="150" y="80" width="210" height="70" fill="#e9eef5"/>' +
      [[16, 78], [50, 78], [84, 78], [118, 78], [16, 110], [50, 110], [84, 110], [118, 110], [170, 96], [206, 96], [242, 96], [278, 96], [314, 96]].map(([x, y]) => `<rect x="${x}" y="${y}" width="20" height="18" rx="2" fill="#9db7d6" opacity=".6"/>`).join('') +
      '<rect x="0" y="150" width="360" height="70" fill="#667085"/><rect x="0" y="148" width="360" height="5" fill="#d0d5dd"/>' +
      '<rect x="196" y="166" width="150" height="46" fill="none" stroke="#0c73fe" stroke-width="3"/>' +
      '<rect x="250" y="88" width="4" height="62" fill="#344054"/><rect x="226" y="72" width="52" height="20" rx="4" fill="#0c73fe"/><text x="252" y="86" font-family="Montserrat Variable, Montserrat, sans-serif" font-weight="800" font-size="10" text-anchor="middle" fill="#fff">TEZRIDE</text>' +
      pin(252, 70, 0.8) +
      `<g transform="translate(206 166) scale(1.05)">${carShape('#f9fafb')}</g>` +
      man(150, 208, 1.25, '#0c73fe', { bag: '#344054', wave: true }) +
      man(84, 150, 0.8, '#98a2b3', {}) +
      '<circle cx="46" cy="38" r="15" fill="#ffd66b"/>',
  );
}

/** The road over the pass: calm, roomy, mountains in the window. */
export function passArt(): string {
  return wrapSvg(
    '<defs><linearGradient id="tzr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb98a"/><stop offset=".6" stop-color="#ffe3c2"/><stop offset="1" stop-color="#fff3e2"/></linearGradient></defs>' +
      '<rect width="360" height="220" fill="url(#tzr)"/>' +
      '<circle cx="250" cy="70" r="22" fill="#fff1c9"/>' +
      mountains(150, '#b08f86') +
      '<path d="M0 150L360 150L360 220L0 220Z" fill="#8f9a6e"/>' +
      '<path d="M-10 214Q100 150 200 176T370 150L370 172Q280 190 200 200T-10 240Z" fill="#475467"/>' +
      '<path d="M0 222Q100 166 200 188T366 162" stroke="#fff" stroke-width="2" stroke-dasharray="10 10" fill="none"/>' +
      '<path d="M-10 206Q100 142 200 168T370 142" stroke="#cbd5e1" stroke-width="3" fill="none"/>' +
      `<g transform="translate(150 148) rotate(-6) scale(.8)">${carShape('#f9fafb')}</g>` +
      '<rect x="304" y="128" width="3" height="24" fill="#667085"/><rect x="286" y="112" width="40" height="18" rx="3" fill="#7a4a22"/><text x="306" y="125" font-family="Montserrat Variable, Montserrat, sans-serif" font-weight="800" font-size="8" text-anchor="middle" fill="#fff3d6">QAMCHIQ</text>',
  );
}

/** Arriving in Namangan in the evening. */
export function arriveArt(): string {
  return wrapSvg(
    '<defs><linearGradient id="tza" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b6fb5"/><stop offset=".7" stop-color="#f6b98c"/><stop offset="1" stop-color="#ffe2c4"/></linearGradient></defs>' +
      '<rect width="360" height="220" fill="url(#tza)"/>' +
      '<rect x="0" y="150" width="360" height="70" fill="#475467"/>' +
      '<rect x="58" y="44" width="14" height="110" fill="#f4efe6"/><rect x="288" y="44" width="14" height="110" fill="#f4efe6"/>' +
      '<path d="M50 64Q180 -6 310 64L310 84Q180 18 50 84Z" fill="#1ea5ab"/>' +
      '<circle cx="65" cy="40" r="10" fill="#1ea5ab"/><circle cx="295" cy="40" r="10" fill="#1ea5ab"/>' +
      '<text x="180" y="62" font-family="Montserrat Variable, Montserrat, sans-serif" font-weight="800" font-size="17" text-anchor="middle" fill="#fff">NAMANGAN</text>' +
      [[96, 120, 30, 34], [134, 106, 34, 48], [196, 112, 30, 42], [234, 124, 32, 30]].map(([x, y, w, hh]) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="#3b4a78" opacity=".75"/>`).join('') +
      [[104, 128], [118, 128], [142, 116], [156, 116], [142, 134], [204, 122], [218, 122], [242, 132]].map(([x, y]) => `<rect x="${x}" y="${y}" width="6" height="7" fill="#ffe08a"/>`).join('') +
      `<g transform="translate(118 162) scale(1.05)">${carShape('#f9fafb')}</g>` +
      man(268, 208, 1.2, '#0c73fe', { bag: '#344054', wave: true }) +
      man(306, 206, 1.1, '#b23a48', { dress: true, scarf: '#f2ede4' }),
  );
}

/** A tow truck taking the car away: nobody is hurt. */
export function towArt(color: number): string {
  return wrapSvg(
    '<rect width="360" height="170" fill="#eef2f7"/>' +
      '<rect x="0" y="128" width="360" height="42" fill="#667085"/><path d="M0 149L360 149" stroke="#fff" stroke-width="2.500" stroke-dasharray="14 12"/>' +
      '<g transform="translate(182 62)">' +
      '<rect x="0" y="34" width="120" height="26" rx="4" fill="#fbab0e"/><path d="M78 34L86 6L112 6Q120 8 122 34Z" fill="#fbab0e"/><path d="M90 12L110 12Q114 14 115 30L88 30Z" fill="#1d2939"/>' +
      '<path d="M10 34L48 4" stroke="#344054" stroke-width="5" stroke-linecap="round"/><path d="M48 4L-22 44" stroke="#344054" stroke-width="2"/>' +
      '<rect x="60" y="-2" width="16" height="6" rx="2" fill="#e5484d"/>' +
      '<circle cx="24" cy="62" r="11" fill="#1d2939"/><circle cx="24" cy="62" r="4.500" fill="#98a2b3"/><circle cx="96" cy="62" r="11" fill="#1d2939"/><circle cx="96" cy="62" r="4.500" fill="#98a2b3"/>' +
      '</g>' +
      `<g transform="translate(40 82) rotate(-7 60 40)">${carShape(hex(color))}</g>` +
      man(338, 130, 0.85, '#b23a48', { dress: true, scarf: '#f2ede4' }) +
      man(316, 130, 0.9, '#2d4a7a', {}),
    '0 0 360 170',
  );
}
