#!/usr/bin/env python3
"""Records everything that is said in the games with ElevenLabs (model eleven_v4).

    python3 -I tools/voice/eleven.py              # lines that have no file yet
    python3 -I tools/voice/eleven.py --all        # every line again
    python3 -I tools/voice/eleven.py KEY [KEY…]   # only these (b.1, or b for the whole scene, police-stop1-m, nm.dy);
                                                  # with --better a new take only replaces one that is understood worse
    python3 -I tools/voice/eleven.py --hear       # let a speech recogniser write down every file and list the unclear ones
    python3 -I tools/voice/eleven.py --old        # files that belong to no line any more
    add --dry to see what would be done

What is said is in src/talk/lines*.ts and lines.json, who says it and how in cast.json. A line that begins or ends with
{n} is recorded without the player's name; the names are recorded for each voice that needs them (nm.<who>.<n>.mp3).
The ElevenLabs key is read from ~/.elevenlabs/key, the one of the recogniser (Azure Speech, optional) from
~/.azure-speech/key and region. Nothing is ever printed. Needs node (22.18 or newer) and ffmpeg.
"""
import array, base64, json, math, pathlib, re, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parents[2]
HERE = ROOT / "tools/voice"
TALK = ROOT / "src/talk/voice"
RATE = 44100
KEY = (pathlib.Path.home() / ".elevenlabs/key").read_text().strip()
AZURE = pathlib.Path.home() / ".azure-speech"
CAST = json.loads((HERE / "cast.json").read_text())
TONE = {k: t for t, ks in CAST["tones"].items() for k in ks.split()}
FILL = "dumbul"  # said where the censor's beep goes, and never heard

# some computers have IPv6 addresses that lead nowhere
_all = socket.getaddrinfo
socket.getaddrinfo = lambda *a, **k: sorted(_all(*a, **k), key=lambda x: x[0] != socket.AF_INET)

TMP = pathlib.Path(tempfile.mkdtemp(prefix="voice-"))  # takes; only the best one gets into the game
spent = 0
lock = threading.Lock()


def lines():
    """key -> (who, words, tone, language, file)"""
    code = """const fs = await import('node:fs'); const d = process.argv[1]; const out = {}, twice = []; let names;
for (const f of fs.readdirSync(d).filter((f) => /^lines.*\\.ts$/.test(f))) for (const [n, v] of Object.entries(await import(d + '/' + f)))
  if (n !== 'CAST' && n !== 'NAMES' && v && typeof v === 'object') for (const [k, l] of Object.entries(v)) if (Array.isArray(l) && l.length > 3) { if (out[k]) twice.push(k); out[k] = [l[0], l[4] ?? l[1]]; }
const s = fs.readFileSync(d + '/../shared/name.ts', 'utf8'); names = eval(s.slice(s.indexOf('= [', s.indexOf('FIRST_NAMES')) + 2, s.indexOf('\\n];', s.indexOf('FIRST_NAMES')) + 2)).map((x) => x[0]);
console.log(JSON.stringify({ out, twice, names }));"""
    r = json.loads(subprocess.run(["node", "--input-type=module", "-e", code, str(ROOT / "src/talk")], capture_output=True, check=True, text=True).stdout)
    if r["twice"]:
        sys.exit("These keys are used twice: " + " ".join(r["twice"]))
    job = {k: (who, words, TONE.get(k) or (CAST["voices"][who] + [None, None])[2], "uz", TALK / f"{k}.mp3") for k, (who, words) in r["out"].items() if who in CAST["voices"]}  # whoever has no voice yet is read
    for part, p in json.loads((HERE / "lines.json").read_text()).items():
        if part == "about":
            continue
        for v in p["voices"]:
            who = "police" if part == "police" else f"{part}-{v}"
            for k, words in p["lines"].items():
                job[f"{part}-{k}-{v}"] = (who, words, p["tones"].get(k) or (CAST["voices"][who] + [None, None])[2], p.get("lang", "uz"), ROOT / p["out"] / f"{part}-{k}-{v}.mp3")
    return job, r["names"]


