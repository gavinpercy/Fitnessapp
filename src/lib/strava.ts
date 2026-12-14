import type { CheckpointKey, CheckpointTime, Program, Session, SessionLog, Settings } from '../types';
import { EASY_HR, retopWeek } from '../data/program';
import { workoutFromName } from '../data/stravaStrength';
import { parseISO, fmtPace, DOW } from './dates';
import type { Streams } from './coach';

// ------------------------------------------------------------------ API client

export interface StravaActivity {
  id: number;
  name: string;
  sport: string;
  /** Local wall-clock start, e.g. "2027-01-18T07:02:11Z" (the Z is Strava's, not UTC). */
  start: string;
  distance: number; // metres
  moving: number; // seconds
  elapsed: number;
  hr?: number;
  maxHr?: number;
  cadence?: number; // Strava reports running cadence per leg
  elev?: number; // metres climbed
}

export interface Lap {
  distance: number;
  moving: number;
  hr?: number;
}

export interface BackupMeta {
  /** "latest" or a yyyy-mm-dd daily snapshot */
  id: string;
  savedAt?: string;
  sessions?: number;
  bytes?: number;
}

export class StravaError extends Error {
  code: string;
  constructor(code: string, message?: string) {
    super(message || code);
    this.code = code;
  }
}

export const builtInServer = (import.meta.env.VITE_STRAVA_URL as string | undefined)?.replace(/\/+$/, '') || '';

export const serverUrl = (settings: Settings) => (settings.stravaUrl?.trim() || builtInServer).replace(/\/+$/, '');

