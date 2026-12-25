#!/usr/bin/env python3
"""Records the spoken scenes of src/talk/lines.ts with Azure Speech, each character with a voice of its own.

    python3 -I tools/voice/talk.py              # lines that have no file yet
    python3 -I tools/voice/talk.py --all        # every line again
    python3 -I tools/voice/talk.py KEY [KEY…]   # only these lines (b.1, or b for the whole scene)
    python3 -I tools/voice/talk.py --hear       # let Azure write down every recording and list the unclear ones

The key and region are read from ~/.azure-speech/key and ~/.azure-speech/region and are never printed.
Needs node (22.18 or newer) and ffmpeg.
"""
import difflib, http.client, json, math, pathlib, re, struct, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from xml.sax.saxutils import escape

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "src/talk/voice"
CONF = pathlib.Path.home() / ".azure-speech"
KEY, REGION = ((CONF / n).read_text().strip() for n in ("key", "region"))


def post(host, path, body, headers):
    for turn in range(10):
        req = urllib.request.Request(f"https://{REGION}.{host}.speech.microsoft.com/{path}", data=body, headers={"Ocp-Apim-Subscription-Key": KEY, "User-Agent": "voice-lines", **headers})
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429:
                sys.exit(f"Azure answered HTTP {e.code} {e.reason}")
            time.sleep(2 + turn * 2)
        except (http.client.HTTPException, OSError):
            time.sleep(1 + turn)
    sys.exit("Azure does not answer.")


def spoken(who, words):
    """One piece of speech as raw 24 kHz samples, the silence at both ends cut off."""
    v = CAST[who]
    tone = f'rate="{v.get("rate", 0):+d}%" pitch="{v.get("pitch", 0):+d}%"'
    ssml = f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="uz-UZ"><voice name="{v["voice"]}"><lang xml:lang="uz-UZ"><prosody {tone}>{escape(words)}</prosody></lang></voice></speak>'
    wav = post("tts", "cognitiveservices/v1", ssml.encode(), {"Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "riff-24khz-16bit-mono-pcm"})
    cut = "silenceremove=start_periods=1:start_threshold=-45dB"
    return subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-af", f"{cut},areverse,{cut},areverse,loudnorm=I=-16:TP=-1.5", "-ar", "24000", "-ac", "1", "-f", "s16le", "-"], input=wav, capture_output=True, check=True).stdout


def beep(sec=0.5):
    """What television puts over a word nobody should hear."""
    n = int(24000 * sec)
    edge = lambda i: min(1, i / 120, (n - i) / 120)
    return struct.pack(f"<{n}h", *(int(5200 * edge(i) * math.sin(2 * math.pi * 1000 * i / 24000)) for i in range(n)))


def record(job):
    name, who, words = job
    parts = [w.strip() for w in words.split("[beep]")]
    pcm = beep().join(spoken(who, w) if re.search(r"\w", w) else b"" for w in parts)
    f = OUT / f"{name}.mp3"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", "pipe:0", "-b:a", "40k", str(f)], input=pcm, check=True)
    return f.stat().st_size


def plain(s):
    return re.sub(r"[^a-z ]", "", re.sub(r"[‘’ʻ']", "", s.lower()))


def hear(job):
    name, _, words = job
    f = OUT / f"{name}.mp3"
    if not f.exists():
        return 0, name, words, "(no file)"
    wav = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-ar", "16000", "-ac", "1", "-f", "wav", "-"], capture_output=True, check=True).stdout
    r = json.loads(post("stt", "speech/recognition/conversation/cognitiveservices/v1?language=uz-UZ&format=simple", wav, {"Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000", "Accept": "application/json"}))
    t = r.get("DisplayText", "")
    return difflib.SequenceMatcher(None, plain(words).replace(" ", ""), plain(t).replace(" ", "")).ratio(), name, words, t


data = json.loads(subprocess.run(["node", "-e", f"import({json.dumps(str(ROOT / 'src/talk/lines.ts'))}).then(m => console.log(JSON.stringify([m.CAST, m.LINES])))"], capture_output=True, check=True, text=True).stdout)
CAST = data[0]
jobs = [(k, v[0], v[4] if len(v) > 4 else v[1]) for k, v in data[1].items()]
OUT.mkdir(parents=True, exist_ok=True)
only = [a for a in sys.argv[1:] if not a.startswith("-")]
if only:
    jobs = [j for j in jobs if any(j[0] == a or j[0].startswith(a + ".") for a in only)]
if "--hear" in sys.argv:
    with ThreadPoolExecutor(12) as pool:
        for k, name, words, t in sorted(pool.map(hear, jobs)):
            if k < 0.86:
                print(f"{k:.2f} {name:8} {words}\n              {t}")
else:
    if not only and "--all" not in sys.argv:
        jobs = [j for j in jobs if not (OUT / f"{j[0]}.mp3").exists()]
    with ThreadPoolExecutor(10) as pool:
        size = sum(pool.map(record, jobs))
    (OUT / "COMMERCIAL-OK").write_text("Every file here was recorded with Azure Speech (tools/voice/talk.py).\n")
    print(f"{len(jobs)} recorded, {sum(len(j[2]) for j in jobs)} characters, {size / 1e6:.1f} MB")
