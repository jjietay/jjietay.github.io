#!/usr/bin/env python3
"""Rebuild the public data files in src/content/data/ from JJ's private sources.

Run from anywhere:  python3 -I scripts/make_data.py [--sentinel PATH]

Standard library only. The outputs are public, so this script writes no
latitude/longitude, no addresses or place names, no gym names and no account IDs.
The raw Strava export and the raw gym file are read here and never copied.
"""
import argparse
import csv
import datetime as dt
import json
import math
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

APP = Path(__file__).resolve().parent.parent            # website-v2/
PROJECTS = APP.parent                                    # "Personal Projects"/
OUT = APP / "src" / "content" / "data"

SITE_DATA = PROJECTS / "site-data"
STRAVA_CSV = SITE_DATA / "strava" / "activities.csv"
GYM_FILE = SITE_DATA / "gym.json"
QUARTZ_DIR = PROJECTS / "knowledge-space-web"
SENTINEL_REPO = "jjietay/sentinel-demo"

LOCAL_TZ = dt.timezone(dt.timedelta(hours=8))  # Strava CSV and GPX times are UTC; all runs are in Singapore (UTC+8)


def write(name, obj):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {path.relative_to(APP)}  {path.stat().st_size:,} bytes")


def load_js_object(path):
    """Read a `window.X = {...};` data file as JSON (data only, no code is run)."""
    s = Path(path).read_text(encoding="utf-8")
    return json.loads(s[s.index("{"): s.rstrip().rstrip(";").rindex("}") + 1])


# ---------------------------------------------------------------- runs.json

R_EARTH = 6371008.8


def haversine(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R_EARTH * math.asin(math.sqrt(h))


def read_gpx(path):
    ns = {"g": "http://www.topografix.com/GPX/1/1"}
    return [(float(p.get("lat")), float(p.get("lon"))) for p in ET.parse(path).iterfind(".//g:trkpt", ns)]


def trim_ends(pts, cut_m=500.0):
    """Drop the first and last `cut_m` metres of the track (protects the start and end, near home)."""
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + haversine(pts[i - 1], pts[i]))
    total = cum[-1]
    return [p for p, c in zip(pts, cum) if cut_m <= c <= total - cut_m]


def to_local_metres(pts):
    """Equirectangular projection to (east, north) metres about the centroid of the points."""
    lat0 = sum(p[0] for p in pts) / len(pts)
    lon0 = sum(p[1] for p in pts) / len(pts)
    k = math.cos(math.radians(lat0))
    return [(R_EARTH * math.radians(p[1] - lon0) * k, R_EARTH * math.radians(p[0] - lat0)) for p in pts]


def douglas_peucker(pts, eps):
    if len(pts) < 3:
        return list(pts)
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        (x1, y1), (x2, y2) = pts[i], pts[j]
        dx, dy = x2 - x1, y2 - y1
        norm = math.hypot(dx, dy)
        best, idx = -1.0, -1
        for k in range(i + 1, j):
            x, y = pts[k]
            d = abs(dy * (x - x1) - dx * (y - y1)) / norm if norm else math.hypot(x - x1, y - y1)
            if d > best:
                best, idx = d, k
        if idx > 0 and best > eps:
            keep[idx] = True
            stack += [(i, idx), (idx, j)]
    return [p for p, k in zip(pts, keep) if k]


def simplify(pts, max_pts=250):
    """Smallest Douglas-Peucker tolerance (to 0.1 m) that gives at most max_pts points."""
    if len(pts) <= max_pts:
        return pts
    lo, hi = 0.0, 1.0
    while len(douglas_peucker(pts, hi)) > max_pts:
        lo, hi = hi, hi * 2
    while hi - lo > 0.1:
        mid = (lo + hi) / 2
        if len(douglas_peucker(pts, mid)) > max_pts:
            lo = mid
        else:
            hi = mid
    return douglas_peucker(pts, hi)


def route_polyline(gpx_path):
    pts = trim_ends(read_gpx(gpx_path))
    xy = [(round(e), round(n)) for e, n in to_local_metres(pts)]
    dedup = [xy[0]]
    for p in xy[1:]:
        if p != dedup[-1]:
            dedup.append(p)
    return [list(p) for p in simplify(dedup)]


