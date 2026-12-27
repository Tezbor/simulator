// The page with the numbers. Everything that came from players is written with textContent, never as HTML.
'use strict';
const $ = (id) => document.getElementById(id), COLOR = { hub: '--hub', courier: '--courier', depo: '--depo', tezride: '--tezride', story: '--story' };
const ORDER = ['courier', 'tezride', 'depo', 'story', 'hub']; // side by side these colours can be told apart by everybody
const el = (tag, at = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at)) { if (k === 'text') e.textContent = v; else if (k === 'c') e.style.setProperty('--c', `var(${v})`); else if (v != null) e.setAttribute(k, v); } e.append(...kids.filter((x) => x != null)); return e; };
const SVG = 'http://www.w3.org/2000/svg', sv = (tag, at = {}, text) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const num = (n) => Math.round(n).toLocaleString('en-GB'), pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '–'), sum = (a) => a.reduce((x, y) => x + y, 0);
const dur = (sec) => { const m = Math.round(sec / 60); return m < 1 ? (sec > 0 ? '<1 min' : '0 min') : m < 600 ? m + ' min' : num(m / 60) + ' h'; };
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], dayName = (d) => Number(d.slice(8)) + ' ' + MONTH[Number(d.slice(5, 7)) - 1];
export let data = null;
let game = 'courier';
export { $, el, sv, num, pct, dur, dayName, sum, table, frame, roof, showTip, hideTip, shown, words };
/** called with every new answer of the server */
export const after = [];
// the period that is shown: a button (preset) that moves on with the days, or two dates
let preset = '1', from = '', to = '', extra = null, asked = '';
const shift = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const span = () => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
function period() {
  const last = data.day;
  if (preset === 'y') from = to = shift(last, -1);
  else if (preset === 'all') { from = data.since; to = last; }
  else if (preset) { to = last; from = shift(last, 1 - Number(preset)); }
}
const words = () => (from === to ? (to === data.day ? 'Today' : to === shift(data.day, -1) ? 'Yesterday' : 'Day') + ', ' + dayName(to) : dayName(from) + ' to ' + dayName(to) + ' · ' + span() + ' days');
/** What the first answer does not hold: the curve of an earlier day, and how many different devices there were. */
async function more() {
  const key = from + to;
  if (asked === key && to !== data.day) return;
  asked = key;
  const r = await fetch(`/stats/range?a=${from}&b=${to}`).catch(() => null);
  if (!r?.ok || asked !== key) return;
  extra = await r.json();
  draw(true);
}

const tip = $('tip');
function showTip(x, y, title, rows) {
  tip.replaceChildren(el('div', { text: title }), ...rows.map(([c, v, name]) => el('div', {}, c ? el('i', { c }) : null, el('b', { text: v }), el('span', { text: name }))));
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 14 + r.width > innerWidth ? x - r.width - 12 : x + 14)) + 'px';
  tip.style.top = Math.max(6, y - r.height - 10) + 'px';
}
const hideTip = () => { tip.hidden = true; };
const table = (heads, rows) => el('table', {}, el('thead', {}, el('tr', {}, ...heads.map((x, i) => el('th', { text: x, scope: 'col', class: i && typeof rows[0]?.[i] === 'string' && !/^[\d<–]/.test(rows[0][i]) ? 't' : null })))), el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((x) => (x instanceof Node ? el('td', {}, x) : el('td', { text: x, class: typeof x === 'string' && !/^[\d<–]/.test(x) ? 't' : null })))))));
/** Round numbers for the scale: 0, half, full. */
const roof = (n) => { if (n <= 4) return 4; const p = 10 ** Math.floor(Math.log10(n)); return [1, 2, 4, 5, 10].map((x) => x * p).find((x) => x >= n); };
const label = (n) => (n >= 10000 ? n / 1000 + 'K' : num(n));

