// The other pages of the admin: everybody who ever played, how far they come and where they stop, and the chat.
// Everything that came from players is written with textContent, never as HTML.
import { $, after, data, dayName, dur, el, frame, hideTip, num, pct, roof, showTip, shown, sum, sv, table, words } from './page.js';

const RING = ['#9aa3ab', '#6fa8dc', '#3fae6a', '#1f8fd6', '#7a5af0', '#f08a1c', '#ed1f2b', '#0fa3a3', '#d62fa0', '#f2b90c'];
const get = async (path, body) => { const r = await fetch('/stats/' + path, body ? { method: 'POST', body: JSON.stringify(body) } : {}).catch(() => null); return r?.ok ? r.json() : null; };
let names = [], tab = '';
const badge = (lv) => el('i', { class: 'lv', style: `--r:${RING[lv]}`, title: names[lv]?.name, text: String(lv + 1) });

// ---- which page ----
const PAGES = ['now', 'people', 'how', 'chat', 'groups', 'news', 'codes'];
function open(t) {
  tab = PAGES.includes(t) ? t : 'now';
  for (const p of PAGES) $('t-' + p).hidden = p !== tab;
  document.querySelectorAll('#nav button').forEach((b) => b.setAttribute('aria-current', b.dataset.t === tab ? 'page' : 'false'));
  document.querySelector('#nav [aria-current=page]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  // the period is chosen on two of the pages, with the same buttons
  const pick = document.querySelector('.pick');
  if (tab === 'now') $('pickhere').append(pick); else if (tab === 'how') $('pickhow').append(pick);
  if (data && tab === 'now') dispatchEvent(new Event('resize'));
  refresh(true);
}
document.querySelectorAll('#nav button').forEach((b) => { b.onclick = () => { location.hash = b.dataset.t; }; });
addEventListener('hashchange', () => open(location.hash.slice(1)));
let last = 0;
function refresh(now) {
  if (!data) return;
  if (tab === 'how') issues();
  if (!now && Date.now() - last < (tab === 'chat' || tab === 'groups' || tab === 'news' ? 8000 : 55_000)) return;
  last = Date.now();
  if (tab === 'people') { void people(); void progress(); } else if (tab === 'how') void progress(); else if (tab === 'chat') void chat(); else if (tab === 'groups') void groups(); else if (tab === 'news') void news(); else if (tab === 'codes') void codes();
}
let first = true;
after.push(() => { if (first) { first = false; queueMicrotask(() => open(location.hash.slice(1))); } else refresh(false); });

// ---- everybody ----
let at = 0, asked = 0;
async function people() {
  const n = ++asked, q = new URLSearchParams({ q: $('q').value, sort: $('sort').value, page: at, named: $('named').checked ? 1 : 0 });
  if ($('lv').value !== '') q.set('lv', $('lv').value);
  const r = await get('people?' + q);
  if (!r?.list || n !== asked) return;
  at = r.page;
  $('pcount').textContent = `${num(r.total)} devices since ${dayName(data.since)}, ${num(r.named)} of them with a name`;
  $('people').replaceChildren(r.list.length ? table(['', 'Name', 'Level', 'Parcels', 'Missions', 'Came as far as', 'Played', 'Days', 'First day', 'Last day', 'Device'], r.list.map((p, i) => [
    num(r.from + i + 1), el('span', { class: 'nm' }, p.on ? el('i', { class: 'dot', title: 'Playing now' }) : null, p.name || 'No name (' + p.ref + ')'), el('span', {}, badge(p.lv), names[p.lv]?.name ?? ''), num(p.n) + (p.least ? '+' : ''), p.ms ? p.ms + ' of 30' : '–', el('span', { text: p.step }), dur(p.sec), num(p.days), dayName(p.first), p.on ? 'Now' : dayName(p.last), p.phone ? 'Phone' : 'Computer',
  ])) : el('p', { class: 'note', text: 'Nobody found.' }));
  $('pno').textContent = r.found ? `${num(r.from + 1)}–${num(r.from + r.list.length)} of ${num(r.found)}` : '';
  $('pprev').disabled = !r.page; $('pnext').disabled = r.page + 1 >= r.pages;
}
let late = 0;
const again = () => { at = 0; clearTimeout(late); late = setTimeout(() => void people(), 250); };
$('q').oninput = again; for (const id of ['sort', 'lv', 'named']) $(id).onchange = again;
$('pprev').onclick = () => { at--; void people(); }; $('pnext').onclick = () => { at++; void people(); };
const showLevel = (i) => { $('lv').value = String(i); $('named').checked = false; $('q').value = ''; at = 0; location.hash = 'people'; };

// ---- how far they come ----
const bars = (id, list, tap) => { const most = Math.max(1, ...list.map((x) => x[1])), all = sum(list.map((x) => x[1])); $(id).replaceChildren(...list.map(([name, n], i) => { const li = el('li', { title: `${num(n)} people, ${pct(n, all)}` }, name instanceof Node ? name : el('span', { text: name }), el('div', { class: 'lane' }, el('div', { class: 'track', style: `width:${(100 * n) / most}%` })), el('b', { text: num(n) })); if (tap) { li.tabIndex = 0; li.classList.add('tap'); li.onclick = () => tap(i); li.onkeydown = (e) => { if (e.key === 'Enter') tap(i); }; } return li; })); };
async function progress() {
  const r = await get('progress');
  if (!r?.levels) return;
  const fresh = !names.length;
  names = r.names;
  if (fresh) { $('lv').append(...names.map((l, i) => el('option', { value: i, text: `${i + 1} · ${l.name}` }))); if (tab === 'people') void people(); }
  const tile = (name, value, more) => el('div', { class: 'card' }, el('span', { class: 'label', text: name }), el('b', { text: value }), el('small', { text: more })), more = r.total - r.days[0], played = r.missions[1] ?? 0;
  $('htiles').replaceChildren(
    tile('Everybody so far', num(r.total), num(r.named) + ' gave a name'),
    tile('Delivered a parcel', pct(r.total - r.levels[0], r.total), num(r.total - r.levels[0]) + ' people'),
    tile('Came on another day', pct(more, r.total), num(more) + ' people'),
    tile('Finished a mission', num(played), num(r.missions[30] ?? 0) + ' have the tank'),
    tile('Gone quiet', num(r.seen[2] + r.seen[3]), 'not here for a week or longer'),
  );
  bars('levels', r.levels.map((n, i) => [el('span', {}, badge(i), names[i].name, el('small', { class: 'from', text: i ? ` from ${num(names[i].at)} parcels` : ' no parcel yet' })), n]), showLevel);
  bars('ptime', ['Under 1 min', '1 to 5 min', '5 to 15 min', '15 to 60 min', '1 to 3 hours', 'Over 3 hours'].map((x, i) => [x, r.time[i]]));
  bars('pdays', ['One day', 'Two days', '3 or 4 days', '5 to 9 days', '10 or more'].map((x, i) => [x, r.days[i]]));
  $('back').replaceChildren(r.back.length ? table(['First day', 'New players', 'Came back', 'Share'], r.back.map(([d, n, k]) => [dayName(d), num(n), num(k), el('span', {}, pct(k, n), el('span', { class: 'lane90' }, el('span', { class: 'bar', style: `--c:var(--s1);width:${Math.max(k ? 2 : 0, Math.round((90 * k) / n))}px` })))])) : el('p', { class: 'note', text: 'There is no finished day yet.' }));
  missions(r);
  const KIND = [['parcels', 'Most parcels', (p) => num(p.n) + ' parcels'], ['missions', 'Most missions', (p) => p.ms + ' missions'], ['time', 'Longest time', (p) => dur(p.sec)], ['days', 'Most days', (p) => p.days + (p.days === 1 ? ' day' : ' days')]];
  $('podium').replaceChildren(...KIND.map(([k, title, what]) => el('div', { class: 'card' }, el('h2', { text: title }), r.best[k].length ? el('ol', {}, ...r.best[k].map((p, i) => el('li', {}, el('span', { class: 'medal', text: ['🥇', '🥈', '🥉'][i], 'aria-label': 'Place ' + (i + 1) }), el('span', { class: 'who' }, el('b', { text: p.name }), el('small', { text: names[p.lv].name })), el('em', { text: what(p) })))) : el('p', { class: 'note', text: 'Nobody yet.' }))));
}
function missions(r) {
  const box = $('miss'), v = r.missions.slice(1), most = roof(Math.max(1, ...v));
  $('missT').replaceChildren(table(['Mission', 'Finished it', 'Stopped before the next'], v.map((n, i) => [String(i + 1), num(n), i < 29 && n ? `${num(n - v[i + 1])} (${pct(n - v[i + 1], n)})` : '–'])));
  if (!box.clientWidth) return;
  const s = (L, w) => (w - L) / 30, f = frame(box, most, (L, w) => [1, 5, 10, 15, 20, 25, 30].map((n) => [L + s(L, w) * (n - 0.5), String(n)])), w = s(f.L, f.w), bw = Math.min(24, Math.max(3, w - 2));
  f.svg.setAttribute('aria-label', 'How many people finished each mission');
  v.forEach((n, i) => {
    const x = f.L + w * i + (w - bw) / 2, y0 = f.y(0), y1 = f.y(n), q = Math.min(4, y0 - y1, bw / 2), g = sv('g', { tabindex: 0, role: 'img', 'aria-label': `Mission ${i + 1}: ${n}` });
    if (n) g.append(sv('path', { d: `M${x} ${y0}V${y1 + q}q0 ${-q} ${q} ${-q}h${bw - 2 * q}q${q} 0 ${q} ${q}V${y0}z`, fill: 'var(--s1)' }));
    g.append(sv('rect', { x: f.L + w * i, y: f.T, width: w, height: f.h - f.T - f.B, fill: 'transparent' }));
    const show = (e) => { const b = g.getBoundingClientRect(); showTip(e.clientX || b.left, e.clientY || b.top + 40, 'Mission ' + (i + 1), [['--s1', num(n), 'finished it'], ...(i ? [[null, pct(n, v[i - 1]), 'of those who finished ' + i]] : [[null, pct(n, r.missions[0]), 'of those who were phoned']])]); };
    g.addEventListener('pointermove', show); g.addEventListener('focus', show); g.addEventListener('pointerleave', hideTip); g.addEventListener('blur', hideTip);
    f.svg.append(g);
  });
}

/** The steps at which the most people are lost in the chosen period, over all games. */
const HINT = [
  [/Started a shift|Opened the shop|Published a trip|Saw the film/, 'They leave on the first screen: is it clear what to press, and does it load fast enough?'],
  [/Took an order|Was phoned/, 'They drive but take no work: is the first call coming early and loud enough?'],
  [/Picked parcels up|Set off/, 'They accept but do not get to the start: is the way there too long or hard to see?'],
  [/Served a customer/, 'They open the shop but serve nobody: is it clear what the customer wants and where to walk?'],
  [/Delivered a parcel|Finished a trip/, 'They start the job but do not finish it: is driving too hard, or the address hard to find?'],
  [/Mission \d+ done/, 'This mission may be too hard or unclear.'],
  [/Finished|Delivered 100/, 'They have seen enough: something new must wait for them here.'],
];
function issues() {
  const list = shown(), all = [];
  data.games.forEach((g, i) => { const r = g.steps.map((_, k) => sum(list.map((d) => d.reach[i]?.[k] ?? 0))); for (let k = 0; k + 1 < r.length; k++) if (r[k] >= 20 && r[k] > r[k + 1]) all.push({ game: g.name, a: g.steps[k], b: g.steps[k + 1], n: r[k], lost: r[k] - r[k + 1] }); });
  all.sort((x, y) => (y.lost * y.lost) / y.n - (x.lost * x.lost) / x.n);
  $('issuesN').textContent = `${words()}. The steps between which most people are lost, the worst first. Somebody who is still on the way counts as lost until the next step.`;
  $('issues').replaceChildren(...(all.length ? all.slice(0, 5).map((x) => el('li', {}, el('b', { class: 'loss', text: pct(x.lost, x.n) }), el('div', {}, el('b', { text: `${x.game}: ${x.a} → ${x.b}` }), el('span', { text: `${num(x.lost)} of ${num(x.n)} people did not get to “${x.b}”.` }), el('small', { text: HINT.find(([re]) => re.test(x.b))?.[1] ?? '' })))) : [el('li', {}, el('span', { text: 'Too few players in this period to say anything.' }))]));
}

// ---- the chat ----
let list = [], only = '', re = 0;
const when = (t) => { const d = new Date(t + 5 * 3600_000).toISOString(); return (d.slice(0, 10) === data.day ? '' : dayName(d.slice(0, 10)) + ', ') + d.slice(11, 16); };
const SAID = { ok: '', gone: 'This message is no longer there.', empty: 'There is nothing written.' };
async function act(x) { const r = await get('chat', x); $('said').textContent = r ? SAID[r.did] ?? '' : 'No answer from the server.'; if (r) { list = r.list; draw(); } return r?.did === 'ok'; }
async function chat() { const r = await get('chat'); if (r) { list = r.list; draw(); } }
function draw() {
  const has = { '': () => true, pin: (m) => m.pin, bad: (m) => m.up < 0, off: (m) => m.hid }, rows = list.filter(has[only]).sort((a, b) => !!b.pin - !!a.pin || b.id - a.id), b = (text, f, cls) => { const e = el('button', { type: 'button', class: cls ?? 'small', text }); e.onclick = f; return e; };
  document.querySelectorAll('#cf button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.f === only)));
  $('chat').replaceChildren(...(rows.length ? rows.map((m) => { const to = m.re && list.find((x) => x.id === m.re); return el('li', { class: (m.hid ? 'gone ' : '') + (m.pin ? 'pinned ' : '') + (m.adm ? 'adm' : '') },
    el('p', { class: 'by' }, m.pin ? el('span', { class: 'tagp', text: 'Pinned' }) : null, m.hid ? el('span', { class: 'tagp', text: 'Hidden from players' }) : null, el('b', { text: m.name || 'No name' }), m.adm ? null : ' ' + num(m.n) + ' parcels', ' · ' + when(m.t), m.up ? ` · ${m.up > 0 ? '+' : ''}${m.up} votes` : ''),
    to ? el('p', { class: 'to', text: '↪ ' + to.name + ': ' + to.text.slice(0, 80) }) : null, el('p', { class: 'txt', text: m.text }),
    el('div', { class: 'do' }, b(m.pin ? 'Unpin' : 'Pin', () => void act({ do: 'pin', id: m.id, v: m.pin ? 0 : 1 })), b(m.hid ? 'Put back' : 'Remove', () => void act({ do: 'off', id: m.id, v: m.hid ? 0 : 1 }), 'small' + (m.hid ? '' : ' bad')), b('Answer', () => { re = m.id; $('answers').hidden = false; $('answers').textContent = 'Answer to ' + (m.name || 'No name') + ': ' + m.text.slice(0, 80); $('text').focus(); }), m.adm ? null : b('Who is this', () => { $('q').value = m.by; $('named').checked = false; $('lv').value = ''; at = 0; location.hash = 'people'; }))); }) : [el('li', { class: 'note', text: 'No messages here.' })]));
}
document.querySelectorAll('#cf button').forEach((b) => { b.onclick = () => { only = b.dataset.f; draw(); }; });
$('answers').onclick = () => { re = 0; $('answers').hidden = true; };
$('say').onsubmit = async (e) => { e.preventDefault(); if (await act({ do: 'say', text: $('text').value, pin: $('pinit').checked ? 1 : 0, re })) { $('text').value = ''; $('pinit').checked = false; re = 0; $('answers').hidden = true; $('said').textContent = 'Sent to all players.'; } };

// ---- groups ----
let openG = '', gAsk = '';
const knob = (text, f, cls = 'small') => { const e = el('button', { type: 'button', class: cls, text }); e.onclick = f; return e; };
async function groups(x) {
  const r = await get('groups', x);
  if (!r) { $('gsaid').textContent = 'No answer from the server.'; return; }
  $('gsaid').textContent = x ? (r.did ? 'Done.' : 'It is no longer there.') : '';
  $('gcount').textContent = `${num(r.list.length)} groups, ${num(sum(r.list.map((g) => g.n)))} people in them, ${num(sum(r.list.map((g) => g.on)))} playing now`;
  $('groups').replaceChildren(...(r.list.length ? r.list.map((g) => {
    const box = el('details', {}, el('summary', {}, el('b', { class: 'gtag', text: g.tag }), el('span', { class: 'gname' }, el('b', { text: g.name }), el('small', { text: `${num(g.n)} people, ${num(g.on)} playing · ${num(g.wk)} parcels this week, ${num(g.xp)} in all · owner ${g.owner || 'No name'}` }))),
      ...(g.say.length ? g.say.slice().reverse().map((m) => el('div', { class: 'gsay' }, el('p', {}, el('b', { text: m.name || 'No name' }), ' ' + when(m.t), el('br'), m.text), knob('Remove', () => void groups({ do: 'hush', id: g.id, m: m.id }), 'small bad'))) : [el('p', { class: 'note', text: 'Nothing written yet.' })]),
      gAsk === g.id ? el('div', { class: 'do' }, el('span', { text: `Remove “${g.name}” with ${num(g.n)} people for good?` }), knob('Yes, remove', () => { gAsk = ''; void groups({ do: 'remove', id: g.id }); }, 'small bad'), knob('Keep it', () => { gAsk = ''; void groups(); })) : knob('Remove the whole group', () => { gAsk = g.id; void groups(); }, 'small bad'));
    box.open = openG === g.id; box.ontoggle = () => { if (box.open) openG = g.id; else if (openG === g.id) openG = ''; };
    return box;
  }) : [el('p', { class: 'note', text: 'There are no groups yet.' })]));
}

// ---- Telegram ----
const SENT = { ok: 'Sent.', empty: 'There is nothing written.', link: 'The link must begin with https://', gone: 'It did not reach them: they may have blocked the bot.', nobot: 'There is no bot yet.', nobody: 'Nobody has joined yet.', busy: 'The news before this one is still going out.' };
let total = 0, sure = false;
async function news(x) {
  const r = await get('bot', x);
  if (!r) { $('nsaid').textContent = 'No answer from the server.'; return; }
  total = r.total ?? 0;
  if (x) $('nsaid').textContent = SENT[r.did] ?? '';
  $('bstate').textContent = r.bot ? `The bot is @${r.bot}. ${num(total)} people have joined.` : r.set ? 'The bot has a key but Telegram does not answer to it yet.' : 'There is no bot yet: its key is not set on the server.';
  for (const id of ['ntest', 'nsend']) $(id).disabled = !r.bot || !total;
  const to = $('nto').value;
  $('nto').replaceChildren(...(r.fans ?? []).slice(0, 200).map((f) => el('option', { value: f.id, text: f.name + (f.user ? ` (@${f.user})` : '') }))); if (to) $('nto').value = to;
  $('nlist').replaceChildren(r.news?.length ? table(['When', 'News', 'Reached', 'Did not reach', ''], r.news.map((n) => [when(n.at), el('span', { class: 'nm', text: n.text.slice(0, 90) }), num(n.sent) + ' of ' + num(n.all), num(n.gone), n.over ? 'Finished' : 'On its way'])) : el('p', { class: 'note', text: 'Nothing sent yet.' }));
  const st = r.starts ?? [], sum = (k) => st.reduce((n, d) => n + d[k], 0);
  $('ssum').textContent = st.length ? `Since ${dayName(st[st.length - 1].day)}: ${num(sum('all'))} pressed Start, ${num(sum('game'))} of them came from the game’s link, ${num(sum('yes'))} agreed to connect. Only numbers are kept, not who they are; after a restart of the server somebody can count twice.` : 'Nobody since the counting began.';
  $('starts').replaceChildren(...(st.length ? [table(['Day', 'Pressed Start', 'From the game', 'Agreed'], st.slice(0, 31).map((d) => [dayName(d.day), num(d.all), num(d.game), num(d.yes)]))] : []));
  $('fans').replaceChildren(r.fans?.length ? table(['Name', 'Telegram', 'In the game', 'Language', 'Joined'], r.fans.map((f) => [f.name, f.user ? '@' + f.user : '–', knob(f.ref, () => { $('q').value = f.ref; $('named').checked = false; $('lv').value = ''; at = 0; location.hash = 'people'; }), f.lang, when(f.at)])) : el('p', { class: 'note', text: 'Nobody yet.' }));
  return r.did;
}
const post = (what) => ({ do: what, to: $('nto').value, text: $('ntext').value, label: $('nlabel').value, url: $('nurl').value.trim() });
$('ntest').onclick = () => void news(post('test'));
const calm = () => { sure = false; $('nsend').textContent = 'Send to everybody'; };
$('ntext').oninput = calm;
$('post').onsubmit = async (e) => {
  e.preventDefault();
  if (!sure) { sure = true; $('nsend').textContent = `Yes, send to ${num(total)} people`; return; }
  calm();
  if (await news(post('send')) === 'ok') { $('ntext').value = ''; $('nsaid').textContent = 'On its way to everybody.'; }
};
// ---- promo codes ----
const CSAID = { sum: 'How much money? A number above nothing.', most: 'For between 1 and 2,000 people.', short: 'The word needs at least 5 letters or digits.', known: 'There is such a code already.' }, STATE = { open: 'Works', used: 'Used up', late: 'Over', off: 'Stopped' };
async function codes(x) {
  const r = await get('codes', x);
  if (!r) { $('cnew').textContent = 'No answer from the server.'; return ''; }
  if (x?.do === 'make') $('cnew').textContent = r.did === 'ok' ? 'New code: ' + r.code : CSAID[r.did] ?? '';
  $('clist').replaceChildren(r.list.length ? table(['Code', 'Money', 'Used', 'By', 'State', ''], r.list.map((c) => [el('b', { class: 'code', text: c.code }), num(c.n), num(c.used.length) + ' of ' + num(c.most), el('span', { class: 'nm', text: c.used.slice(-3).map((u) => (u.name || 'No name') + ', ' + when(u.at)).join(' · ') || '–' }), STATE[c.state], c.state === 'open' || c.state === 'off' ? knob(c.state === 'off' ? 'Start again' : 'Stop', () => void codes({ do: c.state === 'off' ? 'start' : 'stop', code: c.code })) : ''])) : el('p', { class: 'note', text: 'There are no codes yet.' }));
  return r.did;
}
$('cmake').onsubmit = (e) => { e.preventDefault(); void codes({ do: 'make', n: $('cn').value.replace(/\D/g, ''), most: $('cmost').value, days: $('cdays').value, code: $('cword').value }).then((d) => { if (d === 'ok') $('cword').value = ''; }); };
if (data) for (const f of after) f();
