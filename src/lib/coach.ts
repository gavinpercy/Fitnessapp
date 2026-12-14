import type { DailyCheck, HalfStats, Program, RunAnalysis, RunKind, Session, SessionLog, Settings, Week } from '../types';
import { addDays, parseDuration, parseISO, toISO, today } from './dates';
import { toSpm } from './strava';
import { painOnset, runPainMax, PAIN_SITES } from './pain';

// ------------------------------------------------------------------ zones & targets

/** Upper bounds of zones 1–4, from Gavin's Strava heart-rate zones. Zone 5 is 161+. */
export const HR_ZONES = [133, 143, 152, 160];
export const ZONE_LABELS = ['Z1 ≤133', 'Z2 134–143', 'Z3 144–152', 'Z4 153–160', 'Z5 161+'];
export const ZONE_COLORS = ['#6E7885', '#2BB3A3', '#E2B54A', '#EE7044', '#E5484D'];
/** The plan's easy ceiling. */
export const EASY_CAP = 145;
export const CADENCE_TARGET = { lo: 170, hi: 176, goal: 173 };

/** Runs that are meant to be easy. Steady and Zone 2 checks are judged on their own terms. */
export const EASY_KINDS: RunKind[] = ['easy', 'long', 'recovery', 'strides', 'hills'];

/**
 * Where the block starts from, measured from Strava (Jun–Dec 2026). These are fixed reference
 * points so the app can show change against them.
 */
export const BASELINE = {
  cadence: 165,
  cadenceNote: 'Easy runs, Jun–Dec 2026',
  marathon: {
    firstHalf: '2:17:37',
    secondHalf: '2:42:35',
    slowdown: 18,
    cadence: [173, 156] as const,
    note: 'SATX Marathon, Dec 6: HR fell late while pace and cadence collapsed — legs, not lungs.',
  },
  longRunHr: 'Nov 21, 12 mi: avg 153 bpm (Z4), drifting 147 → 157',
  pain: 'Outer hip (TFL / glute med) pain on runs over ~10 mi; marathon fell apart at mi 17',
  longShare: '45–50% of the week (e.g. 18 of 36 mi)',
  ramp: 'Weekly miles jumped up to +450% after a down week (6 → 34 mi)',
};

// ------------------------------------------------------------------ stream analysis

export interface Streams {
  t: number[];
  hr?: number[];
  cad?: number[];
  v?: number[];
  m?: number[];
}

const MILE = 1609.344;
const zoneOf = (hr: number) => {
  const i = HR_ZONES.findIndex((b) => hr <= b);
  return i === -1 ? 4 : i;
};

