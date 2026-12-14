import { useMemo, useState } from 'react';
import { useStore, plannedMiles, loggedMiles, pillarCounts } from '../store';
import type { CheckpointTime } from '../types';
import { fmtPace, parsePace } from '../lib/dates';
import { MileageChart, ConsistencyGrid, LineChart, LeftRight } from '../components/Charts';
import { CP_TESTS } from '../components/SessionSheet';
import { Baseline, FocusGrid, ZoneBar } from '../components/Coach';
import { Segmented } from '../components/common';
import { CADENCE_TARGET, EASY_KINDS, FIT_HR, STATUS_COLOR, answers, collectRuns, fitnessByWeek, focusAreas, longRuns, weeklySeries, cadenceHold, type Answer, type Focus, type Status } from '../lib/coach';
import { fmtShort, parseISO } from '../lib/dates';
import { TARGETS, WEEKLY_NEED, type Target } from '../data/stravaStrength';
import { sessionTargets } from '../data/program';
import { LongRunPainChart, PainGrid } from '../components/Pain';
import { PAIN_SITES, painOnset, runPainMax, weekPain } from '../lib/pain';
import type { PainSite } from '../types';

const TIMES: { key: CheckpointTime; label: string }[] = [
  { key: 'start', label: 'Start' },
  { key: 'w4', label: 'Wk 4' },
  { key: 'w8', label: 'Wk 8' },
  { key: 'w12', label: 'Wk 12' },
];