function frame(box, most, marks) {
  const w = box.clientWidth, h = box.clientHeight, L = 34, B = 22, T = 14, svg = sv('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img' }), y = (v) => T + (h - T - B) * (1 - v / most);
  for (const v of [0, most / 2, most]) { svg.append(sv('line', { x1: L, x2: w, y1: y(v), y2: y(v), stroke: 'var(--line)' }), sv('text', { x: L - 7, y: y(v) + 4, 'text-anchor': 'end' }, label(v))); }
  for (const [x, text, anchor] of marks(L, w)) svg.append(sv('text', { x, y: h - 4, 'text-anchor': anchor ?? 'middle' }, text));
  box.replaceChildren(svg);
  return { svg, w, h, L, B, T, y };
}
const slotTime = (i) => String(Math.floor(i / 12)).padStart(2, '0') + ':' + String((i % 12) * 5).padStart(2, '0');

function drawCurve() {
  const live = to === data.day, got = extra?.b === to ? extra.curve : live ? { v: data.curve, before: data.before } : null, box = $('curve');
  $('curveH').textContent = 'Playing at the same time, ' + dayName(to);
  $('curveA').textContent = live ? 'Today' : dayName(to); $('curveB').textContent = live ? 'Yesterday' : 'The day before';
  if (!got) { box.replaceChildren(el('p', { class: 'note', text: 'Loading…' })); $('curveT').replaceChildren(); return; }
  const C = { curve: live ? data.curve : got.v, before: live ? data.before : got.before };
  const now = live ? Math.min(287, Number(data.time.slice(0, 2)) * 12 + Math.floor(Number(data.time.slice(3)) / 5)) : 287, today = C.curve.slice(0, now + 1), most = roof(Math.max(...C.curve, ...C.before, 1));
  const x = (i, L, w) => L + ((w - L) * i) / 287, f = frame(box, most, (L, w) => [0, 6, 12, 18].map((t) => [x(t * 12, L, w), String(t).padStart(2, '0') + ':00', t ? 'middle' : 'start']).concat([[w, '24:00', 'end']]));
  const path = (a) => a.map((v, i) => (i ? 'L' : 'M') + x(i, f.L, f.w).toFixed(1) + ' ' + f.y(v).toFixed(1)).join('');
  f.svg.setAttribute('aria-label', 'Players at the same time, every five minutes');
  if (Math.max(...C.before)) f.svg.append(sv('path', { d: path(C.before), fill: 'none', stroke: 'var(--mute)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  f.svg.append(sv('path', { d: path(today) + `L${x(now, f.L, f.w)} ${f.y(0)}L${f.L} ${f.y(0)}z`, fill: 'var(--s1)', opacity: 0.1 }), sv('path', { d: path(today), fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-linejoin': 'round' }), sv('circle', { cx: x(now, f.L, f.w), cy: f.y(today[now]), r: 4.5, fill: 'var(--s1)', stroke: 'var(--surface)', 'stroke-width': 2 }));
  const hair = sv('line', { y1: f.T, y2: f.h - f.B, stroke: 'var(--ink2)', visibility: 'hidden' });
  f.svg.append(hair);
  box.onpointermove = (e) => {
    const r = box.getBoundingClientRect(), i = Math.max(0, Math.min(287, Math.round(((e.clientX - r.left - f.L) / (f.w - f.L)) * 287))), at = x(i, f.L, f.w);
    hair.setAttribute('x1', at); hair.setAttribute('x2', at); hair.setAttribute('visibility', 'visible');
    showTip(r.left + at, e.clientY, slotTime(i), [...(i <= now ? [['--s1', num(today[i]), $('curveA').textContent.toLowerCase()]] : []), ['--mute', num(C.before[i]), $('curveB').textContent.toLowerCase()]]);
  };
  box.onpointerleave = () => { hair.setAttribute('visibility', 'hidden'); hideTip(); };
  const hours = Array.from({ length: 24 }, (_, h) => [slotTime(h * 12), h * 12 <= now ? num(Math.max(...C.curve.slice(h * 12, h * 12 + 12))) : '–', num(Math.max(...C.before.slice(h * 12, h * 12 + 12)))]);
  $('curveT').replaceChildren(table(['Hour from', $('curveA').textContent, $('curveB').textContent], hours));
}

