#!/usr/bin/env python3
"""Turns the raw OpenStreetMap download into the small file the game loads.

    python3 -I tools/map/build.py CITY   reads tools/map/raw/CITY.json, writes src/courier/data/CITY.json

Metres, x east and z south, 0,0 at the point named in CITIES. Outlines are written as their first point and then
the steps from point to point, in tenths of a metre. Data (c) OpenStreetMap contributors, ODbL.
"""
import collections, heapq, json, math, os, re, sys

# where 0,0 is; the edges x0, x1, z0, z1 in metres; the smallest house worth drawing, near the middle and farther out
CITIES = {
    # the Amir Temur statue; from the Chorsu bazaar to the railway station
    'toshkent': (41.3113, 69.2797, -4000, 2100, -2450, 2380, 45, 110),
    # the Registan; from the university boulevard to Shohi Zinda and the Siyob bazaar
    'samarqand': (39.6547, 66.9758, -2250, 1750, -1750, 1500, 55, 95),
    # the Kalyan minaret; from the Samanid park to the Kukaldosh and on into the new town
    'buxoro': (39.7758, 64.4150, -2100, 2100, -1700, 1900, 55, 95),
    # the Bobur park
    'namangan': (40.9983, 71.6726, -2000, 2000, -1700, 1700, 95, 190),
    # the Bobur square and the Juma mosque
    'andijon': (40.7821, 72.3442, -2000, 2000, -1700, 1700, 90, 180),
    # the fortress of the Russian town, where all its streets meet
    'fargona': (40.3842, 71.7843, -2000, 2000, -1700, 1700, 60, 110),
}
CITY = sys.argv[1] if len(sys.argv) > 1 else 'toshkent'

HERE = os.path.dirname(os.path.abspath(__file__))
E = json.load(open(os.path.join(HERE, 'raw/' + CITY + '.json')))['elements']
LAT0, LON0, X0, X1, Z0, Z1, LEAST, LEAST_FAR = CITIES[CITY]
KX, KY = math.cos(math.radians(LAT0)) * 111320, 110540
LANE = 3.4
SIDE = 3.0

node = {e['id']: ((e['lon'] - LON0) * KX, (LAT0 - e['lat']) * KY) for e in E if e['type'] == 'node' and 'lon' in e}
ntag = {e['id']: e['tags'] for e in E if e['type'] == 'node' and e.get('tags')}   # the download lists nodes twice, once without tags
ways = list({e['id']: e for e in sorted((e for e in E if e['type'] == 'way' and e.get('nodes')), key=lambda e: bool(e.get('tags')))}.values())
wayById = {w['id']: w for w in ways}

CLS = {'trunk': 0, 'primary': 0, 'secondary': 1, 'tertiary': 2, 'unclassified': 2, 'residential': 3, 'living_street': 3,
       'trunk_link': 2, 'primary_link': 2, 'secondary_link': 2, 'tertiary_link': 2}
LANES1 = {0: 3, 1: 2, 2: 1, 3: 1}   # one-way
LANES2 = {0: 2, 1: 1, 2: 1, 3: 1}   # each way

def dist(a, b): return math.hypot(a[0] - b[0], a[1] - b[1])
def plen(p): return sum(dist(a, b) for a, b in zip(p, p[1:]))

def simplify(p, tol):
    if len(p) < 3: return p
    a, b = p[0], p[-1]; L = dist(a, b); best, k = -1, 0
    for i in range(1, len(p) - 1):
        q = p[i]
        d = dist(a, q) if L < 1e-6 else abs((b[0]-a[0])*(a[1]-q[1]) - (a[0]-q[0])*(b[1]-a[1])) / L
        if d > best: best, k = d, i
    return [a, b] if best <= tol else simplify(p[:k+1], tol)[:-1] + simplify(p[k:], tol)

FIX = {'Srkver': 'Amir Temur xiyoboni', 'Алайская улица': 'Oloy ko‘chasi'}
CYR = dict(zip('абвгдеёжзийклмнопрстуфхцчшъыьэюяўқғҳ', ['a','b','v','g','d','e','yo','j','z','i','y','k','l','m','n','o','p','r','s','t','u','f','x','s','ch','sh','','i','','e','yu','ya','o‘','q','g‘','h']))
def street(t):
    n = t.get('name:uz') or t.get('name') or ''
    n = FIX.get(n, n)
    n = re.sub(r"[ʻʼ'’`]", '‘', n)
    if re.search('[а-яА-Я]', n):
        m = re.sub(r'\s*(улица|проспект|проезд|переулок|тупик)\s*', '', n)
        m = ''.join((CYR.get(c.lower(), c).capitalize() if c.isupper() else CYR.get(c, c)) for c in m).strip()
        n = m + ' ko‘chasi' if m else ''
    return n.strip()