/** Time in zones and first-half vs second-half for one run. Pure. */
export function analyzeStreams(s: Streams): RunAnalysis {
  const rows: { dt: number; hr?: number; cad?: number; v?: number }[] = [];
  for (let i = 1; i < s.t.length; i++) {
    const dt = s.t[i] - s.t[i - 1];
    if (dt <= 0 || dt > 120) continue; // paused
    if (s.m && !s.m[i]) continue;
    const hr = s.hr?.[i];
    const cad = s.cad?.[i] ? toSpm(s.cad[i]) : undefined;
    rows.push({ dt, hr: hr && hr > 40 ? hr : undefined, cad: cad && cad >= 120 ? cad : undefined, v: s.v?.[i] });
  }
  const out: RunAnalysis = {};
  const hrTime = rows.reduce((a, r) => a + (r.hr ? r.dt : 0), 0);
  if (hrTime > 0) {
    const z = [0, 0, 0, 0, 0];
    let easy = 0;
    for (const r of rows)
      if (r.hr) {
        z[zoneOf(r.hr)] += r.dt;
        if (r.hr <= EASY_CAP) easy += r.dt;
      }
    out.zones = z.map(Math.round);
    out.easyPct = Math.round((easy / hrTime) * 100);
  }

  const total = rows.reduce((a, r) => a + r.dt, 0);
  if (total >= 40 * 60) {
    const warm = 10 * 60;
    const mid = warm + (total - warm) / 2;
    const halves: (typeof rows)[] = [[], []];
    let t = 0;
    for (const r of rows) {
      t += r.dt;
      if (t <= warm) continue;
      halves[t <= mid ? 0 : 1].push(r);
    }
    const stats = (h: typeof rows): HalfStats => {
      const avg = (f: (r: (typeof rows)[number]) => number | undefined) => {
        let w = 0;
        let sum = 0;
        for (const r of h) {
          const v = f(r);
          if (v === undefined) continue;
          w += r.dt;
          sum += v * r.dt;
        }
        return w ? sum / w : undefined;
      };
      const v = avg((r) => r.v);
      return {
        pace: v && v > 0.5 ? +(MILE / v / 60).toFixed(2) : undefined,
        hr: round1(avg((r) => r.hr)),
        cad: round1(avg((r) => r.cad)),
      };
    };
    out.h1 = stats(halves[0]);
    out.h2 = stats(halves[1]);
    const { h1, h2 } = out;
    if (h1.pace && h2.pace && h1.hr && h2.hr) {
      const ef1 = 1 / h1.pace / h1.hr;
      const ef2 = 1 / h2.pace / h2.hr;
      out.decoupling = +(((ef1 - ef2) / ef1) * 100).toFixed(1);
    }
  }
  return out;
}

const round1 = (v?: number) => (v === undefined ? undefined : Math.round(v * 10) / 10);

// ------------------------------------------------------------------ gathering runs

export interface RunRow {
  date: string;
  week: Week;
  wi: number;
  session: Session;
  log: SessionLog;
  kind: RunKind;
  miles: number;
  minutes?: number;
  hr?: number;
  cad?: number;
  an?: RunAnalysis;
}

/** Every completed run, oldest first. */
export function collectRuns(program: Program, logs: Record<string, SessionLog>, settings: Settings): RunRow[] {
  const start = parseISO(settings.startDate);
  const out: RunRow[] = [];
  program.weeks.forEach((week, wi) =>
    week.days.forEach((d, di) =>
      d.sessions.forEach((session) => {
        const log = logs[session.id];
        if (!session.run || !log?.done) return;
        const r = log.run ?? {};
        const miles = parseFloat(r.miles ?? '');
        const hr = parseFloat(r.avgHr ?? '');
        const cad = parseFloat(r.cadence ?? '');
        out.push({
          date: toISO(addDays(start, wi * 7 + di)),
          week,
          wi,
          session,
          log,
          kind: session.run.kind,
          miles: Number.isFinite(miles) ? miles : session.run.miles,
          minutes: parseDuration(r.minutes),
          hr: Number.isFinite(hr) ? hr : undefined,
          cad: Number.isFinite(cad) ? cad : undefined,
          an: r.an,
        });
      }),
    ),
  );
  return out;
}

const isLong = (r: RunRow) => r.kind === 'long' || (r.minutes ?? 0) >= 75;

/** % of easy-run time at or under the easy ceiling, time-weighted. Falls back to average HR. */
export function easyShare(runs: RunRow[]): number | undefined {
  let w = 0;
  let sum = 0;
  for (const r of runs) {
    if (!EASY_KINDS.includes(r.kind)) continue;
    const weight = r.minutes ?? r.miles * 12;
    let pct: number | undefined = r.an?.easyPct;
    if (pct === undefined && r.hr) pct = r.hr <= EASY_CAP ? 100 : 0;
    if (pct === undefined) continue;
    w += weight;
    sum += pct * weight;
  }
  return w ? Math.round(sum / w) : undefined;
}

export function avgCadence(runs: RunRow[]): number | undefined {
  const c = runs.filter((r) => EASY_KINDS.includes(r.kind) && r.cad).map((r) => r.cad!);
  return c.length ? Math.round(c.reduce((a, b) => a + b, 0) / c.length) : undefined;
}

