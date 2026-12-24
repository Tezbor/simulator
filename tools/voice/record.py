#!/usr/bin/env python3
"""Records the Uzbek and Russian voice lines with Azure Speech and saves them as small mp3 files.

    python3 -I tools/voice/record.py            # lines that have no file yet
    python3 -I tools/voice/record.py --all      # every line again
    python3 -I tools/voice/record.py --check    # only test the key and the voices, record nothing
    python3 -I tools/voice/record.py --say DIR  # the narrator of the demo videos, into DIR/say

Nothing is put in place until every line is recorded. After --all each voice folder gets a file named
COMMERCIAL-OK: its recordings may be used in the released game.

The key and region are read from ~/.azure-speech/key and ~/.azure-speech/region. They are never
printed or stored in the repository. Needs ffmpeg.
"""
import http.client, json, pathlib, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from xml.sax.saxutils import escape

ROOT = pathlib.Path(__file__).resolve().parents[2]
CONF = pathlib.Path.home() / ".azure-speech"


def conf(name):
    f = CONF / name
    if not f.is_file() or not f.read_text().strip():
        sys.exit(f"Missing {f}")
    return f.read_text().strip()


def post(url, key, body=b"", headers=None, method="POST"):
    for turn in range(12):
        req = urllib.request.Request(url, data=body if method == "POST" else None, method=method, headers={"Ocp-Apim-Subscription-Key": key, "User-Agent": "voice-lines", **(headers or {})})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 429 and turn < 11:  # the free tier allows a few requests a minute
                wait = e.headers.get("Retry-After") or ""
                time.sleep(int(wait) if wait.isdigit() else 10)
                continue
            sys.exit(f"Azure answered HTTP {e.code} {e.reason}. 401 means a wrong key or region.")
        except (http.client.HTTPException, ConnectionError, TimeoutError):  # the answer was cut off
            if turn == 11:
                sys.exit("The connection to Azure keeps breaking off.")
            time.sleep(2)
        except urllib.error.URLError as e:
            sys.exit(f"Could not reach Azure: {e.reason}. Check the region.")


def main():
    key, region = conf("key"), conf("region")
    if not region.isalnum():
        sys.exit("The region must look like westeurope")
    parts = json.loads((ROOT / "tools/voice/lines.json").read_text())
    if "--check" in sys.argv:
        have = {v["ShortName"] for v in json.loads(post(f"https://{region}.tts.speech.microsoft.com/cognitiveservices/voices/list", key, method="GET"))}
        missing = {v for part in parts.values() for v in part["voices"].values()} - have
        if missing:
            sys.exit("This region does not have: " + ", ".join(sorted(missing)))
        print("The key works and the region has every voice.")
        return
    jobs, say = [], "--say" in sys.argv
    if say:
        to = pathlib.Path(sys.argv[sys.argv.index("--say") + 1]) / "say"
        to.mkdir(parents=True, exist_ok=True)
        for name, text in re.findall(r"^  ([kd]\d): '(.+)',$", (ROOT / "tools/video/scenes.mjs").read_text(), re.M):
            jobs.append((to / f"{name}.mp3", "uz-UZ-MadinaNeural", {"text": text}))
        parts = {}
    for who, part in parts.items():
        for name, line in part["lines"].items():
            for sex, voice in part["voices"].items():
                f = ROOT / part.get("out", "src/courier/voice") / f"{who}-{name}-{sex}.mp3"
                if "--all" in sys.argv or not f.exists():
                    f.parent.mkdir(parents=True, exist_ok=True)
                    jobs.append((f, voice, line))

    tmp = pathlib.Path(tempfile.mkdtemp())

    def record(job):
        n, (_, voice, line) = job
        f = tmp / f"{n}.mp3"
        # Uzbek voices have no "shouting" style: faster and higher is as close as it gets
        tone = 'rate="+14%" pitch="+9%"' if line.get("shout") else 'rate="+4%"'
        ssml = f'<speak version="1.0" xml:lang="{voice[:5]}"><voice name="{voice}"><prosody {tone}>{escape(line.get("say", line["text"]))}</prosody></voice></speak>'
        wav = post(f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1", key, ssml.encode(),
                   {"Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "riff-24khz-16bit-mono-pcm"})
        # cut the silence at both ends, level the loudness
        cut = "silenceremove=start_periods=1:start_threshold=-45dB"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", "pipe:0", "-af", f"{cut},areverse,{cut},areverse,loudnorm=I=-16:TP=-1.5",
                        "-ar", "24000", "-ac", "1", "-b:a", "40k", str(f)], input=wav, check=True)
        return f

    with ThreadPoolExecutor(4) as pool:
        made = []
        for f in pool.map(record, enumerate(jobs)):
            made.append(f)
            print(f"{jobs[len(made) - 1][0].name:24} {f.stat().st_size / 1024:.1f} kB", flush=True)
    for f, (to, _, _) in zip(made, jobs):
        shutil.move(f, to)
    if "--all" in sys.argv and not say:
        for d in {to.parent for to, _, _ in jobs}:
            (d / "COMMERCIAL-OK").write_text("Every file here was recorded with Azure Speech (tools/voice/record.py --all).\n")
    print(f"{len(jobs)} recorded, {sum(len(j[2]['text']) for j in jobs)} characters")


main()
