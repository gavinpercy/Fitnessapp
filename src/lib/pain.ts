import type { DailyCheck, PainSite, RunLog, Session, SessionLog, Settings, Week } from '../types';
import { addDays, parseISO, toISO } from './dates';

export const PAIN_SITES: { key: PainSite; label: string; short: string; hint: string }[] = [
  { key: 'shin', label: 'Shins', short: 'Shin', hint: 'Inside edge of the shin bone' },
  { key: 'hip', label: 'Outer hip (TFL)', short: 'Outer hip', hint: 'Front-outside of the hip, below the hip bone' },
  { key: 'glute', label: 'Glute med', short: 'Glute med', hint: 'Side of the butt, above the hip joint' },
];

export const zoneOf = (n?: number) => (n === undefined ? undefined : n <= 2 ? 'good' : n <= 5 ? 'warn' : 'bad');

/** Worst pain on a run, any site (falls back to the older shin-only field). */
export const runPainMax = (r?: RunLog) => {
  if (!r) return undefined;
  const v = [r.shin, ...Object.values(r.pain ?? {}).map((p) => p?.lvl)].filter((x): x is number => x !== undefined);
  return v.length ? Math.max(...v) : undefined;
};

export const runPainAt = (r: RunLog | undefined, site: PainSite) => (site === 'shin' ? r?.pain?.shin?.lvl ?? r?.shin : r?.pain?.[site]?.lvl);

/** Earliest mile any pain began on a run. */
export const painOnset = (r?: RunLog) => {
  const m = Object.values(r?.pain ?? {})
    .filter((p) => p && p.lvl >= 3 && p.mile !== undefined)
    .map((p) => p!.mile!);
  return m.length ? Math.min(...m) : undefined;
};

/** Worst pain for a site in a week, from runs and morning checks. */
export function weekPain(w: Week, wi: number, logs: Record<string, SessionLog>, daily: Record<string, DailyCheck>, settings: Settings, site: PainSite) {
  let m: number | undefined;
  const bump = (v?: number) => {
    if (v !== undefined) m = Math.max(m ?? 0, v);
  };
  for (const d of w.days) for (const s of d.sessions) bump(runPainAt(logs[s.id]?.run, site));
  const start = addDays(parseISO(settings.startDate), wi * 7);
  for (let i = 0; i < 7; i++) bump(daily[toISO(addDays(start, i))]?.pain?.[site]);
  return m;
}

export interface Verdict {
  zone: 'good' | 'warn' | 'bad';
  title: string;
  lines: string[];
  shorten?: { session: Session; miles: number };
  skip?: Session;
}

/** Today's call from the morning check, applied to what's planned. */
export function verdictFor(check: DailyCheck, todays: Session[]): Verdict {
  const shin = check.pain.shin ?? 0;
  const hip = Math.max(check.pain.hip ?? 0, check.pain.glute ?? 0);
  const worst = Math.max(shin, hip);
  const run = todays.find((s) => s.run);
  const lift = todays.find((s) => s.pillar === 'strength');
  const lines: string[] = [];

  if (worst >= 6) {
    if (run) lines.push(`No run today. An easy spin or walk is fine if it's pain-free.`);
    if (lift) lines.push('Strength: upper body and core only, nothing that hurts.');
    lines.push("Sharp, one-spot pain or still 6+ tomorrow: get it looked at.");
    return { zone: 'bad', title: 'Rest the sore area today', lines, skip: run };
  }
  if (worst >= 3) {
    let shorten: Verdict['shorten'];
    if (run) {
      const miles = Math.max(2, Math.round(run.run!.miles * 0.75));
      if (miles < run.run!.miles) shorten = { session: run, miles };
      if (hip >= 3) {
        lines.push(`Do the 5-min hip activation first, run flat, and keep cadence 170+.`);
        lines.push(run.run!.kind === 'long' ? `Cap the long run at ${miles} mi, or stop as soon as the hip goes past 3/10.` : `Cut to ${miles} mi if it builds.`);
      }
      if (shin >= 3) lines.push(`Shins: shorten to ${miles} mi on soft, flat ground.`);
    }
    if (lift) lines.push(shin >= 3 ? 'Strength: skip jumps and hops today.' : 'Strength: do the glute med top-up; go light on single-leg work on the sore side.');
    if (!run && !lift) lines.push('Mobility and an easy walk today. Re-check tomorrow.');
    return { zone: 'warn', title: 'Train, but adjust', lines, shorten };
  }
  lines.push(run || lift ? 'Train as planned.' : 'Recovery day: enjoy it.');
  if (run?.run?.kind === 'long') lines.push('Hip activation before you go; it is inside the run card.');
  return { zone: 'good', title: 'Good to go', lines };
}
