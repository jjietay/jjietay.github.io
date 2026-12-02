# Site data files

The script `scripts/make_data.py` makes all files in this folder. Do not edit them by hand. To make them again:

```
python3 -I scripts/make_data.py                 # all files
python3 -I scripts/make_data.py --only runs gym # some files
```

The script uses only the Python standard library. All files are compact JSON (one line).

These files are public. They contain no latitude or longitude, no addresses or place names, no gym names, no e-mail addresses and no account or activity IDs. The raw Strava export and the raw gym file stay in `../site-data/` (private) and are never copied here.

## runs.json

- **Source:** `../site-data/strava/activities.csv` (rows with Activity Type "Run") and the GPX files in `../site-data/strava/activities/` (the CSV column "Filename" links a run to its file).
- **Dates:** the export gives UTC times. The script changes them to Singapore time (UTC+8) and keeps only `YYYY-MM-DD`.
- **`summary`:** number of runs, total km, first year, km per year, the longest run, the fastest 5 km (runs of 4.8 to 5.5 km), the fastest 10 km (runs of 9.5 to 11 km) and the half marathon (the 21.1 km run). Times are moving times in seconds; pace is moving seconds per km. Totals include all runs. The fastest runs use only runs with a GPS file, because the times of manual entries are typed in.
- **`routes`:** 12 runs: the longest run, the fastest 5 km, the fastest 10 km, and then the longest runs of each year in turn. A run that repeats a route already picked (centres less than 300 m apart and lengths within 15 %) is skipped. For each route:
  1. Remove the first 500 m and the last 500 m of the track.
  2. Change the remaining points to metres east and north of their own centre (equirectangular projection), rounded to 1 m.
  3. Simplify with Douglas-Peucker to 250 points or fewer.
- **Fields of a route:** `date`, `km`, `time_s`, `pace_s_per_km`, `why` (`longest`, `fastest_5k`, `fastest_10k` or `year`), `pts` (`[[east_m, north_m], ...]`).

## gym.json

- **Source:** `../site-data/gym.json`.
- **Format:** `{"weeks": [["YYYY-MM-DD", sessions], ...], "total": N, "since": "YYYY-MM"}`. Each week starts on a Monday. The weeks go from the first logged week to the week of 2026-11-23.
- **Logged days** count as one session each.
- **Months with no log** (`estimated_per_month`, JJ's own estimate): the month total is spread over the days of the month at an even rate. Cumulative rounding gives whole numbers and keeps the month total. November 2026 is spread over 1 to 29 November, the last day of the last week, so its full total shows.
- JJ chose one style for all weeks, so the file does not mark which weeks are estimates.

## notes.json

- **Source:** the `content/` folder of `../knowledge-space-web` (the Quartz site at https://knowledge-space-vault.pages.dev/). This folder is the published copy. `scripts/sync-vault.mjs` there copies only the 10 public folders of the vault into it.
- **Rules from the Quartz config:** skip the ignore patterns (`private`, `templates`, `.obsidian`) and notes with `draft: true`. Skip `index.md` files (home page and folder pages).
- **`nodes`:** `id`, `title` (front matter title, else the file name), `field` (top folder), `url` (the Quartz slug: spaces to `-`, `&` to `-and-`, `%` to `-percent`, `?` `#` `<>:"|*` removed, lower case).
- **`links`:** `[from_id, to_id]` for each `[[wikilink]]` between two published notes, resolved as Quartz does with the "shortest" rule. Links in code are skipped. A wikilink with an unescaped `|` in a table row is skipped, because Quartz renders no link for it.
- **Check:** when `../knowledge-space-web/public/static/contentIndex.json` is there, the script compares its notes and links with the Quartz build and prints the result.

## sentinel.json

- **Source:** `demo_data.js` of the public repo `jjietay/sentinel-demo` (the script clones it with `gh` if the `--sentinel` folder is missing). The script reads the file as data and runs no code from the repo.
- **Clip:** `trident-drone` (TRIDENT dataset, recording `Train/Drone/Drone_16/17`): 10 s with camera, RF and audio, and a drone.
- **`windows`:** one row per decision window (37 windows of 1 s, step 0.25 s). The `columns` field names the values: start and end time, then the SENTINEL probability "drone present" for each sensor mask, then the learned-fusion baseline for each mask. A mask is 3 bits in the order camera, RF, audio (`100` = camera only, `111` = all sensors).
- **`audio_level`:** 300 audio levels (0 to 1) over the 10 s, as the demo draws them.
- **`events`, `badge`, `verdict`:** the text the demo shows with all sensors on: a log line when the decision changes (at the end of a window), the badge for each window, and the closing line. The threshold is 0.5.
- The demo has no camera boxes and no separate RF or audio detector output. The per-sensor values are the SENTINEL probabilities with only that sensor switched on.