def make_runs():
    with open(STRAVA_CSV, newline="", encoding="utf-8") as f:
        rows = list(csv.reader(f))
    head = rows[0]
    col = {name: head.index(name) for name in ("Activity Date", "Activity Type", "Filename")}
    # "Elapsed Time", "Moving Time" and "Distance" appear twice; the later columns hold exact values (s, m).
    c_elapsed = len(head) - 1 - head[::-1].index("Elapsed Time")
    c_moving = head.index("Moving Time")
    c_dist = len(head) - 1 - head[::-1].index("Distance")

    runs = []
    for r in rows[1:]:
        if r[col["Activity Type"]] != "Run":
            continue
        when = dt.datetime.strptime(r[col["Activity Date"]], "%b %d, %Y, %I:%M:%S %p").replace(tzinfo=dt.timezone.utc)
        runs.append({
            "date": when.astimezone(LOCAL_TZ).date().isoformat(),
            "m": float(r[c_dist]),
            "moving": int(float(r[c_moving])),
            "elapsed": int(float(r[c_elapsed])),
            "gpx": r[col["Filename"]] or None,
        })
    runs.sort(key=lambda x: x["date"])

    def km(m):
        return round(m / 1000, 2)

    def pace(run):
        return round(run["moving"] / (run["m"] / 1000))

    recorded = [r for r in runs if r["gpx"]]  # manual entries (no GPS file) have typed-in times; they count in totals only

    def fastest(lo_km, hi_km):
        c = [r for r in recorded if lo_km * 1000 <= r["m"] <= hi_km * 1000]
        return min(c, key=lambda r: r["moving"] / r["m"])

    longest = max(runs, key=lambda r: r["m"])
    f5, f10 = fastest(4.8, 5.5), fastest(9.5, 11)
    half = [r for r in runs if r["m"] >= 21097.5 - 1]
    per_year = defaultdict(float)
    for r in runs:
        per_year[r["date"][:4]] += r["m"]

    def brief(r):
        return {"date": r["date"], "km": km(r["m"]), "time_s": r["moving"], "pace_s_per_km": pace(r)}

    summary = {
        "runs": len(runs),
        "km": round(sum(r["m"] for r in runs) / 1000, 1),
        "first_year": int(runs[0]["date"][:4]),
        "km_per_year": {y: round(v / 1000, 1) for y, v in sorted(per_year.items())},
        "longest": {"date": longest["date"], "km": km(longest["m"])},
        "fastest_5k": brief(f5),
        "fastest_10k": brief(f10),
        "half_marathon": ({**brief(min(half, key=lambda r: r["moving"])),
                           "elapsed_s": min(half, key=lambda r: r["moving"])["elapsed"]} if half else None),
    }

    # Routes: the three record runs, then the longest recorded runs of each year, taken in turn
    # (year with the fewest routes first) until there are 12.
    picks = [(longest, "longest"), (f5, "fastest_5k"), (f10, "fastest_10k")]
    chosen = {id(r) for r, _ in picks}
    by_year = defaultdict(list)
    for r in sorted(recorded, key=lambda r: -r["m"]):
        if id(r) not in chosen and r["m"] >= 2000:
            by_year[r["date"][:4]].append(r)
    count = defaultdict(int)
    for r, _ in picks:
        count[r["date"][:4]] += 1
    years = sorted(set(r["date"][:4] for r in recorded))
    # Skip a run that repeats a picked route: trimmed tracks with centres less than 300 m apart
    # and lengths within 15 %. (Used only for this test; no position is written out.)
    def centre(r):
        pts = trim_ends(read_gpx(STRAVA_CSV.parent / r["gpx"]))
        return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))

    centres = [(centre(r), r["m"]) for r, _ in picks]
    while len(picks) < 12 and any(by_year[y] for y in years):
        y = min((y for y in years if by_year[y]), key=lambda y: (count[y], y))
        r = by_year[y].pop(0)
        c = centre(r)
        if any(haversine(c, c2) < 300 and abs(r["m"] - m2) < 0.15 * max(r["m"], m2) for c2, m2 in centres):
            continue
        picks.append((r, "year"))
        centres.append((c, r["m"]))
        count[y] += 1

    routes = []
    for r, why in sorted(picks, key=lambda p: p[0]["date"]):
        routes.append({**brief(r), "why": why, "pts": route_polyline(STRAVA_CSV.parent / r["gpx"])})
    write("runs.json", {"summary": summary, "routes": routes})
    return summary, routes


# ----------------------------------------------------------------- gym.json

