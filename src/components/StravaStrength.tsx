import { useState } from 'react';
import type { Session, SessionLog, Week } from '../types';
import { useStore } from '../store';
import { STRAVA_WORKOUTS, TARGETS, WEEKLY_NEED, workoutByKey, type Target } from '../data/stravaStrength';
import { sessionTargets } from '../data/program';
import { Icon } from './Icon';

const LABEL = Object.fromEntries(TARGETS.map((t) => [t.key, t.label])) as Record<Target, string>;

/** What the rest of the week (other strength days, minus this one) already covers. */
function weekGaps(week: Week, except: string, logs: Record<string, SessionLog>) {
  const count: Record<Target, number> = { calf: 0, shin: 0, plyo: 0, hipStab: 0, hinge: 0, singleLeg: 0, core: 0 };
  for (const d of week.days)
    for (const s of d.sessions)
      if (s.pillar === 'strength' && s.id !== except && !logs[s.id]?.skipped)
        for (const t of sessionTargets({ ...s, items: s.items.filter((i) => !i.auto) })) count[t]++;
  const need = { ...WEEKLY_NEED, plyo: week.num <= 0 ? 0 : 1 };
  return TARGETS.map((t) => t.key).filter((t) => count[t] < need[t]);
}

export function StravaWorkoutCard({ session, week, log }: { session: Session; week: Week; log: SessionLog }) {
  const logs = useStore((s) => s.logs);
  const setWorkout = useStore((s) => s.setStravaWorkout);
  const [picking, setPicking] = useState(false);
  const wo = workoutByKey(session.strava?.workout)!;
  const gaps = weekGaps(week, session.id, logs);
  const ranked = STRAVA_WORKOUTS.map((w) => ({ w, fills: w.covers.filter((c) => gaps.includes(c)).length })).sort((a, b) => b.fills - a.fills || a.w.part - b.w.part);
  const best = ranked[0]?.fills;

  return (
    <div className="stack">
      <div className="card strava-wo">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="eyebrow" style={{ color: '#FC4C02' }}>Strava · Strength for Running {wo.part}/6</div>
            <h2 style={{ fontSize: 21, marginTop: 4 }}>{wo.name}</h2>
            <p className="muted" style={{ fontSize: 13.5, marginTop: 2 }}>{wo.focus} · 45 min</p>
          </div>
        </div>
        <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
          {wo.covers.map((c) => <span key={c} className="chip strength">{LABEL[c]}</span>)}
        </div>
        {!log.done && (
          <div className="row" style={{ gap: 8, marginTop: 14 }}>
            <a className="btn primary grow strava-btn" href="strava://">
              Open Strava
            </a>
            <button className="btn" onClick={() => setPicking(!picking)}>
              <Icon name="swap" size={16} /> Swap
            </button>
          </div>
        )}
        {!log.done && (
          <p className="faint" style={{ fontSize: 12.5, marginTop: 10, lineHeight: 1.45 }}>
            Record it in Strava ({wo.equipment.toLowerCase()}). It syncs here when you finish and ticks this off.
          </p>
        )}
        {log.strava && (
          <p className="muted" style={{ fontSize: 13.5, marginTop: 10 }}>
            ✓ Recorded in Strava{log.strava.mins ? ` · ${log.strava.mins} min` : ''}{log.strava.hr ? ` · avg ${log.strava.hr} bpm` : ''}
          </p>
        )}
      </div>

      {picking && (
        <div className="card flat">
          <div className="row between" style={{ marginBottom: 6 }}>
            <span style={{ fontWeight: 600 }}>Pick a workout</span>
            {gaps.length > 0 && <span className="faint" style={{ fontSize: 12 }}>week still needs: {gaps.map((g) => LABEL[g].split(' ')[0].toLowerCase()).join(', ')}</span>}
          </div>
          {ranked.map(({ w, fills }) => (
            <button
              key={w.key}
              className={`pick${w.key === wo.key ? ' on' : ''}`}
              onClick={() => {
                setWorkout(week.id, session.id, w.key);
                setPicking(false);
              }}
            >
              <span className="grow">
                <span style={{ fontWeight: 600 }}>{w.name}</span>
                {fills > 0 && fills === best && w.key !== wo.key && <span className="chip lighter" style={{ marginLeft: 6 }}>Best fit</span>}
                <div className="faint" style={{ fontSize: 12.5 }}>{w.covers.map((c) => LABEL[c]).join(' · ')}</div>
              </span>
              {w.key === wo.key && <Icon name="check" size={18} />}
            </button>
          ))}
        </div>
      )}

      <details className="disclose card" style={{ padding: 0 }}>
        <summary className="row" style={{ padding: 14 }}>
          <span className="grow" style={{ fontWeight: 600 }}>Main effort in Strava · {wo.exercises.length} exercises</span>
          <Icon name="down" size={18} />
        </summary>
        <div style={{ padding: '0 14px 12px' }}>
          {wo.exercises.map((e) => (
            <div key={e.name} className="row between sv-ex">
              <span className="grow">
                {e.name}
                {e.perSide && <span className="chip strength" style={{ marginLeft: 6 }}>Left first +1</span>}
              </span>
              <span className="num faint">{e.rx}</span>
            </div>
          ))}
          <p className="faint" style={{ fontSize: 12, marginTop: 8 }}>Plus a 5-min warm-up and a stretch cool-down.</p>
        </div>
      </details>

      <div className="callout info">
        <span className="ic"><Icon name="flame" /></span>
        <span>
          {week.num <= 0 ? (
            <><strong>Recovery week:</strong> light weights, skip the jumps, nothing should feel hard.</>
          ) : (
            <>
              <strong>Your rules inside the Strava workout:</strong> single-leg moves left side first, plus one extra left set.
              {week.lighter && <> Lighter week: 2 sets instead of 3.</>}
              {week.phase === 'heavy' && <> Heavy phase: pick weights that leave 1–2 reps in the tank.</>}
            </>
          )}
        </span>
      </div>
    </div>
  );
}
