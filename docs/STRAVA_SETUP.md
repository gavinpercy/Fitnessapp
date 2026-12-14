# Strava sync: one-time setup (about 10 minutes, all in a browser)

Once this is done, every run you finish on your Coros is logged in the app automatically.

```
Coros watch ──auto──▶ Strava ──▶ sync server (your free Cloudflare account) ──▶ Durability app
```

You'll set up three free accounts, then paste **four values** into GitHub. After that, GitHub
deploys everything for you.

| Value | Where it comes from |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare (step 1) |
| `CLOUDFLARE_API_TOKEN` | Cloudflare (step 1) |
| `STRAVA_CLIENT_ID` | Strava (step 2) |
| `STRAVA_CLIENT_SECRET` | Strava (step 2) |

---

## 0. Check Coros → Strava is on

In the **Coros app**: Profile → Settings → **3rd Party Apps** → **Strava** → connected.
Your runs should already be showing up on Strava.

## 1. Cloudflare (hosts the sync server for free)

1. Sign up at **dash.cloudflare.com/sign-up** (the free plan is all you need).
2. In the left menu, open **Compute (Workers) → Workers & Pages**.
   - If it asks you to pick a **workers.dev subdomain**, choose one (for example `gavin`).
   - Note your subdomain. Your sync server will live at
     **`durability-strava.<your-subdomain>.workers.dev`**.
3. **Account ID:** on the same Workers & Pages page, it's in the right-hand column (**Account ID → Copy**).
4. **API token:** click your profile icon (top right) → **My Profile → API Tokens → Create Token**.
   - Pick the **Edit Cloudflare Workers** template → **Use template**.
   - Under *Account Resources*, choose your account.
   - Under *Zone Resources*, choose **All zones**.
   - Click **Continue to summary → Create Token**, then copy the token (it's shown only once).

## 2. Strava (lets the app read your activities)

1. Go to **strava.com/settings/api** and fill in the form:
   - **Application Name:** `Durability Block`
   - **Category:** Training
   - **Website:** `https://gavinpercy.github.io/Fitnessapp/`
   - **Authorization Callback Domain:** `durability-strava.<your-subdomain>.workers.dev`
     (from step 1, no `https://`)
2. Strava asks for an icon: upload `public/icon-512.png` from this repo (download it from GitHub first).
3. Copy the **Client ID** and **Client Secret**. Click *show* to reveal the secret.

## 3. GitHub (stores the four values and deploys)

1. Open **github.com/gavinpercy/Fitnessapp → Settings → Secrets and variables → Actions**.
2. Click **New repository secret** four times, using these exact names:
   `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`.
3. Go to the **Actions** tab → **Deploy to GitHub Pages** → **Run workflow** → **Run workflow**.
   After a couple of minutes, all three jobs should show a green tick.

## 4. Connect (in the app on your phone)

1. Open **Durability from your Home Screen**. Use the home-screen app, not a Safari tab: on iPhone they keep
   separate data.
2. Tap **Connect with Strava** (on Today, or Guide → Run sync).
3. Approve access on Strava, keeping **"View data about your activities"** ticked.
4. Come back to the app. It shows **"Connected to Strava"** and syncs straight away.

From then on, the app syncs whenever you open it. You can also tap the **Synced … ago** pill to sync on demand.

---

## How runs are matched

| What happened | What the app does |
| --- | --- |
| You ran on the planned day | Logs it against that run: distance, time, avg HR, cadence and pace |
| You ran a planned run a day or two early or late | Moves the session to the day you actually ran, then logs it |
| You ran when nothing was planned | Adds an **Extra run** on that day |
| Wednesday Zone 2 check (weeks 4, 8, 12) | Reads your mile laps, finds the 3 miles at 137–141 bpm and fills in the Zone 2 checkpoint |
| A ride, walk or gym session in Strava | Ticks off the planned spin, walk or strength session that day |
| You'd already typed something in | Your entry is kept; only empty fields are filled |

Shin pain and "how did it feel" still need a quick tap, because no watch can measure those.

## Privacy

- Your Strava login stays in **your** Cloudflare account. The app on your phone never sees it.
- The app only asks Strava for permission to **read** activities. It can't post or change anything.
- **Disconnect** (Guide → Run sync) revokes access on Strava and deletes the stored login.

## Troubleshooting

- **"Sync server not set up yet"** in the app: the workflow's `strava-worker` job was skipped. Check that all four
  secrets are spelled exactly as above, then re-run the workflow.
- **Strava says "redirect_uri invalid"**: the Authorization Callback Domain in step 2 must exactly match the
  workers.dev address shown in the workflow log (the `Strava sync server:` notice).
- **A run didn't appear:** check it's on Strava first, then tap the sync pill. Activities are picked up from up to a
  week back.
