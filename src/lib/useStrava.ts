import { useEffect } from 'react';
import { create } from 'zustand';
import { useStore } from '../store';
import { useUI } from '../ui';
import { parseISO } from './dates';
import { api, matchActivities, newPairKey, serverUrl, StravaError, z2FromLaps } from './strava';
import { analyzeStreams } from './coach';

/** Strava allows 100 requests per 15 min; keep each sync well under that. */
const MAX_ANALYSES = 12;

/** Fetch second-by-second data for synced runs that haven't been analysed yet (newest first). */
async function analyseRuns(server: string, key: string) {
  const { program, logs } = useStore.getState();
  const todo: { id: string; activity: number }[] = [];
  for (const w of program.weeks)
    for (const d of w.days)
      for (const s of d.sessions) {
        const l = logs[s.id];
        if (s.run && l?.done && l.strava && !l.run?.an) todo.push({ id: s.id, activity: l.strava.id });
      }
  let n = 0;
  for (const t of todo.reverse().slice(0, MAX_ANALYSES)) {
    try {
      const st = await api.streams(server, key, t.activity);
      const an = st ? analyzeStreams(st) : {};
      const cur = useStore.getState().logs[t.id];
      if (!cur?.strava || cur.strava.id !== t.activity) continue;
      useStore.getState().patchLog(t.id, { run: { ...cur.run, an } });
      n++;
    } catch (e) {
      if (e instanceof StravaError && (e.code === 'rate_limited' || e.code === 'not_connected' || e.code === 'offline')) break;
    }
  }
  return n;
}

interface Live {
  busy: boolean;
  connecting: boolean;
  error?: string;
}

/** Transient sync state (not persisted). */
export const useStravaLive = create<Live>()(() => ({ busy: false, connecting: false }));

const AUTO_SYNC_MS = 2 * 60 * 1000;
let pollTimer: number | undefined;
let pollUntil = 0;

const notify = (m: string) => useUI.getState().notify(m);

function handleError(e: unknown) {
  const err = e instanceof StravaError ? e : new StravaError('unknown', String(e));
  if (err.code === 'not_connected') {
    useStore.getState().setStrava({ connected: false });
    useStravaLive.setState({ error: 'Strava access ended. Connect again to keep syncing.' });
  } else {
    useStravaLive.setState({ error: err.message });
  }
}

export async function syncNow(opts: { quiet?: boolean } = {}) {
  const live = useStravaLive.getState();
  const st = useStore.getState();
  const server = serverUrl(st.settings);
  const key = st.strava.key;
  if (live.busy || !server || !key || !st.strava.connected) return;
  useStravaLive.setState({ busy: true, error: undefined });
  try {
    // Look back a week from the last sync so late uploads still land; duplicates are skipped.
    const start = parseISO(st.settings.startDate).getTime() / 1000 - 86400;
    const last = st.strava.lastSync ? new Date(st.strava.lastSync).getTime() / 1000 - 7 * 86400 : 0;
    const acts = await api.activities(server, key, Math.floor(Math.max(start, last)));

    const now = useStore.getState(); // re-read: the user may have edited while we waited
    const r = matchActivities(now.program, now.logs, now.settings, now.strava.imported, acts);

    let checkpoints = now.checkpoints;
    for (const z of r.z2) {
      if (checkpoints.z2pace?.[z.time]) continue;
      try {
        const found = z2FromLaps(await api.laps(server, key, z.activityId));
        if (found) {
          checkpoints = { ...checkpoints, z2pace: { ...checkpoints.z2pace, [z.time]: found.pace } };
          r.messages.push(`Zone 2 check: ${found.pace}/mi at ${found.hr} bpm`);
        }
      } catch {
        /* laps are a bonus; the run is still logged */
      }
    }

    useStore.getState().applySync({ program: r.program, logs: r.logs, imported: r.imported, checkpoints });
    await analyseRuns(server, key);
    if (r.runs || r.messages.length) {
      const head = r.runs ? `${r.runs} run${r.runs > 1 ? 's' : ''} synced from Strava` : 'Synced from Strava';
      notify(r.messages.length ? `${head} · ${r.messages[0]}` : head);
    } else if (!opts.quiet) notify('Up to date with Strava');
  } catch (e) {
    handleError(e);
    if (!opts.quiet) notify(useStravaLive.getState().error ?? 'Sync failed');
  } finally {
    useStravaLive.setState({ busy: false });
  }
}

async function checkConnected(): Promise<boolean> {
  const st = useStore.getState();
  const server = serverUrl(st.settings);
  if (!server || !st.strava.key) return false;
  try {
    const s = await api.status(server, st.strava.key);
    if (s.connected) {
      stopPolling();
      useStore.getState().setStrava({ connected: true, athlete: s.athlete?.firstname, dismissed: true });
      useStravaLive.setState({ connecting: false, error: undefined });
      notify(`Connected to Strava${s.athlete?.firstname ? ` as ${s.athlete.firstname}` : ''}`);
      void syncNow({ quiet: true });
      return true;
    }
  } catch {
    /* keep waiting */
  }
  return false;
}

function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = undefined;
}

export function connect() {
  const st = useStore.getState();
  const server = serverUrl(st.settings);
  if (!server) return;
  const key = st.strava.key || newPairKey();
  st.setStrava({ key, connected: false });
  useStravaLive.setState({ connecting: true, error: undefined });
  const url = api.connectUrl(server, key);
  // A new window keeps the app (and this poll) alive; fall back to navigating if it's blocked.
  const w = window.open(url, '_blank');
  if (!w) location.href = url;
  stopPolling();
  pollUntil = Date.now() + 10 * 60 * 1000;
  pollTimer = window.setInterval(() => {
    if (Date.now() > pollUntil) {
      stopPolling();
      useStravaLive.setState({ connecting: false });
      return;
    }
    void checkConnected();
  }, 2500);
}

export function cancelConnect() {
  stopPolling();
  useStravaLive.setState({ connecting: false });
}

export async function disconnect() {
  const st = useStore.getState();
  const server = serverUrl(st.settings);
  if (server && st.strava.key) {
    try {
      await api.disconnect(server, st.strava.key);
    } catch {
      /* forget locally regardless */
    }
  }
  // A fresh key next time; keep `imported` so old activities aren't logged twice.
  useStore.getState().setStrava({ key: undefined, connected: false, athlete: undefined, backupReady: false });
  notify('Disconnected from Strava');
}

/** Mount once: syncs on open and whenever the app comes back to the foreground. */
export function useStravaAutoSync() {
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      const st = useStore.getState();
      if (!st.strava.connected) {
        // Returning from the Strava approval page: check straight away.
        if (st.strava.key && (useStravaLive.getState().connecting || !st.strava.lastSync)) void checkConnected();
        return;
      }
      const last = st.strava.lastSync ? new Date(st.strava.lastSync).getTime() : 0;
      if (Date.now() - last > AUTO_SYNC_MS) void syncNow({ quiet: true });
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, []);
}

export const ago = (iso?: string) => {
  if (!iso) return 'never';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
