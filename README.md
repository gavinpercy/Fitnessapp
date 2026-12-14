# Durability Block

![Screenshots](docs/screenshots.png)

A phone-first web app for a 12-week post-marathon durability block, built on three pillars:
**running**, **strength** and **mobility**. It ships pre-loaded with the full plan
(two recovery weeks, Dec 7–20, then weeks 1–12, Dec 21 – Mar 14). You log each session and
change the plan when a week doesn't go to script.

## What it does

| Screen | What you do there |
| --- | --- |
| **Today** | See today's sessions, the week's progress rings for each pillar, and what's up next. Tick a session off in one tap, or open it to log details. |
| **Plan** | Scroll through all 14 weeks. Tap **Edit week** to swap two days, add a session, or open any session to move, edit or remove it. The **⋯** menu has *repeat last week's mileage*, *skip hops* and *reset week to original*. |
| **Session sheet** | Runs: distance, time, avg HR, cadence, shin pain (0–10, using the plan's traffic-light rule) and auto pace. Strength: weight × reps for each set, with last time's numbers and an "add weight" nudge. Swap an exercise for this session or for every later week. Mobility: a checklist. |
| **Weekly check-in** | Rate the week. Shin pain of 3–5 gives a one-tap "hold mileage + skip hops" for next week. Rough weeks offer "push the plan back a week". |
| **Progress** | Weekly miles (planned vs done), a consistency heat-map, Zone 2 pace trend, left-vs-right checkpoint gaps, strength progression and a shin-pain trend. |
| **Guide** | HR zones, lifting phases, the rules (shin pain, left side first, TFL, cadence, mileage, hops), an editable pre-run routine, and settings. |

## Strava sync (runs from your Coros, logged automatically)

Once connected, every run that reaches Strava is logged against the right day: distance, time,
avg HR, cadence and pace. If you ran a day early or late, the session moves with you. On check
weeks the Zone 2 pace is filled in from your laps. Anything you typed in by hand is kept.

It needs a small free sync server (Cloudflare Worker, in `worker/`) that holds the Strava login.
The deploy workflow sets that up for you. **One-time setup: [docs/STRAVA_SETUP.md](docs/STRAVA_SETUP.md).**

## Your data

Your plan and logs are stored on the device (browser `localStorage`). Only Strava activities come in from outside; nothing is sent out.
Use **Guide → Settings → Export** to download a JSON backup, and **Import** to restore it
or move it to another device.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

Add `?date=2027-01-18` to the URL to preview the app as if it were another day.

## Install on your phone

The app is a PWA and works offline once loaded. Deploy it (below), open the URL on your phone, then:
- **iPhone (Safari):** Share → *Add to Home Screen*
- **Android (Chrome):** ⋮ → *Install app*

## Deploy (GitHub Pages)

`.github/workflows/deploy.yml` builds the app and publishes it on every push to `main`.
One-time setup: in the repo, go to **Settings → Pages → Build and deployment → Source** and choose
**GitHub Actions**. The site will be at `https://<user>.github.io/<repo>/`.

## Where things live

- `src/data/program.ts` — the original plan, encoded from the PDF (runs, Strength A/B by phase, hops, mobility). "Reset week" rebuilds from here.
- `src/data/library.ts` — exercise swap suggestions and "add session" templates.
- `src/store.ts` — app state and every edit action (move, swap, repeat mileage…), persisted to localStorage.
- `src/screens/*` — Today, Plan, Progress, Guide.
- `src/lib/strava.ts`, `src/lib/useStrava.ts` — Strava client, activity → session matching, auto-sync.
- `worker/` — the Strava sync server (Cloudflare Worker).
- `src/components/*` — session sheet, check-in, charts, shared UI.

Colours: run `#EE7044` (ember), strength `#2BB3A3` (teal), mobility `#9B8CF2` (violet) on a deep slate base.
They were checked for colour-blind separation and contrast.

## Today: one coach's brief

![Coach's brief](docs/brief.png)

Today is a single card, read top to bottom:

1. **Today's call**: the 10-second morning check (shins, outer hip, glute med), then *Good to go / Train, but adjust / Rest*, with one-tap Shorten or Skip.
2. **What's on**: today's sessions; tap to open, tick to mark done.
3. **One cue + one nudge**: the single most useful tip for today, plus the next thing to do (rate a run, catch up a missed strength day, weekly check-in).
4. **The week**: miles, strength and mobility bars. Tap to see the whole week.

## Progress: three questions

| Question | Headline number | Detail tab |
|---|---|---|
| Am I consistent? | % of planned sessions done (load ramp can pull it down) | Load, weekly mileage, consistency grid, strength coverage |
| Am I getting fitter? | Pace at 139 bpm vs 12:09 at the start | Easy-HR + cadence, pace-at-139 trend, zones, Zone 2 checks, lifts |
| Am I more durable? | Longest pain-free run | Pain + late-run drift, long runs & pain, pain by area, left vs right, checkpoints |

Progress opens on whichever question needs you most.

## Coach's focus (from Strava)

![Coach's focus](docs/coach.png)

Each synced run also pulls Strava's second-by-second heart rate, cadence and speed (one extra request per run). From that the app works out:

| Focus area | Measure | Target | Starting point (Strava, Jun–Dec 2026) |
|---|---|---|---|
| Easy means easy | % of easy-run time at ≤145 bpm | ≥80% | Long runs drifting into Z3–Z4 |
| Cadence | Average of last 5 easy runs | 170–176 spm | 165 spm |
| Late-run durability | Pace:HR drift, 2nd half vs 1st, on runs of 75 min+ | <5%, cadence within 2 spm | Marathon 2nd half 18% slower, cadence 173 → 156 |
| Load ramp | Last 7 days vs 4-week average; long run share of week | ≤1.3×, ≤40% | Long run 45–50% of the week |

The logic lives in `src/lib/coach.ts`. The heart-rate zones match your Strava zones.

## Strength days via Strava "Strength for Running"

Strength days are Strava's guided workouts by default (switch back to the plan's A/B lifts in Guide → Settings). The app picks the workout for each day, the workout is recorded in Strava, and sync ticks it off. It's matched by name, so doing a different workout or doing it on another day is fine.

| Phase | Mon (slot A) | Thu (slot B) | Auto top-up (~10 min) |
|---|---|---|---|
| R2 + weeks 1–4 | Lower legs & feet | Trunk & hips | Hops (Mon), single-leg calf lowering with an extra left set (Thu) |
| Weeks 5–8 | Impact & landings | Power & propulsion | Tibialis raises (Mon), cable hip abduction + Pallof press (Thu) |
| Weeks 9–12 | Power & propulsion | Impact & landings | Same as weeks 5–8 |

Top-ups are worked out from what the week's workouts cover (calves ×2, shins, hops, hip stability, posterior chain, single-leg, trunk), so swapping a workout updates them. Progress shows a weekly strength-coverage grid. The workout catalogue is `src/data/stravaStrength.ts`.

## Pain & the outer hip

The block's main goal is getting long runs past ~10 mi without outer-hip (TFL / glute med) or shin pain.

- **Morning check** (Today): shin, outer hip and glute med, 0–10, then a go / adjust / stop call with one-tap "shorten run" or "skip run".
- **After runs**: pain by area and side, and the mile it started. Today prompts for runs synced from Strava without a rating.
- **Long runs** (8 mi+): a 5-min glute med activation checklist plus in-run cues.
- **Strength**: glute med counts twice a week, on two different days (side plank + leg lift, cable abduction, cued for glute med rather than TFL).
- **Progress**: the "Pain-free distance" focus, a long-run chart showing where pain began on each run against the 10-mile line, and a weekly pain-by-area grid.

## Cloud backup

When Strava is connected, the app backs itself up through the sync server about 15 s after any change, and again when you leave the app. Backups are stored in the worker's KV under your **Strava athlete ID**, so connecting Strava on a new phone finds them. It keeps `latest` plus one copy per day for 35 days.

- A phone that has never backed up always offers **Restore / Start fresh** before saving, so an empty phone can't overwrite your data.
- The Strava pair key is never included in a backup.
- Guide → Backup shows the last save, has a "Back up now" button, and lets you restore any daily copy.