export const cadenceHold = (an?: RunAnalysis) =>
  an?.h1?.cad !== undefined && an?.h2?.cad !== undefined ? +(an.h2.cad - an.h1.cad).toFixed(1) : undefined;

export const longRuns = (runs: RunRow[]) => runs.filter((r) => isLong(r) && r.an?.decoupling !== undefined);

// ------------------------------------------------------------------ focus areas

export type Status = 'good' | 'watch' | 'fix' | 'none';

export interface Focus {
  key: 'pain' | 'easy' | 'cadence' | 'durability' | 'load';
  title: string;
  value: string;
  unit?: string;
  target: string;
  status: Status;
  /** One line: what to do about it. */
  cue: string;
  baseline: string;
}

const milesBetween = (runs: RunRow[], from: Date, to: Date) => {
  const a = toISO(from);
  const b = toISO(to);
  return runs.filter((r) => r.date >= a && r.date <= b).reduce((s, r) => s + r.miles, 0);
};

export function focusAreas(
  program: Program,
  logs: Record<string, SessionLog>,
  settings: Settings,
  now = today(),
  daily: Record<string, DailyCheck> = {},
): Focus[] {
  const runs = collectRuns(program, logs, settings).filter((r) => r.date <= toISO(now));
  const recent = runs.filter((r) => r.date > toISO(addDays(now, -14)));
  const out: Focus[] = [];

  // 0. Pain-free distance: the whole point of the block.
  const rated = runs.filter((r) => r.date > toISO(addDays(now, -21)) && runPainMax(r.log.run) !== undefined);
  const free = rated.filter((r) => runPainMax(r.log.run)! <= 2);
  const freeMax = free.length ? Math.max(...free.map((r) => r.miles)) : undefined;
  const dailyWorst = Object.entries(daily)
    .filter(([d, c]) => d > toISO(addDays(now, -14)) && d <= toISO(now) && c.at)
    .flatMap(([, c]) => Object.values(c.pain).filter((v): v is number => v !== undefined));
  const worst = Math.max(-1, ...recent.map((r) => runPainMax(r.log.run) ?? -1), ...dailyWorst);
  const lastOnset = [...rated].reverse().find((r) => painOnset(r.log.run) !== undefined);
  const where = lastOnset
    ? PAIN_SITES.filter((p) => (lastOnset.log.run?.pain?.[p.key]?.lvl ?? 0) >= 3).map((p) => p.short.toLowerCase()).join(' & ')
    : '';
  out.push({
    key: 'pain',
    title: 'Pain-free distance',
    value: freeMax === undefined ? '–' : `${+freeMax.toFixed(1)}`,
    unit: freeMax === undefined ? undefined : 'mi',
    target: 'Long runs past 10 mi with shins & outer hip ≤2/10',
    status: worst < 0 ? 'none' : worst >= 6 ? 'fix' : worst >= 3 ? 'watch' : 'good',
    cue:
      worst < 0
        ? 'Log pain after runs (and the morning check) to see this.'
        : lastOnset
          ? `Last flare: ${where} from mile ${painOnset(lastOnset.log.run)}. Goal: push that mile later, then gone.`
          : worst <= 2
            ? 'No flare-ups in 2 weeks. Keep the glute med work going.'
            : 'Some pain this fortnight: keep the hip top-ups and hold the long run until it settles.',
    baseline: BASELINE.pain,
  });

  // 1. Easy means easy
  const easy = easyShare(recent);
  out.push({
    key: 'easy',
    title: 'Easy means easy',
    value: easy === undefined ? '–' : `${easy}`,
    unit: easy === undefined ? undefined : '%',
    target: `≥80% of easy-run time ≤${EASY_CAP} bpm`,
    status: easy === undefined ? 'none' : easy >= 80 ? 'good' : easy >= 60 ? 'watch' : 'fix',
    cue:
      easy === undefined
        ? 'Sync a run with heart rate to see this.'
        : easy >= 80
          ? 'Aerobic base work is on target. Keep it boring.'
          : 'Slow down or walk the hills until HR settles under 145. Ego off.',
    baseline: BASELINE.longRunHr,
  });

  // 2. Cadence
  const lastFive = runs.filter((r) => EASY_KINDS.includes(r.kind) && r.cad).slice(-5);
  const cad = avgCadence(lastFive);
  out.push({
    key: 'cadence',
    title: 'Cadence',
    value: cad === undefined ? '–' : `${cad}`,
    unit: cad === undefined ? undefined : 'spm',
    target: `${CADENCE_TARGET.lo}–${CADENCE_TARGET.hi} spm on easy runs`,
    status: cad === undefined ? 'none' : cad >= CADENCE_TARGET.lo + 1 ? 'good' : cad >= 167 ? 'watch' : 'fix',
    cue:
      cad === undefined
        ? 'Comes from your watch via Strava, or type it in after a run.'
        : cad >= CADENCE_TARGET.lo + 1
          ? 'Quicker, shorter steps are sticking — less load per stride on the shins.'
          : `Metronome at ${Math.min(cad + 4, CADENCE_TARGET.goal)} spm for the first 10 min, then hold the rhythm.`,
    baseline: `${BASELINE.cadence} spm · ${BASELINE.cadenceNote}`,
  });

  // 3. Durability: did the long run hold together?
  const lr = longRuns(runs).slice(-1)[0];
  const dec = lr?.an?.decoupling;
  const hold = cadenceHold(lr?.an);
  out.push({
    key: 'durability',
    title: 'Late-run durability',
    value: dec === undefined ? '–' : `${dec > 0 ? '+' : ''}${dec}`,
    unit: dec === undefined ? undefined : '%',
    target: 'Pace:HR drift <5%, cadence holds within 2 spm',
    status: dec === undefined ? 'none' : dec < 5 && (hold === undefined || hold > -2) ? 'good' : dec < 10 && (hold === undefined || hold > -4) ? 'watch' : 'fix',
    cue:
      dec === undefined
        ? 'Measured on long runs synced from Strava (75 min+).'
        : dec < 5
          ? `Last long run held together${hold !== undefined ? ` (cadence ${hold >= 0 ? '+' : ''}${hold} spm late)` : ''}.`
          : 'Start slower, fuel every 30–40 min, and keep the step quick when it gets hard.',
    baseline: `Marathon 2nd half ${BASELINE.marathon.slowdown}% slower · cadence ${BASELINE.marathon.cadence[0]} → ${BASELINE.marathon.cadence[1]}`,
  });

  // 4. Load: last 7 days vs the 4 weeks before, and the long run's share
  const acute = milesBetween(runs, addDays(now, -6), now);
  const chronicDays = Math.min(28, Math.round((now.getTime() - parseISO(settings.startDate).getTime()) / 86400000) - 6);
  const chronic = chronicDays >= 14 ? (milesBetween(runs, addDays(now, -6 - chronicDays), addDays(now, -7)) / chronicDays) * 7 : undefined;
  // A ratio against a near-empty history is noise; wait for a real base.
  const ratio = chronic !== undefined && chronic >= 8 ? acute / chronic : undefined;
  const week7 = runs.filter((r) => r.date > toISO(addDays(now, -7)));
  const longest = Math.max(0, ...week7.map((r) => r.miles));
  const share = acute >= 8 ? Math.round((longest / acute) * 100) : undefined;
  const loadStatus: Status =
    ratio === undefined && share === undefined
      ? 'none'
      : (ratio ?? 1) > 1.5 || (share ?? 0) > 50
        ? 'fix'
        : (ratio ?? 1) > 1.3 || (share ?? 0) > 40
          ? 'watch'
          : 'good';
  out.push({
    key: 'load',
    title: 'Load ramp',
    value: ratio === undefined ? `${Math.round(acute)}` : `${ratio.toFixed(1)}×`,
    unit: ratio === undefined ? 'mi / 7 d' : undefined,
    target: 'Last 7 days ≤1.3× your 4-week average · long run ≤40% of week',
    status: loadStatus,
    cue:
      ratio === undefined && share === undefined
        ? 'Needs a couple of weeks of runs before the ratio means much.'
        : loadStatus === 'good'
          ? `Steady build${share !== undefined ? ` · long run ${share}% of the week` : ''}. This is how shins adapt.`
          : (ratio ?? 1) > 1.3
            ? 'Miles jumped faster than your legs adapt. Hold next week flat.'
            : `Long run is ${share}% of the week — spread the miles across more days.`,
    baseline: `${BASELINE.longShare}`,
  });

  return out;
}