def ask(path, body):
    global spent
    data = json.dumps(body).encode()
    for turn in range(8):
        req = urllib.request.Request("https://api.elevenlabs.io" + path, data, {"xi-api-key": KEY, "Content-Type": "application/json", "User-Agent": "voice-lines"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                with lock:
                    spent += int(r.headers.get("character-cost") or 0)
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503):
                sys.exit(f"ElevenLabs answered HTTP {e.code}: {e.read().decode('utf-8', 'replace').replace(KEY, '(key)')[:300]}")
        except OSError:
            pass
        time.sleep(1.5 + turn * 2)
    sys.exit("ElevenLabs does not answer.")


def ff(data, *args):
    return subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", *args, "-"], input=data, capture_output=True, check=True).stdout


def samples(mp3, *af):
    return array.array("f", ff(mp3, *(["-af", ",".join(af)] if af else []), "-ar", str(RATE), "-ac", "1", "-f", "f32le"))


def spoken(who, words, tone, lang, seed, timed=False):
    v = CAST["voices"][who]
    body = {"inputs": [{"text": (f"[{tone}] " if tone else "") + words, "voice_id": v[0]}], "model_id": "eleven_v4", "language_code": lang, "settings": {"stability": 0.5}, "seed": seed}
    path = "/v1/text-to-dialogue" + ("/with-timestamps" if timed else "") + "?output_format=mp3_44100_128"
    r = ask(path, body)
    if not timed:
        return r, None
    r = json.loads(r)
    a = r["alignment"]
    return base64.b64decode(r["audio_base64"]), (a["characters"], a["character_start_times_seconds"], a["character_end_times_seconds"])


def finish(x, f, tone=None, pitch=1.0, trim=True):
    """Cuts the silence, brings the words to the same loudness as all others, and writes the file."""
    n = RATE // 20
    parts = [sum(v * v for v in x[i:i + n]) / n for i in range(0, max(1, len(x) - n), n)] or [1e-9]
    top = max(parts)
    loud = [p for p in parts if p > top * 0.004]
    level = 10 * math.log10(sum(loud) / len(loud) + 1e-12)
    want = -15.5 if tone == "shouting" else -20.5 if tone and tone.startswith("whisper") else -17.5
    cut = "silenceremove=start_periods=1:start_threshold=-48dB"
    af = ([cut, "areverse", cut, "areverse"] if trim else []) + ([f"asetrate={RATE * pitch:.0f}", f"aresample={RATE}", f"atempo={1.12 / pitch:.3f}"] if pitch != 1 else []) + [f"volume={want - level:.2f}dB", "alimiter=limit=0.89:level=false", "afade=t=in:d=0.006"]
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "pipe:0", "-af", ",".join(af), "-ar", str(RATE), "-b:a", "64k", "-write_xing", "0", str(f)], input=x.tobytes(), check=True)


def beeped(x, words, times):
    """What television puts over a word nobody should hear."""
    text = "".join(times[0])
    for m in re.finditer(FILL, text):
        a, b = int((times[1][m.start()] - 0.02) * RATE), int((times[2][m.end() - 1] + 0.03) * RATE)
        for i in range(a, min(b, len(x))):
            edge = min(1, (i - a) / 150, (b - i) / 150)
            x[i] = 0.11 * edge * math.sin(2 * math.pi * 1000 * (i - a) / RATE)
    return x


plain = lambda s: re.sub(r"[^a-zа-яё0-9]", "", re.sub(r"[‘’ʻ'`]", "", s.lower()))


def like(a, b):
    a, b = plain(a), plain(b)
    if not a or not b:
        return 0.0
    p = list(range(len(b) + 1))
    for i, c in enumerate(a, 1):
        q = [i]
        for j, d in enumerate(b, 1):
            q.append(min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (c != d)))
        p = q
    return 1 - p[-1] / max(len(a), len(b))


NUM = {"1": "bir", "2": "ikki", "3": "uch", "4": "tort", "5": "besh", "6": "olti", "7": "yetti", "8": "sakkiz", "9": "toqqiz", "10": "on", "15": "on besh", "20": "yigirma", "25": "yigirma besh", "30": "ottiz", "40": "qirq", "100": "yuz", "120": "yuz yigirma", "130": "yuz ottiz"}


def heard(f, lang):
    if not (AZURE / "key").exists():
        return None
    k, region = ((AZURE / n).read_text().strip() for n in ("key", "region"))
    wav = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-ar", "16000", "-ac", "1", "-f", "wav", "-"], capture_output=True, check=True).stdout
    for turn in range(6):
        try:
            q = urllib.request.Request(f"https://{region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language={'ru-RU' if lang == 'ru' else 'uz-UZ'}&format=simple", wav, {"Ocp-Apim-Subscription-Key": k, "Accept": "application/json", "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000"})
            t = json.load(urllib.request.urlopen(q, timeout=40)).get("DisplayText", "")
            return re.sub(r"\d+", lambda m: NUM.get(m.group(), m.group()), t) if lang == "uz" else t
        except OSError:
            time.sleep(1 + turn * 1.5)
    return ""


def split(words):
    """(the name with what belongs to it, the rest)"""
    if words.startswith("{n}"):
        m = re.match(r"\{n\}[^,.!?]*[,.!?]", words)
        return m.group(), words[m.end():].strip()
    return ("{n}.", words.replace("{n}", "").strip()) if "{n}" in words else (None, words)