def make_gym(last_week=dt.date(2026, 11, 23)):
    src = json.loads(GYM_FILE.read_text(encoding="utf-8"))
    monday = lambda d: d - dt.timedelta(days=d.weekday())
    last_day = last_week + dt.timedelta(days=6)
    per_day = defaultdict(int)
    for day in src["days"]:
        per_day[dt.date.fromisoformat(day)] += 1

    # Months with no log: spread the month total over its days at an even rate, and round by
    # cumulative sums so each day (and so each week) gets a whole number and the month keeps its total.
    for month, total in src["estimated_per_month"].items():
        y, m = map(int, month.split("-"))
        first = dt.date(y, m, 1)
        nxt = dt.date(y + (m == 12), m % 12 + 1, 1)
        end = min(nxt - dt.timedelta(days=1), last_day)  # a month that runs past the last week ends there
        n = (end - first).days + 1
        prev = 0
        for i in range(n):
            cum = math.floor(total * (i + 1) / n + 0.5)
            per_day[first + dt.timedelta(days=i)] += cum - prev
            prev = cum

    start = monday(min(dt.date.fromisoformat(d) for d in src["days"]))
    weeks, wk = [], start
    while wk <= last_week:
        weeks.append([wk.isoformat(), sum(per_day[wk + dt.timedelta(days=i)] for i in range(7))])
        wk += dt.timedelta(days=7)
    out = {"weeks": weeks, "total": sum(c for _, c in weeks), "since": start.isoformat()[:7]}
    write("gym.json", out)
    return out


# ---------------------------------------------------------------- notes.json

def quartz_slug(rel_path):
    """Port of @quartz-community/utils slugifyFilePath for .md files."""
    p = re.sub(r"\.md$", "", rel_path)
    segs = [re.sub(r'[<>:"|*]', "", s.replace("\t", "-").replace(" ", "-").replace("&", "-and-")
                   .replace("%", "-percent").replace("?", "").replace("#", "")).lower()
            for s in re.sub(r"\s", " ", p).split("/")]
    if len(segs) >= 2 and segs[-1] == segs[-2]:
        segs[-1] = "index"
    return "/".join(segs)


def frontmatter(md):
    m = re.match(r"^---\r?\n([\s\S]*?)\r?\n---\r?\n", md)
    fm = {}
    if m:
        for line in m.group(1).splitlines():
            kv = re.match(r"^([A-Za-z_-]+):\s*(.*)$", line)
            if kv:
                fm[kv.group(1)] = kv.group(2).strip()
        md = md[m.end():]
    return fm, md


def unquote(v):
    if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
        return json.loads(v) if v[0] == '"' else v[1:-1].replace("''", "'")
    return v


def make_notes():
    """The public notes are exactly the content/ folder of the Quartz repo (it is committed and
    deployed as is; sync-vault.mjs copies only the 10 public folders of the vault into it).
    Quartz then skips ignorePatterns (private, templates, .obsidian) and draft: true notes."""
    content = QUARTZ_DIR / "content"
    ignore = ("private", "templates", ".obsidian")
    files = []
    for f in sorted(content.rglob("*.md")):
        rel = f.relative_to(content).as_posix()
        if any(part in ignore or part.startswith(".") for part in rel.split("/")):
            continue
        if f.name == "index.md":          # the home page and the folder pages, not notes
            continue
        files.append((rel, f.read_text(encoding="utf-8")))

    nodes, bodies = [], []
    for rel, md in files:
        fm, body = frontmatter(md)
        if unquote(fm.get("draft", "")).lower() in ("true", "yes"):
            continue
        title = unquote(fm["title"]) if fm.get("title") else Path(rel).stem
        nodes.append({"id": len(nodes), "title": title, "field": rel.split("/")[0], "url": "/" + quartz_slug(rel)})
        bodies.append(body)

    all_slugs = [n["url"][1:] for n in nodes]
    by_slug = {s: i for i, s in enumerate(all_slugs)}

    def resolve(target):
        # Port of transformLink(strategy "shortest") for a wikilink target.
        target = re.sub(r"\.md$", "", target.strip().strip("/"))
        slug = quartz_slug(target)
        slug = re.sub(r"(^|/)index$", "", slug)
        if "/" in slug:
            hits = [s for s in all_slugs if s == slug or s.endswith("/" + slug)]
        else:
            hits = [s for s in all_slugs if s.split("/")[-1] == slug]
        if len(hits) == 1:
            return by_slug[hits[0]]
        return by_slug.get(slug)

    code = re.compile(r"(```|~~~)[\s\S]*?\1|`[^`\n]*`")
    wikilink = re.compile(r"!?\[\[([^\]\n]+?)\]\]")
    links = set()
    for i, body in enumerate(bodies):
        text = code.sub("", body)
        for m in wikilink.finditer(text):
            line_start = text.rfind("\n", 0, m.start()) + 1
            if text[line_start:].lstrip().startswith("|") and re.search(r"(?<!\\)\|", m.group(1)):
                continue  # in a table row an unescaped | splits the cell, so Quartz renders no link
            target = re.split(r"\\?\|", m.group(1))[0].split("#")[0].split("^")[0]
            if not target.strip() or re.search(r"\.(png|jpe?g|gif|svg|webp|avif|bmp|ico|pdf|mp3|mp4|ogg|wav|webm|csv|tsv|json|canvas|excalidraw)$", target.strip(), re.I):
                continue
            j = resolve(target)
            if j is not None and j != i:
                links.add((i, j))
    out = {"fields": sorted({n["field"] for n in nodes}), "nodes": nodes, "links": sorted(map(list, links))}

    # Check against Quartz's own build output when it is there (same as the live site).
    index_file = QUARTZ_DIR / "public" / "static" / "contentIndex.json"
    if index_file.exists():
        ci = json.loads(index_file.read_text(encoding="utf-8"))
        ci_notes = {k for k, v in ci.items() if v.get("filePath", "").endswith(".md") and not v["filePath"].endswith("index.md")}
        ci_links = {(by_slug[k], by_slug[t]) for k in ci_notes & set(by_slug)
                    for t in ci[k].get("links", []) if t in by_slug and t != k}
        print(f"  check vs Quartz build: notes {len(ci_notes)} (here {len(nodes)}, same set: {ci_notes == set(all_slugs)}); "
              f"links {len(ci_links)} (here {len(links)}, only here {len(links - ci_links)}, only there {len(ci_links - links)})")
    write("notes.json", out)
    return out


