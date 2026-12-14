import type { DailyCheck, Session, Week } from '../types';
import { useStore, pillarCounts, plannedMiles, loggedMiles } from '../store';
import { useUI } from '../ui';
import { locate } from '../lib/plan';
import { addDays } from '../lib/dates';
import { PHASE_INFO } from '../data/program';
import { workoutByKey } from '../data/stravaStrength';
import { focusAreas, STATUS_COLOR, type Focus } from '../lib/coach';
import { PAIN_SITES, verdictFor, type Verdict } from '../lib/pain';
import { sessionMeta } from './SessionCard';
import { BodyMap } from './Pain';
import { PainScale } from './common';
import { Icon, PILLAR_ICON } from './Icon';

const ZC = { good: 'var(--good)', warn: 'var(--warn)', bad: 'var(--bad)' } as const;

/** The single most useful line for today, after the morning call. */
function cueFor(v: Verdict | undefined, todays: Session[], focus: Focus[], week: Week): { text: string; color: string; toProgress?: boolean } | undefined {
  if (v && v.zone !== 'good') return undefined; // the call itself is the cue
  const run = todays.find((s) => s.run);
  const lift = todays.find((s) => s.pillar === 'strength');
  if (run?.run && (run.run.kind === 'long' || run.run.miles >= 8))
    return {
      text: `Long run: 5-min hip activation first (it's in the run card). If the outer hip starts, note the mile.${run.run.miles >= 10 ? ' Past your old 10-mile pain point: even pacing.' : ''}`,
      color: 'var(--strength)',
    };
  if (lift?.strava) {
    const wo = workoutByKey(lift.strava.workout);
    const extra = lift.items.length;
    return { text: `${wo?.name} in Strava${extra ? `, then the ${extra}-exercise top-up` : ''}. Single-leg moves: start on your weaker side.`, color: 'var(--strength)' };
  }
  const worst = focus.find((f) => f.status === 'fix') ?? focus.find((f) => f.status === 'watch');
  if (worst) return { text: `${worst.title}: ${worst.cue}`, color: STATUS_COLOR[worst.status], toProgress: true };
  if (run) return { text: `Easy means 125–145 bpm. Do the 5-min pre-run routine first.`, color: 'var(--run)' };
  if (week.num <= 0) return { text: 'Recovery: walks and mobility keep things moving while the legs rebuild.', color: 'var(--mobility)' };
  return { text: 'Recovery day. Mobility and a walk if you feel like it.', color: 'var(--mobility)' };
}