export const newPairKey = () => {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

async function call<T>(server: string, key: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${server}${path}`, { ...init, headers: { 'X-Pair-Key': key, ...(init?.headers ?? {}) } });
  } catch {
    throw new StravaError('offline', "Couldn't reach the sync server. Check your connection.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new StravaError(body.error || `http_${res.status}`, body.message);
  return body as T;
}

export const api = {
  connectUrl: (server: string, key: string) => `${server}/connect?key=${encodeURIComponent(key)}`,
  status: (server: string, key: string) => call<{ connected: boolean; athlete?: { firstname: string } }>(server, key, '/status'),
  activities: (server: string, key: string, after: number) =>
    call<{ activities: StravaActivity[] }>(server, key, `/activities?after=${after}`).then((r) => r.activities),
  streams: (server: string, key: string, id: number) =>
    call<{ streams: Streams | null }>(server, key, `/streams?id=${id}`).then((r) => r.streams),
  laps: (server: string, key: string, id: number) => call<{ laps: Lap[] }>(server, key, `/laps?id=${id}`).then((r) => r.laps),
  saveBackup: (server: string, key: string, data: unknown) =>
    call<{ saved: boolean; savedAt: string; sessions: number }>(server, key, '/backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
  listBackups: (server: string, key: string) => call<{ backups: BackupMeta[] }>(server, key, '/backups').then((r) => r.backups),
  getBackup: (server: string, key: string, id: string) =>
    call<{ backup: unknown }>(server, key, `/backup?id=${encodeURIComponent(id)}`).then((r) => r.backup),
  disconnect: (server: string, key: string) => call<{ connected: false }>(server, key, '/disconnect', { method: 'POST' }),
};

// ------------------------------------------------------------------ formatting

const MILE = 1609.344;
const RUNS = new Set(['Run', 'TrailRun', 'VirtualRun']);
const RIDES = new Set(['Ride', 'VirtualRide', 'EBikeRide']);
const WALKS = new Set(['Walk', 'Hike']);
const LIFTS = new Set(['WeightTraining', 'Workout', 'Crossfit']);

export const toMiles = (m: number) => +(m / MILE).toFixed(2);

export const fmtSeconds = (sec: number) => {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};

/** Strava running cadence is per leg; the app (and Coros) use steps per minute. */
export const toSpm = (c?: number) => (c ? Math.round(c < 120 ? c * 2 : c) : undefined);

// ------------------------------------------------------------------ matching (pure)

export interface SyncResult {
  program: Program;
  logs: Record<string, SessionLog>;
  imported: Record<string, string>;
  /** Sessions that were Zone 2 checks, so the caller can fetch laps for them. */
  z2: { sessionId: string; activityId: number; time: CheckpointTime }[];
  messages: string[];
  runs: number;
}

const dayIndex = (settings: Settings, isoDate: string) =>
  Math.round((parseISO(isoDate).getTime() - parseISO(settings.startDate).getTime()) / 86400000);

const fill = <T extends object>(cur: T | undefined, next: T): T => {
  // Values already typed in by hand win over imported ones.
  const out = { ...next, ...(cur ?? {}) } as Record<string, unknown>;
  for (const [k, v] of Object.entries(cur ?? {})) if (v === '' || v === undefined) out[k] = (next as Record<string, unknown>)[k];
  return out as T;
};

/**
 * Logs Strava activities against the plan.
 * - Runs go to the planned run that day. If that day has none, the closest unlogged run within
 *   two days (same week) is moved to the day you actually ran. Otherwise an "Extra run" is added.
 * - Rides, walks and gym sessions tick off a matching spin, walk or strength session that day.
 * Already-imported activities are skipped, and anything typed in by hand is kept.
 */
export function matchActivities(
  program: Program,
  logs: Record<string, SessionLog>,
  settings: Settings,
  imported: Record<string, string>,
  activities: StravaActivity[],
): SyncResult {
  const weeks = program.weeks.map((w) => ({ ...w, days: w.days.map((d) => ({ sessions: [...d.sessions] })) }));
  const nextLogs = { ...logs };
  const done: Record<string, string> = {};
  const z2: SyncResult['z2'] = [];
  const messages: string[] = [];
  let runs = 0;
  const touched = new Set<number>();

  const linked = (s: Session) => !!nextLogs[s.id]?.strava;
  const sorted = [...activities].sort((a, b) => a.start.localeCompare(b.start));

  for (const a of sorted) {
    if (imported[a.id] || done[a.id]) continue;
    const idx = dayIndex(settings, a.start.slice(0, 10));
    const wi = Math.floor(idx / 7);
    const day = idx - wi * 7;
    const week = weeks[wi];
    if (idx < 0 || !week) {
      done[a.id] = '-';
      continue;
    }
    const stamp = { id: a.id, name: a.name, at: a.start };

    if (RUNS.has(a.sport)) {
      const miles = toMiles(a.distance);
      let pick: { s: Session; d: number } | undefined;
      let best = Infinity;
      week.days.forEach((d, di) => {
        const gap = Math.abs(di - day);
        if (gap > 2) return;
        for (const s of d.sessions) {
          if (!s.run || linked(s)) continue;
          const l = nextLogs[s.id];
          if (gap > 0 && (l?.done || l?.skipped)) continue; // don't steal a run logged on another day
          const score = gap * 10 + Math.abs(s.run.miles - miles);
          if (score < best) {
            best = score;
            pick = { s, d: di };
          }
        }
      });

      let session: Session;
      if (pick) {
        session = pick.s;
        if (pick.d !== day) {
          week.days[pick.d].sessions = week.days[pick.d].sessions.filter((x) => x.id !== session.id);
          week.days[day].sessions = [...week.days[day].sessions.filter((x) => x.pillar !== 'rest'), session];
          messages.push(`${DOW[pick.d]}'s ${session.title.toLowerCase()} moved to ${DOW[day]}, when you ran it`);
        }
      } else {
        session = {
          id: `${week.id}-d${day}-strava-${a.id}`,
          key: 'run-extra',
          pillar: 'run',
          title: `Extra run ${+miles.toFixed(1)} mi`,
          subtitle: a.name,
          run: { miles: +miles.toFixed(1), kind: 'easy', hr: EASY_HR },
          items: [],
          optional: true,
          edited: true,
        };
        week.days[day].sessions = [...week.days[day].sessions.filter((x) => x.pillar !== 'rest'), session];
        messages.push(`Added an extra ${+miles.toFixed(1)} mi run on ${DOW[day]}`);
      }

      const cur = nextLogs[session.id];
      nextLogs[session.id] = {
        ...cur,
        done: true,
        skipped: false,
        at: cur?.at ?? a.start,
        strava: stamp,
        run: fill(cur?.run, {
          miles: String(miles),
          minutes: fmtSeconds(a.moving),
          avgHr: a.hr ? String(Math.round(a.hr)) : undefined,
          cadence: toSpm(a.cadence) ? String(toSpm(a.cadence)) : undefined,
          elev: a.elev !== undefined ? String(Math.round(a.elev * 3.28084)) : undefined,
        }),
      };
      if (session.run?.kind === 'z2check' && [4, 8, 12].includes(week.num))
        z2.push({ sessionId: session.id, activityId: a.id, time: `w${week.num}` as CheckpointTime });
      done[a.id] = session.id;
      runs++;
      continue;
    }

    if (LIFTS.has(a.sport)) {
      // Strength: that day's strength session, or the nearest unlogged one this week (moved to today).
      const named = workoutFromName(a.name);
      let pick: { s: Session; d: number } | undefined;
      let best = Infinity;
      week.days.forEach((d, di) => {
        const gap = Math.abs(di - day);
        if (gap > 3) return;
        for (const s of d.sessions) {
          if (s.pillar !== 'strength' || linked(s) || nextLogs[s.id]?.skipped || (gap > 0 && nextLogs[s.id]?.done)) continue;
          // Prefer the day that planned this very workout, then the closest day.
          const score = gap + (named && s.strava && s.strava.workout !== named.key ? 3 : 0);
          if (score < best) {
            best = score;
            pick = { s, d: di };
          }
        }
      });
      if (!pick) {
        done[a.id] = '-';
        continue;
      }
      let session = pick.s;
      const wo = named;
      if (session.strava && wo && wo.key !== session.strava.workout) {
        session = { ...session, title: wo.name, subtitle: wo.focus, strava: { workout: wo.key }, edited: true };
        messages.push(`Strength logged as ${wo.name}`);
      }
      week.days[pick.d].sessions = week.days[pick.d].sessions.filter((x) => x.id !== pick!.s.id);
      week.days[day].sessions = [...week.days[day].sessions.filter((x) => x.pillar !== 'rest' || pick!.d === day), session];
      if (pick.d !== day) messages.push(`${DOW[pick.d]}'s strength moved to ${DOW[day]}, when you did it`);
      touched.add(wi);
      nextLogs[session.id] = {
        ...nextLogs[session.id],
        done: true,
        skipped: false,
        at: nextLogs[session.id]?.at ?? a.start,
        strava: { ...stamp, mins: Math.round(a.moving / 60), hr: a.hr ? Math.round(a.hr) : undefined },
      };
      done[a.id] = session.id;
      continue;
    }

    // Cross-training: only tick off something already planned that day.
    const want = RIDES.has(a.sport) ? 'spin' : WALKS.has(a.sport) ? 'walk' : undefined;
    const match = want ? week.days[day].sessions.find((s) => !linked(s) && !nextLogs[s.id]?.done && s.key === want) : undefined;
    if (match) {
      nextLogs[match.id] = { ...nextLogs[match.id], done: true, skipped: false, at: nextLogs[match.id]?.at ?? a.start, strava: stamp };
      done[a.id] = match.id;
    } else done[a.id] = '-';
  }

  // A strength day that changed workout (or got done) shifts what the week's other days need.
  for (const wi of touched) weeks[wi] = retopWeek(weeks[wi], nextLogs);

  return { program: { ...program, weeks }, logs: nextLogs, imported: done, z2, messages, runs };
}

/**
 * Zone 2 check pace from laps: the 3 consecutive ~1-mile laps whose heart rate sits in or near
 * 137–141 bpm, closest to 139. Returns undefined when the laps don't look like a check.
 */
export function z2FromLaps(laps: Lap[]): { pace: string; hr: number } | undefined {
  let best: { pace: number; hr: number; off: number } | undefined;
  for (let i = 0; i + 3 <= laps.length; i++) {
    const w = laps.slice(i, i + 3);
    if (w.some((l) => !l.hr || l.distance < 1400 || l.distance > 1800)) continue;
    if (w.some((l) => l.hr! < 134 || l.hr! > 144)) continue;
    const time = w.reduce((s, l) => s + l.moving, 0);
    const dist = w.reduce((s, l) => s + l.distance, 0);
    const hr = w.reduce((s, l) => s + l.hr! * l.moving, 0) / time;
    const off = Math.abs(hr - 139);
    if (!best || off < best.off) best = { pace: time / 60 / (dist / MILE), hr, off };
  }
  return best && { pace: fmtPace(best.pace), hr: Math.round(best.hr) };
}

export const z2Key: CheckpointKey = 'z2pace';