# ------------------------------------------------------------- sentinel.json

SENTINEL_CLIP = "trident-drone"   # the one saved recording with camera, RF and audio and a drone in it


def make_sentinel(repo_dir):
    repo_dir = Path(repo_dir)
    if not (repo_dir / "demo_data.js").exists():
        subprocess.run(["gh", "repo", "clone", SENTINEL_REPO, str(repo_dir), "--", "--depth", "1"], check=True)
    data = load_js_object(repo_dir / "demo_data.js")  # read as data only; no code from the repo is run
    th = data["threshold"]
    clip = next(c for c in data["clips"] if c["id"] == SENTINEL_CLIP)
    masks = ["111", "100", "010", "001", "110", "101", "011"]  # camera, RF, audio switched on (1) or off (0)
    r3 = lambda v: round(v, 3)
    rows = [[w["start"], w["end"]] + [r3(w["qwen"][m]) for m in masks] + [r3(w["fusion"][m]) for m in masks]
            for w in clip["windows"]]

    # Replay as the demo page plays it with all sensors on: a decision when a window ends,
    # a log line when the decision changes, then the closing result line.
    events, last = [], None
    for w in clip["windows"]:
        p = w["qwen"]["111"]
        yes = p >= th
        if yes != last:
            events.append([w["end"], f"Drone detected ({p:.2f})" if yes else f"No drone ({p:.2f})"])
        last = yes
    right = sum((w["qwen"]["111"] >= th) == bool(clip["label"]) for w in clip["windows"])
    n = len(clip["windows"])
    out = {
        "source": {"repo": SENTINEL_REPO, "clip": clip["id"], "dataset": clip["place"], "recording": clip["source"]},
        "model": {"llm": "Qwen3-VL-8B, frozen", "camera": "Qwen3-VL vision encoder, frozen",
                  "rf": "RF network, trained from scratch", "audio": "CLAP audio encoder, frozen"},
        "mask_bits": ["camera", "rf", "audio"],
        "fusion": "Learned fusion: the baseline the demo compares SENTINEL with",
        "question": "Is a drone present? Answer yes or no.",
        "threshold": th,
        "duration_s": clip["duration"],
        "truth": "drone" if clip["label"] else "no drone",
        "masks": masks,
        "columns": ["start_s", "end_s"] + [f"sentinel_{m}" for m in masks] + [f"fusion_{m}" for m in masks],
        "windows": rows,
        "audio_level": [r3(v) for v in clip["wave"]],
        "rf_frames": len(clip["rf"]),
        "events": events,
        "badge": ["DRONE DETECTED" if w["qwen"]["111"] >= th else "NO DRONE" for w in clip["windows"]],
        "verdict": f"Ground truth: {'drone' if clip['label'] else 'no drone'}. Correct decisions: {right} of {n}.",
    }
    write("sentinel.json", out)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--sentinel", default=str(Path(tempfile.gettempdir()) / "sentinel-demo"),
                    help="local clone of jjietay/sentinel-demo (cloned with gh if missing)")
    ap.add_argument("--only", nargs="*", help="build only these: runs gym notes sentinel")
    args = ap.parse_args()
    jobs = {"runs": make_runs, "gym": make_gym, "notes": make_notes, "sentinel": lambda: make_sentinel(args.sentinel)}
    for name, job in jobs.items():
        if not args.only or name in args.only:
            job()


if __name__ == "__main__":
    sys.exit(main())