export function Progress() {
  const program = useStore((s) => s.program);
  const logs = useStore((s) => s.logs);
  const cps = useStore((s) => s.checkpoints);
  const setCp = useStore((s) => s.setCheckpoint);
  const units = useStore((s) => s.settings.units);
  const settings = useStore((s) => s.settings);
  const daily = useStore((s) => s.daily);

  const focus = useMemo(() => focusAreas(program, logs, settings, undefined, daily), [program, logs, settings, daily]);
  const runs = useMemo(() => collectRuns(program, logs, settings), [program, logs, settings]);
  const series = useMemo(() => weeklySeries(program, logs, settings), [program, logs, settings]);
  const zoneWeeks = series
    .map((w, wi) => {
      const z = [0, 0, 0, 0, 0];
      for (const r of runs) if (r.wi === wi && EASY_KINDS.includes(r.kind) && r.an?.zones) r.an.zones.forEach((v, i) => (z[i] += v));
      return { label: w.label, z, easy: w.easy };
    })
    .filter((w) => w.z.some((v) => v > 0));
  const longs = longRuns(runs).slice(-10);
  const coverage = (w: (typeof program.weeks)[number], t: Target): [number, number] | undefined => {
    const need = t === 'plyo' && w.num <= 0 ? 0 : WEEKLY_NEED[t];
    const planned = w.days.some((d) => d.sessions.some((s) => s.pillar === 'strength'));
    if (!planned || !need) return undefined;
    let n = 0;
    for (const d of w.days) for (const s of d.sessions) if (s.pillar === 'strength' && logs[s.id]?.done && sessionTargets(s).includes(t)) n++;
    return [Math.min(n, need), need];
  };

  const weeks = program.weeks.filter((w) => w.num >= 0);
  const z2Start = '12:09'; // Zone 2 start pace from Strava (Dec)
  const fitWeeks = useMemo(() => fitnessByWeek(program, runs), [program, runs]);
  const ans = useMemo(() => answers(program, logs, settings, daily, z2Start), [program, logs, settings, daily, z2Start]);
  // Open on the question that needs you most (ties go to durability, the block's goal).
  const [tab, setTab] = useState<Answer['key']>(() => {
    const order: Answer['key'][] = ['durable', 'fitter', 'consistent'];
    const rank = { fix: 0, watch: 1, good: 2, none: 3 } as const;
    return [...order].sort((a, b) => rank[ans.find((x) => x.key === a)!.status] - rank[ans.find((x) => x.key === b)!.status])[0];
  });

  // Strength: heaviest logged set per week for a chosen exercise.
  const liftKeys = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of program.weeks)
      for (const d of w.days)
        for (const s of d.sessions)
          if (s.pillar === 'strength') for (const i of s.items) if (i.block !== 'hops' && i.tracksWeight !== false && !m.has(i.key)) m.set(i.key, i.name);
    return [...m.entries()];
  }, [program]);
  const [lift, setLift] = useState(liftKeys[0]?.[0] ?? '');
  const liftPoints = weeks.map((w) => {
    let best: number | undefined;
    for (const d of w.days)
      for (const s of d.sessions) {
        const it = s.items.find((i) => i.key === lift);
        const sets = it && logs[s.id]?.sets?.[it.id];
        sets?.forEach((x) => {
          const v = parseFloat(x.w ?? '');
          if (Number.isFinite(v)) best = Math.max(best ?? 0, v);
        });
      }
    return { x: w.short, y: best };
  });

  const num = (k: keyof typeof cps, t: CheckpointTime) => {
    const v = parseFloat(cps[k]?.[t] ?? '');
    return Number.isFinite(v) ? v : undefined;
  };

  const tiles = (keys: Focus['key'][]) => <div className="tabbed" style={{ marginTop: 14 }}><FocusGrid items={focus.filter((f) => keys.includes(f.key))} /></div>;
  const cur = ans.find((a) => a.key === tab)!;

  return (
    <>
      <div className="screen-head">
        <div>
          <div className="eyebrow">Three questions</div>
          <h1>Progress</h1>
        </div>
      </div>

      <div className="answers">
        {ans.map((a) => (
          <button key={a.key} className={`answer${a.key === tab ? ' on' : ''}`} style={{ ['--st' as string]: STATUS_COLOR[a.status] }} onClick={() => setTab(a.key)} aria-pressed={a.key === tab}>
            <span>
              <span className="q">{a.q}</span>
              <span className="v num">{a.value}{a.unit && <small>{a.unit}</small>}</span>
            </span>
            <span className="spark">
              <span className="pill">{VERDICT[a.status]}</span>
              <Spark values={a.spark} up={a.up} color={STATUS_COLOR[a.status]} />
            </span>
            <span className="sub">{a.sub}</span>
          </button>
        ))}
      </div>

      <div style={{ marginTop: 18 }}>
        <Segmented value={tab} onChange={(v) => setTab(v as Answer['key'])} options={[{ value: 'consistent', label: 'Consistent' }, { value: 'fitter', label: 'Fitter' }, { value: 'durable', label: 'Durable' }]} />
      </div>
      <p className="tab-intro">{INTRO[cur.key]}</p>

      {tab === 'consistent' && (
        <>
          {tiles(['load'])}
          <div className="section-title"><h2>Weekly mileage</h2></div>
          <div className="card">
            <div className="legend">
              <span><i style={{ background: 'var(--run)' }} /> Done</span>
              <span><i style={{ background: 'var(--surface-2)', border: '1.5px solid var(--text-3)' }} /> Planned</span>
              <span><i style={{ border: '1.5px dashed var(--text-3)' }} /> Lighter week</span>
            </div>
            <MileageChart data={weeks.map((w) => ({ label: w.short, planned: plannedMiles(w), done: loggedMiles(w, logs), lighter: w.lighter }))} />
          </div>

          <div className="section-title"><h2>Consistency</h2><span className="muted">darker = more done</span></div>
          <div className="card">
            <ConsistencyGrid
              weeks={weeks.map((w) => w.short)}
              rows={(['run', 'strength', 'mobility'] as const).map((p) => ({
                label: p[0].toUpperCase() + p.slice(1),
                color: `var(--${p})`,
                values: weeks.map((w) => pillarCounts(w, logs)[p]),
              }))}
            />
          </div>

          <div className="section-title"><h2>Strength coverage</h2><span className="muted">what your legs trained</span></div>
          <div className="card">
            <p className="faint" style={{ fontSize: 12.5, marginBottom: 8 }}>Filled = trained that week (Strava workouts + top-ups). Calves and glute med count twice: they protect your shins and outer hip.</p>
            <ConsistencyGrid
              weeks={weeks.map((w) => w.short)}
              rows={TARGETS.map((t) => ({ label: t.label.split(' ')[0].replace('Posterior', 'Hinge').replace('Single-leg', '1-leg'), color: 'var(--strength)', values: weeks.map((w) => coverage(w, t.key)) }))}
            />
          </div>

        </>
      )}

      {tab === 'fitter' && (
        <>
          {tiles(['easy', 'cadence'])}
          <div className="section-title"><h2>Pace at {FIT_HR} bpm</h2><span className="muted">from every easy run</span></div>
          <div className="card">
            <p className="faint" style={{ fontSize: 12.5, marginBottom: 8 }}>Each easy run’s pace, scaled to the same heart rate, so hot days and hills mostly wash out. Up is faster. You started at {z2Start}/mi.</p>
            <LineChart
              label={`Estimated pace at ${FIT_HR} bpm per week`}
              points={fitWeeks.filter((w) => w.week.num >= -1).map((w) => ({ x: w.label, y: w.y }))}
              color="var(--strength)"
              format={fmtPace}
              unit="/mi"
              invert
            />
          </div>
          <div className="section-title"><h2>Easy-run heart rate</h2><span className="muted">time in zones</span></div>
          <div className="card">
            <p className="faint" style={{ fontSize: 12.5, marginBottom: 8 }}>More teal, less amber and orange. Aim for 80%+ of easy-run time at {'≤'}145 bpm.</p>
            {zoneWeeks.length ? (
              <>
                {zoneWeeks.map((w) => (
                  <div key={w.label} className="weekzones">
                    <span className="faint">{w.label}</span>
                    <ZoneBar zones={w.z} compact />
                    <b className="num" style={{ textAlign: 'right', color: (w.easy ?? 0) >= 80 ? 'var(--good)' : (w.easy ?? 0) >= 60 ? 'var(--warn)' : 'var(--bad)' }}>{w.easy ?? '–'}%</b>
                  </div>
                ))}
                <div style={{ marginTop: 10 }}><ZoneBar zones={zoneWeeks.reduce((a, w) => a.map((v, i) => v + w.z[i]), [0, 0, 0, 0, 0])} /></div>
              </>
            ) : (
              <p className="faint" style={{ fontSize: 13 }}>Shows up once runs sync from Strava with heart rate.</p>
            )}
          </div>

          <div className="section-title"><h2>Cadence</h2><span className="muted">easy runs, weekly avg</span></div>
          <div className="card">
            <p className="faint" style={{ fontSize: 12.5, marginBottom: 8 }}>Quicker steps = less impact per stride. Started at 165; the band is the {CADENCE_TARGET.lo}–{CADENCE_TARGET.hi} target.</p>
            <LineChart
              label="Average easy-run cadence per week"
              points={series.filter((w) => w.week.num >= -1).map((w) => ({ x: w.label, y: w.cadence }))}
              color="var(--run)"
              format={(v) => String(Math.round(v))}
              unit=" spm"
              yMin={156}
              yMax={180}
              bands={[{ from: CADENCE_TARGET.lo, to: CADENCE_TARGET.hi, color: 'var(--good)' }]}
            />
          </div>

          <div className="section-title"><h2>Zone 2 check</h2><span className="muted">3 mi at 137–141 bpm, every 4 wks</span></div>
          <div className="card">
            <p className="faint" style={{ fontSize: 12.5, marginBottom: 8 }}>Up is faster. A faster pace at the same heart rate is the proof.</p>
            <LineChart
              label="Zone 2 check pace over the block"
              points={TIMES.map((t) => ({ x: t.label, y: parsePace(cps.z2pace?.[t.key]) }))}
              color="var(--test)"
              format={fmtPace}
              unit="/mi"
              invert
            />
          </div>

          <div className="section-title"><h2>Strength</h2><span className="muted">heaviest set per week</span></div>
          <div className="card">
            <select className="select" value={lift} onChange={(e) => setLift(e.target.value)} style={{ marginBottom: 10 }}>
              {liftKeys.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select>
            <LineChart label="Heaviest set per week" points={liftPoints} color="var(--strength)" format={(v) => String(Math.round(v))} unit={` ${units}`} />
          </div>

        </>
      )}

      {tab === 'durable' && (
        <>
          {tiles(['pain', 'durability'])}
          <div className="section-title"><h2>Long runs & pain</h2><span className="muted">runs of 6 mi+</span></div>
          <div className="card">
            <p className="faint" style={{ fontSize: 12.5, marginBottom: 8 }}>Green = pain-free. The coloured tail starts at the mile pain began. Goal: green bars past the 10-mile line.</p>
            <LongRunPainChart
              runs={runs
                .filter((r) => r.miles >= 6)
                .slice(-10)
                .map((r) => ({ label: fmtShort(parseISO(r.date)), miles: r.miles, onset: painOnset(r.log.run), worst: runPainMax(r.log.run) }))}
            />
          </div>

          <div className="section-title"><h2>Pain by area</h2><span className="muted">worst each week</span></div>
          <div className="card">
            <PainGrid
              weeks={weeks.map((w) => w.short)}
              values={Object.fromEntries(PAIN_SITES.map((p) => [p.key, weeks.map((w) => weekPain(w, program.weeks.indexOf(w), logs, daily, settings, p.key))])) as Record<PainSite, (number | undefined)[]>}
            />
            <div className="legend" style={{ marginTop: 10, marginBottom: 0 }}>
              <span><i style={{ background: 'var(--good)' }} /> 0–2</span>
              <span><i style={{ background: 'var(--warn)' }} /> 3–5</span>
              <span><i style={{ background: 'var(--bad)' }} /> 6+</span>
              <span className="faint">from runs + morning checks</span>
            </div>
          </div>

          <div className="section-title"><h2>Long-run durability</h2><span className="muted">2nd half vs 1st</span></div>
          <div className="card">
            <p className="faint" style={{ fontSize: 12.5, marginBottom: 8 }}>Pace:HR drift on each long run. Lower is better — under 5% means you finished as efficiently as you started. The marathon was ~20%.</p>
            <LineChart
              label="Pace to heart-rate drift on long runs"
              points={longs.map((r) => ({ x: fmtShort(parseISO(r.date)), y: r.an!.decoupling }))}
              color="var(--strength)"
              format={(v) => `${Math.round(v)}%`}
              yMin={-5}
              yMax={20}
              bands={[
                { from: -5, to: 5, color: 'var(--good)' },
                { from: 5, to: 10, color: 'var(--warn)' },
                { from: 10, to: 20, color: 'var(--bad)' },
              ]}
            />
            {longs.length > 0 && (
              <div className="legend" style={{ marginTop: 8, marginBottom: 0 }}>
                {longs.slice(-4).map((r) => {
                  const h = cadenceHold(r.an);
                  return <span key={r.session.id} className="faint">{fmtShort(parseISO(r.date))}: cadence {h === undefined ? '–' : `${h >= 0 ? '+' : ''}${h}`} spm late</span>;
                })}
              </div>
            )}
          </div>

          <div className="section-title"><h2>Left vs right</h2><span className="muted">gaps should close</span></div>
          <div className="card stack">
            <div className="legend" style={{ marginBottom: 0 }}>
              <span><i style={{ background: 'var(--run)', borderRadius: 9 }} /> Left</span>
              <span><i style={{ background: 'var(--strength)', borderRadius: 9 }} /> Right</span>
              <span className="faint">Δ = gap</span>
            </div>
            {[
              { label: 'Knee-to-wall', unit: 'cm', l: 'ktwL', r: 'ktwR' },
              { label: 'Single-leg calf raise', unit: 'reps', l: 'calfL', r: 'calfR' },
              { label: 'Single-leg glute bridge', unit: 'reps', l: 'bridgeL', r: 'bridgeR' },
            ].map((t) => (
              <LeftRight
                key={t.label}
                label={t.label}
                unit={t.unit}
                times={TIMES.map((x) => x.label)}
                left={TIMES.map((x) => num(t.l as never, x.key))}
                right={TIMES.map((x) => num(t.r as never, x.key))}
              />
            ))}
          </div>

          <div className="section-title"><h2>Checkpoint table</h2></div>
          <div className="card" style={{ padding: 10, overflowX: 'auto' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Test</th>
                  {TIMES.map((t) => <th key={t.key} style={{ textAlign: 'center' }}>{t.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {[...CP_TESTS, { key: 'z2pace' as const, label: 'Zone 2 pace (/mi)', unit: '' }].map((t) => (
                  <tr key={t.key}>
                    <td style={{ fontSize: 12.5, minWidth: 110 }}>{t.label}{t.unit && <span className="faint"> ({t.unit})</span>}</td>
                    {TIMES.map((x) => (
                      <td key={x.key}>
                        <input
                          className="input"
                          style={{ minWidth: 54 }}
                          inputMode={t.key === 'z2pace' ? 'text' : 'decimal'}
                          value={cps[t.key]?.[x.key] ?? ''}
                          placeholder="–"
                          onChange={(e) => setCp(t.key, x.key, e.target.value)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <details className="disclose card" style={{ marginTop: 16 }}>
            <summary className="row between">
              <span style={{ fontWeight: 600 }}>Where you started</span>
              <span className="faint" style={{ fontSize: 12.5 }}>from Strava</span>
            </summary>
            <div style={{ marginTop: 12 }}><Baseline /></div>
          </details>

        </>
      )}
    </>
  );
}

const VERDICT: Record<Status, string> = { good: 'Yes', watch: 'Getting there', fix: 'Not yet', none: 'No data yet' };
const INTRO: Record<Answer['key'], string> = {
  consistent: 'Showing up is the plan. Sessions done, miles, and whether your legs got every kind of strength work they need.',
  fitter: 'Fitter = faster at the same heart rate, with quicker steps and truly easy easy runs.',
  durable: 'Your goal: long runs with no outer-hip or shin pain, holding form all the way to the end.',
};

/** Tiny trend line. Dots for each week with data; last point emphasised. */
function Spark({ values, up, color }: { values: (number | undefined)[]; up: boolean; color: string }) {
  const pts = values.map((v, i) => ({ i, v })).filter((p): p is { i: number; v: number } => p.v !== undefined).slice(-8);
  const W = 76;
  const H = 26;
  if (pts.length < 2) return <svg width={W} height={H} aria-hidden="true"><line x1="2" x2={W - 2} y1={H / 2} y2={H / 2} stroke="var(--surface-3)" strokeWidth="2" strokeDasharray="3 4" /></svg>;
  const lo = Math.min(...pts.map((p) => p.v));
  const hi = Math.max(...pts.map((p) => p.v));
  const span = hi - lo || 1;
  const xy = pts.map((p, k) => [3 + (k / (pts.length - 1)) * (W - 6), up ? H - 3 - ((p.v - lo) / span) * (H - 6) : 3 + ((p.v - lo) / span) * (H - 6)]);
  const last = xy[xy.length - 1];
  return (
    <svg width={W} height={H} aria-hidden="true">
      <polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" opacity="0.85" />
      <circle cx={last[0]} cy={last[1]} r="3" fill={color} />
    </svg>
  );
}