export function TodayBrief({ week, day, todays, date }: { week: Week; day: number; todays: Session[]; date: string }) {
  const program = useStore((s) => s.program);
  const settings = useStore((s) => s.settings);
  const logs = useStore((s) => s.logs);
  const daily = useStore((s) => s.daily);
  const checkIns = useStore((s) => s.checkIns);
  const toggleDone = useStore((s) => s.toggleDone);
  const setDaily = useStore((s) => s.setDaily);
  const updateSession = useStore((s) => s.updateSession);
  const patchLog = useStore((s) => s.patchLog);
  const moveSession = useStore((s) => s.moveSession);
  const { openSession, openCheckIn, showPlanWeek, setTab } = useUI();

  const check = daily[date];
  const checked = !!check?.at;
  const draft: DailyCheck = check ?? { pain: {} };
  const v = checked ? verdictFor(check, todays) : undefined;
  const focus = focusAreas(program, logs, settings, undefined, daily);
  const cue = cueFor(v, todays, focus, week);
  const work = todays.filter((s) => s.pillar !== 'rest');
  const color = v ? ZC[v.zone] : 'var(--test)';

  // One nudge, most important first.
  const nudge = (() => {
    for (let back = 0; back <= 3; back++) {
      const p = locate(program, settings, addDays(new Date(date + 'T12:00'), -back));
      if (p.kind !== 'in') continue;
      const w = program.weeks[p.weekIdx];
      for (const s of w.days[p.day].sessions) {
        const l = logs[s.id];
        if (s.run && l?.done && l.strava && !l.run?.pain && l.run?.shin === undefined && !l.run?.rpe)
          return { label: `Rate ${back === 0 ? 'today’s' : back === 1 ? 'yesterday’s' : 'your'} ${s.title.toLowerCase()}`, sub: 'Any shin or hip pain, and the mile it started', icon: 'run', color: 'var(--run)', go: () => openSession(w.id, s.id) };
      }
    }
    if (!todays.some((s) => s.pillar === 'strength' || s.run?.kind === 'long') && !week.days[day + 1]?.sessions.some((s) => s.run?.kind === 'long')) {
      const missed = week.days.slice(0, day).flatMap((d) => d.sessions).find((s) => s.pillar === 'strength' && !logs[s.id]?.done && !logs[s.id]?.skipped);
      if (missed) return { label: `Catch up: ${missed.title}`, sub: 'Missed earlier this week. Tap to move it to today', icon: 'strength', color: 'var(--strength)', go: () => moveSession(week.id, missed.id, week.id, day) };
    }
    if (day >= 5 && !checkIns[week.id]) return { label: 'Weekly check-in', sub: '2 minutes. Sets up next week', icon: 'chat', color: 'var(--test)', go: () => openCheckIn(week.id) };
    return undefined;
  })();

  const counts = pillarCounts(week, logs);
  const pm = plannedMiles(week);
  const lm = loggedMiles(week, logs);
  const bar = (a: number, b: number, c: string) => (
    <span className="wk-bar"><span style={{ width: `${b ? Math.min(100, (a / b) * 100) : 0}%`, background: c }} /></span>
  );

  return (
    <div className="card brief" style={{ ['--st' as string]: color }}>
      {/* 1. Today's call (or the 10-second check that produces it) */}
      {!checked ? (
        <div>
          <div className="row between">
            <div>
              <div className="eyebrow" style={{ color }}>Morning check · 10 s</div>
              <div className="brief-h">How do these feel right now?</div>
            </div>
            <BodyMap marks={Object.fromEntries(Object.entries(draft.pain).map(([k, x]) => [k, { lvl: x! }]))} size={40} />
          </div>
          {PAIN_SITES.map((s) => (
            <div key={s.key} style={{ marginTop: 8 }}>
              <div className="faint" style={{ fontSize: 12, marginBottom: 3 }}>{s.label}</div>
              <PainScale compact label={s.label} value={draft.pain[s.key]} onChange={(x) => useStore.setState((st) => ({ daily: { ...st.daily, [date]: { ...draft, pain: { ...draft.pain, [s.key]: x } } } }))} />
            </div>
          ))}
          <button className="btn primary block" style={{ marginTop: 10 }} disabled={!PAIN_SITES.every((s) => draft.pain[s.key] !== undefined)} onClick={() => setDaily(date, draft)}>
            {PAIN_SITES.every((s) => draft.pain[s.key] !== undefined) ? 'Get today’s call' : 'Tap a number for each'}
          </button>
        </div>
      ) : (
        <div>
          <div className="row between" style={{ alignItems: 'flex-start' }}>
            <div className="grow">
              <div className="eyebrow" style={{ color }}>Today’s call</div>
              <div className="brief-h">{v!.title}</div>
              {v!.zone !== 'good' && <ul className="verdict-lines">{v!.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
            </div>
            <button className="plain-btn" aria-label="Redo morning check" onClick={() => useStore.setState((st) => ({ daily: { ...st.daily, [date]: { pain: check!.pain } } }))}>
              <BodyMap marks={Object.fromEntries(Object.entries(check!.pain).map(([k, x]) => [k, { lvl: x! }]))} size={40} />
            </button>
          </div>
          {(v!.shorten && v!.shorten.session.run!.miles > v!.shorten.miles) || (v!.skip && !logs[v!.skip.id]?.skipped) ? (
            <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
              {v!.shorten && v!.shorten.session.run!.miles > v!.shorten.miles && (
                <button className="btn sm primary" onClick={() => { const s = v!.shorten!.session; updateSession(week.id, s.id, { run: { ...s.run!, miles: v!.shorten!.miles }, title: s.title.replace(/\d+(\.\d+)? mi/, `${v!.shorten!.miles} mi`) }); }}>
                  Shorten run to {v!.shorten.miles} mi
                </button>
              )}
              {v!.skip && !logs[v!.skip.id]?.skipped && <button className="btn sm primary" onClick={() => patchLog(v!.skip!.id, { skipped: true, done: false })}>Skip today’s run</button>}
            </div>
          ) : null}
        </div>
      )}

      {/* 2. What's on */}
      <div className="brief-sec">
        {work.length === 0 ? (
          <div className="muted" style={{ fontSize: 14 }}>Nothing planned today. Enjoy it.</div>
        ) : (
          work.map((s) => {
            const l = logs[s.id];
            return (
              <div key={s.id} className={`brief-row${l?.done ? ' done' : ''}${l?.skipped ? ' skipped' : ''}`} style={{ ['--accent' as string]: `var(--${s.pillar})` }}>
                <button className="brief-open" onClick={() => openSession(week.id, s.id)}>
                  <span className="brief-glyph"><Icon name={PILLAR_ICON[s.pillar]} size={18} /></span>
                  <span className="grow">
                    <span className="brief-title">{s.title}</span>
                    <span className="brief-meta">{l?.skipped ? 'Skipped' : sessionMeta(s)}</span>
                  </span>
                </button>
                <button className={`check${l?.done ? ' on' : ''}`} aria-label={l?.done ? 'Mark not done' : 'Mark done'} onClick={() => toggleDone(s.id)}>
                  {l?.done && <Icon name="check" size={16} stroke={3} />}
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* 3. One cue, one nudge */}
      {(cue || nudge) && (
        <div className="brief-sec">
          {cue && (
            <button className="brief-cue" style={{ ['--c' as string]: cue.color }} onClick={() => cue.toProgress && setTab('progress')} disabled={!cue.toProgress}>
              <i />
              <span>{cue.text}</span>
            </button>
          )}
          {nudge && (
            <button className="brief-nudge" onClick={nudge.go} style={{ ['--c' as string]: nudge.color }}>
              <span style={{ color: nudge.color }}><Icon name={nudge.icon} size={18} /></span>
              <span className="grow">
                <span style={{ fontWeight: 600 }}>{nudge.label}</span>
                <span className="faint" style={{ display: 'block', fontSize: 12.5 }}>{nudge.sub}</span>
              </span>
              <Icon name="right" size={16} />
            </button>
          )}
        </div>
      )}

      {/* 4. The week, in one line */}
      <button className="brief-week" onClick={() => showPlanWeek(week.id)}>
        <span className="brief-wk">{week.num >= 1 ? `Wk ${week.num}` : week.short}<span className="faint"> · {PHASE_INFO[week.phase].label}{week.lighter ? ' · lighter' : ''}</span></span>
        <span className="brief-stats">
          <span>{bar(lm, pm, 'var(--run)')}<span><b className="num">{+lm.toFixed(1)}</b><span className="faint">/{pm} mi run</span></span></span>
          <span>{bar(counts.strength[0], counts.strength[1], 'var(--strength)')}<span><b className="num">{counts.strength[0]}</b><span className="faint">/{counts.strength[1]} strength</span></span></span>
          <span>{bar(counts.mobility[0], counts.mobility[1], 'var(--mobility)')}<span><b className="num">{counts.mobility[0]}</b><span className="faint">/{counts.mobility[1]} mobility</span></span></span>
        </span>
      </button>
    </div>
  );
}

/** "Tomorrow: Easy 5 mi · Strength A" — one quiet line under the brief. */
export function Tomorrow({ sessions, weekId, label }: { sessions: Session[]; weekId: string; label: string }) {
  const openSession = useUI((s) => s.openSession);
  const work = sessions.filter((s) => s.pillar !== 'rest');
  return (
    <div className="tomorrow">
      <span className="faint">{label}</span>
      {work.length === 0 ? (
        <span className="muted">Rest</span>
      ) : (
        work.map((s) => (
          <button key={s.id} onClick={() => openSession(weekId, s.id)} style={{ color: `var(--${s.pillar})` }}>
            <Icon name={PILLAR_ICON[s.pillar]} size={14} /> <span>{s.title}</span>
          </button>
        ))
      )}
    </div>
  );
}