def record(job, tries=3):
    """The best of a few takes: as soon as one is understood it is kept."""
    k, (who, words, tone, lang, f) = job
    v, best = CAST["voices"][who], None
    seed = int(time.time()) % 90000 if "--better" in sys.argv else 11
    name, rest = split(words)
    tail = bool(name) and words.endswith("{n}")
    text = rest.replace("[beep]", FILL).replace("Fargo’dan", "Fargodan")
    say = re.sub(r"\s*\[beep\]", "", rest)
    for turn in range(tries):
        timed = FILL in text or tail
        mp3, times = spoken(who, text + (" Aziz." if tail else ""), tone, lang, seed + turn * 7, timed)
        x = samples(mp3)
        if tail:
            x = x[:int(times[1]["".join(times[0]).rindex("Aziz")] * RATE)]
        elif timed:
            x = beeped(x, text, times)
        tmp = TMP / f"{k}.{turn}.mp3"
        finish(x, tmp, tone, v[3] if len(v) > 3 else 1.0)
        got = heard(tmp, lang)
        sec = len(x) / RATE
        mark = 1.0 if got is None else like(say, got)
        # somebody who laughs for ten seconds has forgotten his words
        if sec > 2.2 + len(say) * 0.16:
            mark -= 0.3
        if best is None or mark > best[0]:
            if best:
                best[1].unlink()
            best = (mark, tmp, got, sec)
        else:
            tmp.unlink()
        if mark >= (0.8 if len(say) > 14 else 0.6):
            break
    if "--better" in sys.argv and f.exists():
        was = like(say, heard(f, lang) or "")
        if was >= best[0]:
            best[1].unlink()
            return k, was, say, "(the old one stays)", best[3], turn + 1
    shutil.move(best[1], f)
    return k, best[0], say, best[2], best[3], turn + 1


def record_names(who, form, names, want):
    """All names in one go, each in a sentence of its own, cut out of it afterwards."""
    tail = form == "{n}."
    said, spots = "", []
    for n in names:
        s = f"Ismim {n}. " if tail else form.replace("{n}", n) + " yaxshimisiz? "
        a = len(said) + (6 if tail else 0)
        spots.append((a, a + len(n if tail else form.replace("{n}", n))))
        said += s
    mp3, (chars, start, end) = spoken(who, said.strip(), "politely" if tail else (CAST["voices"][who] + [None, None])[2], "uz", 5, True)
    x, text = samples(mp3), "".join(chars)
    shift = text.index(said[:12])
    for i, (a, b) in enumerate(spots):
        if i not in want:
            continue
        a0, b0 = start[shift + a], end[shift + b - 1]
        nxt = start[shift + b + 1] if shift + b + 1 < len(start) else b0 + 0.3
        finish(x[max(0, int((a0 - 0.015) * RATE)):int(min(nxt - 0.01, b0 + 0.12) * RATE)], TALK / f"nm.{who}.{i}.mp3", None)
    return who


def main():
    opt = {a for a in sys.argv[1:] if a.startswith("--")}
    keys = [a for a in sys.argv[1:] if not a.startswith("--")]
    job, names = lines()
    need = {}
    for k, (who, words, *_) in job.items():
        name, _r = split(words)
        if name and need.setdefault(who, name) != name:
            sys.exit(f"{k}: {who} says the name as {name!r} here and as {need[who]!r} elsewhere")
    clips = {f"nm.{who}.{i}" for who in need for i in range(len(names))}
    if "--old" in opt:
        good = {j[4] for j in job.values()} | {TALK / f"{c}.mp3" for c in clips}
        for d in (TALK, ROOT / "src/courier/voice", ROOT / "src/depo/voice"):
            for f in sorted(d.glob("*.mp3")):
                if f not in good and not f.name.startswith("song."):
                    print(f.relative_to(ROOT))
        return
    pick = lambda k: any(k == q or k.startswith(q + ".") or k.startswith(q + "-") for q in keys) if keys else True
    todo = [(k, j) for k, j in job.items() if pick(k) and ("--all" in opt or keys or "--hear" in opt or not j[4].exists())]
    if "--hear" in opt:
        todo = [t for t in todo if t[1][4].exists()]
        with ThreadPoolExecutor(8) as p:
            for (k, j), got in zip(todo, p.map(lambda t: heard(t[1][4], t[1][3]), todo)):
                say = re.sub(r"\s*\[beep\]", "", split(j[1])[1])
                m = like(say, got or "")
                if m < 0.7:
                    print(f"{m:.2f} {k} {j[0]}: {say}  ->  {got}")
        return
    some = {}
    for c in sorted(clips):
        _nm, who, i = c.split(".")
        if (pick(c) if keys else "--all" in opt or not (TALK / f"{c}.mp3").exists()):
            some.setdefault(who, set()).add(int(i))
    print(f"{len(todo)} lines, {sum(len(j[1]) for _, j in todo)} characters; names for {len(some)} voices")
    if "--dry" in opt:
        return
    began = time.time()
    with ThreadPoolExecutor(3) as p:
        for who in p.map(lambda w: record_names(w, need[w], names, some[w]), some):
            print("names:", who, flush=True)
        for n, (k, mark, say, got, sec, turns) in enumerate(p.map(record, todo), 1):
            if mark < 0.7:
                print(f"{mark:.2f} {k} ({turns} takes): {say}  ->  {got}", flush=True)
            if n % 50 == 0:
                print(f"{n} of {len(todo)}, {spent} credits, {time.time() - began:.0f} s", flush=True)
    print(f"done: {spent} credits, {time.time() - began:.0f} s")


if __name__ == "__main__":
    main()