# ---- drivable ways -> edges between junction nodes --------------------------------------------------
roads = [w for w in ways if w.get('tags', {}).get('highway') in CLS and w['tags'].get('area') != 'yes' and w['tags'].get('access') not in ('private', 'no')]
use = collections.Counter()
for w in roads:
    for i, n in enumerate(w['nodes']):
        use[n] += 1 if i in (0, len(w['nodes']) - 1) else 2
edges = []
for w in roads:
    t = w['tags']; c = CLS[t['highway']]
    one = t.get('oneway') in ('yes', '-1', '1') or t.get('junction') in ('roundabout', 'circular') or t['highway'].endswith('_link')
    ns = [n for n in w['nodes'] if n in node]
    if t.get('oneway') == '-1': ns.reverse()
    try: total = int(re.findall(r'\d+', t.get('lanes', ''))[0])
    except IndexError: total = 0
    if one: lf, lb = min(4, total or LANES1[c]), 0
    else:
        half = max(1, min(3, (total + 1) // 2)) if total else LANES2[c]
        lf = lb = half
    cur = [ns[0]]
    for n in ns[1:]:
        cur.append(n)
        if use[n] > 2 or n == ns[-1]:
            edges.append({'a': cur[0], 'b': cur[-1], 'p': [node[k] for k in cur], 'c': c, 'f': lf, 'r': lb, 'n': street(t)})
            cur = [n]
inside = lambda q: X0 <= q[0] <= X1 and Z0 <= q[1] <= Z1
edges = [e for e in edges if inside(e['p'][0]) or inside(e['p'][-1])]
edges = [e for e in edges if not (e['a'] == e['b'] and plen(e['p']) < 60)]

def merge_through(edges):
    """Join two edges that meet at a node nobody else uses, when they are the same kind of road."""
    while True:
        at = collections.defaultdict(list)
        for e in edges: at[e['a']].append(e); at[e['b']].append(e)
        hit = None
        for n, l in at.items():
            if len(l) != 2 or l[0] is l[1]: continue
            u, v = l
            if u['f'] != v['f'] or u['r'] != v['r'] or (u['n'] and v['n'] and u['n'] != v['n']): continue
            if u['b'] != n and u['r'] == 0: u, v = v, u
            if u['r'] == 0 and not (u['b'] == n and v['a'] == n): continue
            if u['b'] != n: u['p'].reverse(); u['a'], u['b'] = u['b'], u['a']
            if v['a'] != n: v['p'].reverse(); v['a'], v['b'] = v['b'], v['a']
            if u['a'] == v['b']: continue
            hit = (u, v); break
        if not hit: return edges
        u, v = hit
        u['p'] = u['p'] + v['p'][1:]; u['b'] = v['b']; u['n'] = u['n'] or v['n']; u['c'] = min(u['c'], v['c'])
        edges = [e for e in edges if e is not v]
edges = merge_through(edges)

# ---- junction clusters: a crossing of two dual carriageways is one crossing ---------------------------
sigs = [node[i] for i, t in ntag.items() if t.get('highway') == 'traffic_signals' and i in node]
par = {}
def find(x):
    par.setdefault(x, x)
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
members = collections.defaultdict(list)
for e in edges:
    for n in (e['a'], e['b']):
        if find(n) == n and not members[n]: members[n] = [n]
def span(ms): return max((dist(node[a], node[b]) for a in ms for b in ms), default=0)
for e in sorted(edges, key=lambda e: plen(e['p'])):
    L = plen(e['p']); a, b = find(e['a']), find(e['b'])
    if a == b: continue
    # after the first pass, stubs too short to queue on join their neighbours even in a wide crossing
    if L < (34 if e['c'] <= 1 else 16) and span(members[a] + members[b]) < 62 or L < 24 and span(members[a] + members[b]) < 84:
        par[b] = a; members[a] += members.pop(b)
edges = [e for e in edges if not (find(e['a']) == find(e['b']) and plen(e['p']) < 110)]

# leave out the little dead ends; keep big roads that run off the map
while True:
    deg = collections.Counter()
    for e in edges: deg[find(e['a'])] += 1; deg[find(e['b'])] += 1
    keep = [e for e in edges if min(deg[find(e['a'])], deg[find(e['b'])]) > 1 or (e['c'] <= 1 and plen(e['p']) > 60)]
    if len(keep) == len(edges): break
    edges = keep
edges = merge_through(edges)

# strongly connected core: everywhere the game may send the player
def core():
    out, inn = collections.defaultdict(set), collections.defaultdict(set)
    for e in edges:
        a, b = find(e['a']), find(e['b'])
        out[a].add(b); inn[b].add(a)
        if e['r']: out[b].add(a); inn[a].add(b)
    def reach(g, s):
        seen, st = {s}, [s]
        while st:
            for v in g[st.pop()]:
                if v not in seen: seen.add(v); st.append(v)
        return seen
    best = set()
    for s in list(out):
        if s in best: continue
        c = reach(out, s) & reach(inn, s)
        if len(c) > len(best): best = c
    return best
C = core()
edges = [e for e in edges if find(e['a']) in C or find(e['b']) in C]

# ---- widths, trims and the outline of every junction ---------------------------------------------------
def half(e): return (e['f'] + e['r']) * LANE / 2 + 0.35
ends = collections.defaultdict(list)
for e in edges:
    e['p'] = simplify(e['p'], 0.5)
    ends[find(e['a'])].append((e, 0)); ends[find(e['b'])].append((e, 1))

def cut(p, d):
    """The polyline without its first d metres."""
    p = list(p)
    while len(p) > 1 and d > 0:
        L = dist(p[0], p[1])
        if L > d:
            k = d / L; p[0] = (p[0][0] + (p[1][0]-p[0][0])*k, p[0][1] + (p[1][1]-p[0][1])*k); return p
        d -= L; p.pop(0)
    return p
def ddir(p):
    q = cut(p, 0); a = q[0]
    for b in q[1:]:
        if dist(a, b) > 6 or b is q[-1]:
            L = dist(a, b) or 1; return ((b[0]-a[0])/L, (b[1]-a[1])/L)

def seg_d(p, a, b):
    vx, vz = b[0]-a[0], b[1]-a[1]; L2 = vx*vx + vz*vz
    k = 0 if L2 == 0 else max(0, min(1, ((p[0]-a[0])*vx + (p[1]-a[1])*vz)/L2))
    return math.hypot(p[0]-a[0]-vx*k, p[1]-a[1]-vz*k)
def line_d(p, pl): return min(seg_d(p, a, b) for a, b in zip(pl, pl[1:]))

for e in edges: e['t'] = [0.0, 0.0]
for j, l in ends.items():
    if len(l) < 2: continue
    lines = [(e, s, e['p'] if s == 0 else e['p'][::-1]) for e, s in l]
    for e, s, p in lines:
        L = plen(p); step = 1.0; d = 0.0; lim = min(46.0, L * 0.42)
        while d < lim:
            q = cut(p, d)
            if len(q) < 2: break
            u = ddir(q); h = half(e)
            corners = [(q[0][0] + u[1]*h*k, q[0][1] - u[0]*h*k) for k in (-1, 0, 1)]
            clear = True
            for e2, s2, p2 in lines:
                if e2 is e: continue
                u2 = ddir(p2)
                if u[0]*u2[0] + u[1]*u2[1] > 0.93:      # the other carriageway of the same road
                    if d < 1 and dist(p[0], p2[0]) < 4: clear = clear and True
                    continue
                if min(line_d(c, p2) for c in corners) < half(e2) + 1.5: clear = False; break
            if clear: break
            d += step
        e['t'][s] = d + (2.0 if len(l) > 2 else 0.0)
for e in edges:
    L = plen(e['p']); a, b = e['t']
    if a + b > L - 8:
        k = max(0.0, (L - 8) / (a + b)) if a + b > 0 else 0; e['t'] = [a*k, b*k]
    e['q'] = cut(cut(e['p'], e['t'][0])[::-1], e['t'][1])[::-1]
edges = [e for e in edges if len(e['q']) > 1 and plen(e['q']) > 5]

def hull(ps):
    ps = sorted(set((round(x, 1), round(y, 1)) for x, y in ps))
    if len(ps) < 3: return ps
    def h(it):
        o = []
        for p in it:
            while len(o) > 1 and (o[-1][0]-o[-2][0])*(p[1]-o[-2][1]) - (o[-1][1]-o[-2][1])*(p[0]-o[-2][0]) <= 0: o.pop()
            o.append(p)
        return o[:-1]
    return h(ps) + h(ps[::-1])

ids = {}; J = []
for e in edges:
    for k in ('a', 'b'):
        r = find(e[k])
        if r not in ids: ids[r] = len(J); J.append({'cor': [], 'app': 0, 'core': r in C})
        i = ids[r]; p = e['q'] if k == 'a' else e['q'][::-1]; u = ddir(p); h = half(e)
        J[i]['app'] += 1
        J[i]['cor'] += [(p[0][0] + u[1]*h, p[0][1] - u[0]*h), (p[0][0] - u[1]*h, p[0][1] + u[0]*h)]
        e['j' + k] = i
for j in J:
    j['h'] = hull(j['cor'])
    j['x'] = sum(p[0] for p in j['h'])/len(j['h']); j['z'] = sum(p[1] for p in j['h'])/len(j['h'])
    r = max(dist((j['x'], j['z']), p) for p in j['h'])
    j['s'] = int(j['app'] > 2 and any(dist((j['x'], j['z']), s) < max(r + 12, 22) for s in sigs))

# is there room for a pavement on each side, or is that the strip between two carriageways?
grid = collections.defaultdict(list)
def cells(a, b, pad):
    for gx in range(int((min(a[0], b[0])-pad)//40), int((max(a[0], b[0])+pad)//40)+1):
        for gz in range(int((min(a[1], b[1])-pad)//40), int((max(a[1], b[1])+pad)//40)+1): yield gx, gz
for i, e in enumerate(edges):
    for a, b in zip(e['q'], e['q'][1:]):
        for g in cells(a, b, 30): grid[g].append((i, a, b))
def at(p, s):
    for a, b in zip(p, p[1:]):
        L = dist(a, b)
        if s <= L and L > 0: return (a[0]+(b[0]-a[0])*s/L, a[1]+(b[1]-a[1])*s/L), ((b[0]-a[0])/L, (b[1]-a[1])/L)
        s -= L
    L = dist(p[-2], p[-1]) or 1
    return p[-1], ((p[-1][0]-p[-2][0])/L, (p[-1][1]-p[-2][1])/L)
for i, e in enumerate(edges):
    L = plen(e['q']); e['side'] = []
    for sgn in (1, -1):            # 1 = right of a->b, -1 = left
        bad = n = 0; s = min(4, L/2)
        while s < L:
            (x, z), u = at(e['q'], s); o = half(e) + 5.0
            c = (x - u[1]*o*sgn, z + u[0]*o*sgn); n += 1
            if any(k != i and seg_d(c, a, b) < half(edges[k]) + 4.5 for k, a, b in grid[(int(c[0]//40), int(c[1]//40))]): bad += 1
            s += 8
        e['side'].append(int(bad < n * 0.4))

# ---- buildings -----------------------------------------------------------------------------------------
def area(p): return sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(p, p[1:]+p[:1]))/2
def ring(w): 
    p = [node[n] for n in w['nodes'] if n in node]
    return p[:-1] if len(p) > 1 and p[0] == p[-1] else p
def inpoly(x, z, p):
    r = False
    for (ax, az), (bx, bz) in zip(p, p[1:]+p[:1]):
        if (az > z) != (bz > z) and x < (bx-ax)*(z-az)/(bz-az)+ax: r = not r
    return r
src = [(w.get('tags', {}), ring(w)) for w in ways if 'building' in w.get('tags', {})]
for r in E:
    if r['type'] == 'relation' and 'building' in r.get('tags', {}):
        for m in r['members']:
            if m['type'] == 'way' and m.get('role') == 'outer' and m['ref'] in wayById: src.append((r['tags'], ring(wayById[m['ref']])))
B = []; dropped = 0
for t, p in src:
    if len(p) < 3: continue
    p = simplify(p + [p[0]], 0.45)[:-1]
    if len(p) < 3: continue
    A = area(p)
    if A < 0: p.reverse(); A = -A
    cx, cz = sum(q[0] for q in p)/len(p), sum(q[1] for q in p)/len(p)
    if A < (LEAST if abs(cx) < 1500 and abs(cz) < 1200 else LEAST_FAR): continue
    if not (X0-60 < cx < X1+60 and Z0-60 < cz < Z1+60): continue
    # anything standing in a road is an archway or a mapping slip: the road wins
    clash = False
    for a, b in zip(p, p[1:]+p[:1]):
        n = max(1, int(dist(a, b)//4))
        for k in range(n):
            q = (a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n)
            for i, c, d in grid[(int(q[0]//40), int(q[1]//40))]:
                if seg_d(q, c, d) < half(edges[i]) + 1.0: clash = True; break
            if clash: break
        if clash: break
    if clash: dropped += 1; continue
    try: lv = float(re.findall(r'[\d.]+', t.get('building:levels', ''))[0])
    except IndexError: lv = 0
    kind = t['building']
    if not lv: lv = 1 if A < 260 or kind in ('house', 'garage', 'garages', 'kiosk', 'shed') else 4 if kind in ('apartments', 'residential') else 2 if A < 700 else 3
    nm = t.get('name:uz') or t.get('name:en') or t.get('name') or ''
    B.append({'p': p, 'l': lv, 'k': kind, 'n': nm, 'a': A, 'w': 'tourism' in t or t.get('amenity') == 'theatre'})

# ---- parks, water, squares --------------------------------------------------------------------------------
ar = []
for w in ways:
    t = w.get('tags', {}); p = ring(w)
    k = 'g' if t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('grass', 'forest', 'recreation_ground') or t.get('natural') == 'wood' else 'w' if t.get('natural') == 'water' or t.get('amenity') == 'fountain' else 'p' if t.get('place') == 'square' or (t.get('highway') == 'pedestrian' and (t.get('area') == 'yes' or w['nodes'][0] == w['nodes'][-1])) else 's' if t.get('leisure') in ('pitch', 'playground', 'stadium') else ''
    if not k or len(p) < 3 or w['nodes'][0] != w['nodes'][-1]: continue
    p = simplify(p + [p[0]], 1.0)[:-1]
    if len(p) < 3 or abs(area(p)) < (20 if k == 'w' else 150): continue
    if not any(X0-150 < q[0] < X1+150 and Z0-150 < q[1] < Z1+150 for q in p): continue
    ar.append([k, p])
river = [simplify([node[n] for n in w['nodes'] if n in node], 1.0) for w in ways if w.get('tags', {}).get('waterway') in ('river', 'canal') and w['tags'].get('tunnel') is None]
metro = [node[i] for i, t in ntag.items() if t.get('railway') == 'subway_entrance' and i in node]
stops = [node[i] for i, t in ntag.items() if t.get('highway') == 'bus_stop' and i in node]
charge = [node[i] for i, t in ntag.items() if t.get('amenity') == 'charging_station' and i in node]

names = ['']
def nid(n):
    if n not in names: names.append(n)
    return names.index(n)
def fl(p, k=10):
    o, was = [], (0, 0)
    for q in p:
        c = (round(q[0]*k), round(q[1]*k)); o += [c[0] - was[0], c[1] - was[1]]; was = c
    return o
out = {
    'credit': '© OpenStreetMap contributors', 'lane': LANE, 'bounds': [X0, X1, Z0, Z1],
    'nodes': [[round(j['x'], 1), round(j['z'], 1), j['s'], int(j['core']), fl(j['h'])] for j in J],
    'edges': [[e['ja'], e['jb'], e['f'], e['r'], e['c'], nid(e['n']), e['side'][0], e['side'][1], fl(e['q'])] for e in edges],
    'buildings': [[round(b['l'], 1), b['k'], b['n'] if b['w'] or b['a'] > 1500 else '', fl(b['p'])] for b in B],
    'areas': [[k, fl(p)] for k, p in ar], 'rivers': [fl(p) for p in river],
    'metro': fl(metro), 'stops': fl(stops), 'chargers': fl(charge),
}
out['names'] = names
path = os.path.join(HERE, '../../src/courier/data', CITY + '.json')
json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f"junctions {len(J)} (lights {sum(j['s'] for j in J)}, core {sum(j['core'] for j in J)})  edges {len(edges)}  km {sum(plen(e['q']) for e in edges)/1000:.1f}  one-way {sum(e['r']==0 for e in edges)}")
print(f"buildings {len(B)} (dropped {dropped} standing in a road)  areas {len(ar)}  file {os.path.getsize(path)//1024} kB")
print('unnamed edges', sum(not e['n'] for e in edges), ' short edges <15 m', sum(plen(e['q']) < 15 for e in edges), ' max trim', max(max(e['t']) for e in edges))
print('largest junctions', sorted(((round(max(dist((j['x'],j['z']),p) for p in j['h'])), j['app'], round(j['x']), round(j['z'])) for j in J), reverse=True)[:6])