/** Weekly series for the Progress charts. */
export function weeklySeries(program: Program, logs: Record<string, SessionLog>, settings: Settings) {
  const runs = collectRuns(program, logs, settings);
  return program.weeks.map((w, wi) => {
    const rs = runs.filter((r) => r.wi === wi);
    return { week: w, label: w.short, easy: easyShare(rs), cadence: avgCadence(rs) };
  });
}

export const STATUS_COLOR: Record<Status, string> = {
  good: 'var(--good)',
  watch: 'var(--warn)',
  fix: 'var(--bad)',
  none: 'var(--text-3)',
};
export const STATUS_LABEL: Record<Status, string> = { good: 'On track', watch: 'Watch', fix: 'Focus', none: 'No data' };

// ------------------------------------------------------------------ fitness from every easy run

/** Plain easy running: steady effort, so pace vs heart rate is a fair fitness read. */
const STEADY_EASY: RunKind[] = ['easy', 'long', 'recovery'];
export const FIT_HR = 139;

/**
 * Estimated pace at 139 bpm from a run's average pace and heart rate (assumes speed scales with
 * heart rate over a small range). An estimate — the Zone 2 checks in weeks 4/8/12 confirm it.
 */
export const paceAtFitHr = (r: RunRow) => {
  if (!STEADY_EASY.includes(r.kind) || !r.minutes || !r.miles || !r.hr || r.hr < 120 || r.hr > 155) return undefined;
  const pace = r.minutes / r.miles;
  if (pace < 7 || pace > 18) return undefined;
  return (pace * r.hr) / FIT_HR;
};