const shown = () => data.days.filter((d) => d.day >= from && d.day <= to);
function drawDays() {
  const box = $('days'), list = shown(), range = Math.max(7, list.length), most = roof(Math.max(...list.map((d) => d.uniq), 1)), slot = (L, w) => (w - L) / range, off = range - list.length;
  const f = frame(box, most, (L, w) => { const n = Math.max(1, Math.ceil(range / Math.max(2, Math.floor((w - L) / 62)))), out = []; for (let i = list.length - 1; i >= 0; i -= n) out.push([L + slot(L, w) * (off + i + 0.5), dayName(list[i].day)]); return out; });
  const s = slot(f.L, f.w), bw = Math.min(24, s - 2 > 3 ? s - 2 : s * 0.8);
  f.svg.setAttribute('aria-label', 'Players per day');
  const bar = (x, y0, y1, c, round) => { const h = y0 - y1, r = round ? Math.min(4, h, bw / 2) : 0; return sv('path', { d: `M${x} ${y0}V${y1 + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y0}z`, fill: `var(${c})` }); };
  list.forEach((d, i) => {
    const x = f.L + s * (off + i) + (s - bw) / 2, back = d.uniq - d.fresh, y0 = f.y(0), y1 = f.y(d.fresh), y2 = f.y(d.uniq), g = sv('g', { tabindex: 0, role: 'img', 'aria-label': `${dayName(d.day)}: ${d.uniq} players, ${d.fresh} new` });
    if (d.fresh) g.append(bar(x, y0, y1, '--s1', !back));
    if (back) g.append(bar(x, y1 - (d.fresh ? 2 : 0), Math.min(y2, y1 - (d.fresh ? 3 : 1)), '--s2', true));
    if (i === list.length - 1 && d.uniq) g.append(sv('text', { x: x + bw / 2, y: y2 - 6, 'text-anchor': 'middle', class: 'cap' }, num(d.uniq)));
    g.append(sv('rect', { x: f.L + s * (off + i), y: f.T, width: s, height: f.h - f.T - f.B, fill: 'transparent' }));
    const show = (e) => { const r = g.getBoundingClientRect(); showTip(e.clientX || r.left + r.width / 2, e.clientY || r.top + 40, dayName(d.day), [[null, num(d.uniq), 'players'], ['--s1', num(d.fresh), 'new'], ['--s2', num(back), 'came back'], [null, dur(sum(d.sec) / Math.max(1, d.uniq)), 'each']]); };
    g.addEventListener('pointermove', show); g.addEventListener('focus', show); g.addEventListener('pointerleave', hideTip); g.addEventListener('blur', hideTip);
    f.svg.append(g);
  });
  $('daysT').replaceChildren(table(['Day', 'Players', 'New', 'Came back', 'Visits', 'Time each', 'Most at once', 'On a phone'], [...list].reverse().map((d) => [dayName(d.day), num(d.uniq), num(d.fresh), num(d.uniq - d.fresh), num(d.visits), dur(sum(d.sec) / Math.max(1, d.uniq)), num(d.peak) + (d.peakAt ? ' at ' + d.peakAt : ''), pct(d.phone, d.uniq)])));
}