export function fitnessByWeek(program: Program, runs: RunRow[]) {
  return program.weeks.map((w, wi) => {
    const v = runs.filter((r) => r.wi === wi).map(paceAtFitHr).filter((x): x is number => x !== undefined);
    return { label: w.short, week: w, y: v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined };
  });
}

// ------------------------------------------------------------------ the three questions

export interface Answer {
  key: 'consistent' | 'fitter' | 'durable';
  q: string;
  value: string;
  unit?: string;
  sub: string;
  status: Status;
  spark: (number | undefined)[];
  /** Higher is better for the sparkline? */
  up: boolean;
}

const RANK: Record<Status, number> = { fix: 0, watch: 1, good: 2, none: 3 };
export const worse = (a: Status, b: Status): Status => (RANK[a] <= RANK[b] ? a : b);

export function answers(
  program: Program,
  logs: Record<string, SessionLog>,
  settings: Settings,
  daily: Record<string, DailyCheck>,
  z2Start = '12:09',
  now = today(),
): Answer[] {
  const focus = focusAreas(program, logs, settings, now, daily);
  const f = (k: Focus['key']) => focus.find((x) => x.key === k)!;
  const runs = collectRuns(program, logs, settings).filter((r) => r.date <= toISO(now));
  const start = parseISO(settings.startDate);
  const todayISO = toISO(now);

  // 1. Consistent: planned sessions done so far (today counts once it's ticked).
  let planned = 0;
  let done = 0;
  const weekPct: (number | undefined)[] = [];
  program.weeks.forEach((w, wi) => {
    let p = 0;
    let d = 0;
    w.days.forEach((day, di) => {
      const iso = toISO(addDays(start, wi * 7 + di));
      if (iso > todayISO) return;
      for (const s of day.sessions) {
        if (s.optional || !['run', 'strength', 'mobility'].includes(s.pillar)) continue;
        const isDone = !!logs[s.id]?.done;
        if (iso === todayISO && !isDone) continue;
        p++;
        if (isDone) d++;
      }
    });
    planned += p;
    done += d;
    weekPct.push(p ? Math.round((d / p) * 100) : undefined);
  });
  const pct = planned ? Math.round((done / planned) * 100) : undefined;
  const load = f('load');
  const consStatus: Status = pct === undefined ? 'none' : worse(pct >= 85 ? 'good' : pct >= 70 ? 'watch' : 'fix', load.status === 'none' ? 'good' : load.status);

  // 2. Fitter: estimated pace at 139 bpm, last 2 weeks vs where you started.
  const base = parsePaceStr(z2Start) ?? 12.15;
  const recentFit = runs.filter((r) => r.date > toISO(addDays(now, -14))).map(paceAtFitHr).filter((x): x is number => x !== undefined);
  const fit = recentFit.length ? recentFit.reduce((a, b) => a + b, 0) / recentFit.length : undefined;
  const delta = fit === undefined ? undefined : (fit - base) * 60; // seconds per mile, negative = faster
  const cad = f('cadence');
  const easy = f('easy');
  const fitStatus: Status = delta === undefined ? 'none' : delta <= 5 ? 'good' : delta <= 20 ? 'watch' : 'fix';
  const sign = (s: number) => (s < 0 ? '−' : '+');
  const mmss = (s: number) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.round(Math.abs(s) % 60)).padStart(2, '0')}`;

  // 3. Durable: pain-free distance, and whether long runs hold together.
  const pain = f('pain');
  const dur = f('durability');

  return [
    {
      key: 'consistent',
      q: 'Am I consistent?',
      value: pct === undefined ? '–' : `${pct}`,
      unit: pct === undefined ? undefined : '%',
      sub: pct === undefined ? 'Starts counting from your first planned session.' : `${done} of ${planned} planned sessions so far · load ${load.value}${load.unit ? ` ${load.unit}` : ''}`,
      status: consStatus,
      spark: weekPct,
      up: true,
    },
    {
      key: 'fitter',
      q: 'Am I getting fitter?',
      value: delta === undefined ? '–' : `${sign(delta)}${mmss(delta)}`,
      unit: delta === undefined ? undefined : '/mi',
      sub:
        delta === undefined
          ? 'Needs a few easy runs with heart rate.'
          : `Pace at ${FIT_HR} bpm vs ${z2Start} at the start${cad.value !== '–' ? ` · cadence ${cad.value}` : ''}${easy.value !== '–' ? ` · ${easy.value}% easy` : ''}`,
      // Pace leads; cadence or easy-HR problems cap it at "watch" (they're habits, not fitness).
      status: fitStatus === 'none' ? 'none' : cad.status === 'fix' || easy.status === 'fix' ? worse(fitStatus, 'watch') : fitStatus,
      spark: fitnessByWeek(program, runs).map((x) => x.y),
      up: false,
    },
    {
      key: 'durable',
      q: 'Am I more durable?',
      value: pain.value,
      unit: pain.value === '–' ? undefined : 'mi pain-free',
      sub: pain.value === '–' ? 'Log pain after runs and do the morning check.' : `${pain.cue}${dur.value !== '–' ? ` · long-run drift ${dur.value}%` : ''}`,
      status: dur.status === 'none' ? pain.status : worse(pain.status, dur.status),
      spark: program.weeks.map((_, wi) => {
        const free = runs.filter((r) => r.wi === wi && runPainMax(r.log.run) !== undefined && runPainMax(r.log.run)! <= 2).map((r) => r.miles);
        return free.length ? Math.max(...free) : undefined;
      }),
      up: true,
    },
  ];
}

const parsePaceStr = (s?: string) => {
  const m = s?.match(/^(\d+):(\d{2})$/);
  return m ? +m[1] + +m[2] / 60 : undefined;
};