function draw(again) {
  period();
  if (!again) void more();
  const d = data, at = (id) => d.games.findIndex((g) => g.id === id), all = sum(d.on);
  $('time').textContent = 'Tashkent time ' + d.time;
  $('on').textContent = num(all);
  document.title = num(all) + ' playing · Tezbor Simulator';
  $('seg').replaceChildren(...ORDER.filter((g) => d.on[at(g)]).map((g) => el('i', { style: `background:var(${COLOR[g]});flex:${d.on[at(g)]}`, title: d.games[at(g)].name + ': ' + d.on[at(g)] })));
  $('segkey').replaceChildren(...ORDER.map((g) => el('li', {}, el('i', { c: COLOR[g] }), d.games[at(g)].name + ' ', el('b', { text: num(d.on[at(g)]) }))));
  const tile = (name, value, more) => el('div', { class: 'card' }, el('span', { class: 'label', text: name }), el('b', { text: value }), el('small', { text: more })), month = d.months[d.months.length - 1];
  const list = shown(), add = (k) => sum(list.map((x) => x[k] ?? 0)), one = from === to, uniq = one ? add('uniq') : extra?.a === from && extra?.b === to ? extra.uniq : undefined, top = list.reduce((a, x) => (x.peak > (a?.peak ?? -1) ? x : a), null), old = data.days.find((x) => x.day === shift(from, -1));
  $('period').textContent = words();
  $('from').value = from; $('to').value = to; $('from').max = $('to').max = data.day; $('from').min = $('to').min = data.since;
  $('next').disabled = to >= data.day; $('prev').disabled = from <= data.since;
  $('tiles').replaceChildren(
    tile('Players', uniq === undefined ? '…' : uniq === null ? num(add('uniq')) : num(uniq), uniq === null ? 'counted once a day' : num(add('fresh')) + ' new' + (one && old ? ' · the day before ' + num(old.uniq) : '')),
    tile('Most at once', num(top?.peak ?? 0), top?.peakAt ? (one ? 'at ' : dayName(top.day) + ' at ') + top.peakAt : 'nobody yet'),
    tile('Time per player a day', dur(sum(list.map((x) => sum(x.sec))) / Math.max(1, add('uniq'))), num(add('visits')) + ' visits'),
    tile('Shared city', num(add('city')) + ' visits', num(add('races')) + ' races · ' + num(add('mics')) + ' microphones' + (sum(d.cities) ? ' · ' + num(sum(d.cities)) + ' there now' : '')),
    tile('Shares and friends', num(add('shares')), num(sum(list.map((x) => x.from?.[d.sources.indexOf('friend')] ?? 0))) + ' friends came · ' + num(add('done')) + ' played'),
    tile('Chat', num(add('chat')), 'messages'),
    tile('This month', num(month.uniq), num(d.total) + ' since ' + dayName(d.since)),
  );
  if ($('days').clientWidth) { drawCurve(); drawDays(); }
  $('who').replaceChildren(d.list.length ? table(['Name', 'Game', 'Came as far as', 'Here for', 'Device', 'Language'], d.list.map((x) => { const g = d.games[x.game]; return [x.name || 'No name', g.name, g.steps[x.step - 1] || 'Looking around', x.min + ' min', (x.phone ? 'Phone' : 'Computer') + (x.again ? '' : ', new'), { uz: 'Uzbek', ru: 'Russian', en: 'English' }[d.langs[x.lang]]]; })) : el('p', { class: 'note', text: 'Nobody at the moment.' }));
  const secs = d.games.map((_, i) => sum(list.map((x) => x.sec[i]))), whos = d.games.map((_, i) => sum(list.map((x) => x.who[i]))), mostSec = Math.max(...secs, 1);
  $('games').replaceChildren(table(['Game', 'Playing now', 'Players on the last day', 'Players a day', 'Time per player a day', 'Time together'], ORDER.map((g) => { const i = at(g), name = el('span', {}, el('i', { c: COLOR[g] }), d.games[i].name), t = el('span', {}, dur(secs[i])); t.append(el('span', { class: 'lane90' }, el('span', { class: 'bar', style: `--c:var(${COLOR[g]});width:${Math.max(2, Math.round((90 * secs[i]) / mostSec))}px` }))); return [name, num(d.on[i]), num(list.at(-1)?.who[i] ?? 0), num(whos[i] / list.length), dur(secs[i] / Math.max(1, whos[i])), t]; })));
  const gi = at(game), steps = d.games[gi].steps, reach = steps.map((_, k) => sum(list.map((x) => x.reach[gi][k]))), lost = reach.map((n, k) => (k + 1 < reach.length ? n - reach[k + 1] : 0)), worst = reach[0] > 4 ? lost.indexOf(Math.max(...lost)) : -1;
  $('tabs').replaceChildren(...['courier', 'missions', 'work', 'story', 'depo', 'tezride'].map((g) => { const b = el('button', { type: 'button', text: d.games[at(g)].name, 'aria-pressed': String(g === game) }); b.onclick = () => { game = g; draw(); }; return b; }));
  $('steps').replaceChildren(...steps.map((s, k) => el('li', {}, el('span', { text: s }), el('div', { class: 'lane' }, el('div', { class: 'track', style: `width:${reach[0] ? Math.min(100, (100 * reach[k]) / Math.max(...reach)) : 0}%` })), el('b', { text: num(reach[k]) }),
    k + 1 < steps.length && lost[k] > 0 ? el('small', { class: k === worst ? 'most' : null, text: (k === worst ? '▼ Most stop here: ' : '') + num(lost[k]) + ' went no further (' + pct(lost[k], reach[k]) + ')' }) : null)));
  $('months').replaceChildren(table(['Month', 'Players', 'New'], [...d.months].reverse().map((m) => [MONTH[Number(m.month.slice(5)) - 1] + ' ' + m.month.slice(0, 4), num(m.uniq), num(m.fresh)])));
  const src = d.sources.map((name, k) => [name[0].toUpperCase() + name.slice(1), sum(list.map((x) => x.from?.[k] ?? 0))]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]), news = sum(src.map((x) => x[1]));
  $('from2').replaceChildren(src.length ? table(['From', 'New players', 'Share'], src.map(([name, n]) => [name, num(n), pct(n, news)])) : el('p', { class: 'note', text: 'Nothing counted in this period.' }));
  $('top').replaceChildren(d.top.length ? table(['Name', 'Friends who played', 'Friends who came', 'Times shared'], d.top.map((x) => [x.name || 'No name', num(x.done), num(x.came), num(x.shares)])) : el('p', { class: 'note', text: 'Nobody has shared yet.' }));
  for (const f of after) f();
  document.querySelectorAll('.range button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.n === preset)));
  $('foot').textContent = `Counted since ${dayName(d.since)}. A device counts once a day and once a month, so somebody with a phone and a computer counts as two, and a browser that is cleared counts as new. Kept are a random number, the name chosen in the game, friends, groups and their chats, the numbers on this page and, of people who agreed to it in the bot, their name in Telegram; no phone numbers, e-mails or addresses.`;
}

async function load() {
  const r = await fetch('/stats/data').catch(() => null);
  if (r?.status === 401) { $('door').hidden = false; $('page').hidden = true; $('pw').focus(); return; }
  if (!r?.ok) { $('time').textContent = 'No answer from the server, trying again…'; return; }
  data = await r.json();
  $('door').hidden = true; $('page').hidden = false;
  draw();
}
$('door').onsubmit = async (e) => {
  e.preventDefault();
  const r = await fetch('/stats/in', { method: 'POST', body: $('pw').value }).catch(() => null);
  if (r?.ok) { $('pw').value = ''; $('wrong').textContent = ''; void load(); } else $('wrong').textContent = r?.status === 429 ? 'Too many tries. Wait a minute.' : r ? 'This is not the password.' : 'No answer from the server.';
};
$('out').onclick = async () => { await fetch('/stats/out', { method: 'POST' }); location.reload(); };
document.querySelectorAll('.range button').forEach((b) => { b.onclick = () => { preset = b.dataset.n; draw(); }; });
const dates = (a, b) => { if (!a || !b) return; preset = ''; [from, to] = a <= b ? [a, b] : [b, a]; if (to > data.day) to = data.day; if (from < data.since) from = data.since; if (from > to) from = to; draw(); };
$('from').onchange = () => dates($('from').value, $('to').value < $('from').value ? $('from').value : $('to').value);
$('to').onchange = () => dates($('from').value > $('to').value ? $('to').value : $('from').value, $('to').value);
const step = (k) => { const n = span() * k; dates(shift(from, n), shift(to, n)); };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
let late = 0; addEventListener('resize', () => { clearTimeout(late); late = setTimeout(() => data && draw(), 150); });
setInterval(() => { if (!document.hidden && !$('page').hidden && tip.hidden) void load(); }, 10_000);
void load();
