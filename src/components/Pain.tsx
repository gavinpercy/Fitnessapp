import { Fragment } from 'react';
import type { DailyCheck, PainMark, PainSite, Session, Week } from '../types';
import { useStore } from '../store';
import { PAIN_SITES, verdictFor, zoneOf } from '../lib/pain';
import { PainScale } from './common';
import { Icon } from './Icon';

const ZC = { good: 'var(--good)', warn: 'var(--warn)', bad: 'var(--bad)' } as const;
const spot = (lvl?: number) => (lvl === undefined ? 'var(--surface-3)' : ZC[zoneOf(lvl)!]);

/** Hips and legs from behind, with the three trouble spots on each side. */
export function BodyMap({ marks, size = 120 }: { marks: Partial<Record<PainSite, { lvl: number; side?: 'L' | 'R' | 'B' }>>; size?: number }) {
  const on = (site: PainSite, side: 'L' | 'R') => {
    const m = marks[site];
    if (!m || m.lvl === 0) return undefined;
    return !m.side || m.side === 'B' || m.side === side ? m.lvl : undefined;
  };
  const S = (site: PainSite, side: 'L' | 'R', cx: number, cy: number, rx: number, ry: number) => {
    const v = on(site, side);
    return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={spot(v)} opacity={v === undefined ? 0.5 : 0.95} />;
  };
  return (
    <svg viewBox="0 0 120 170" width={size} height={(size * 170) / 120} role="img" aria-label="Pain map" className="bodymap">
      <path d="M30 14 Q60 2 90 14 L96 48 Q92 62 84 66 L80 110 L78 160 L66 160 L64 112 L60 70 L56 112 L54 160 L42 160 L40 110 L36 66 Q28 62 24 48 Z" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1.5" />
      {S('glute', 'L', 42, 26, 9, 7)}
      {S('glute', 'R', 78, 26, 9, 7)}
      {S('hip', 'L', 28, 46, 6, 9)}
      {S('hip', 'R', 92, 46, 6, 9)}
      {S('shin', 'L', 47, 132, 5, 16)}
      {S('shin', 'R', 73, 132, 5, 16)}
      <text x="12" y="168" fontSize="10" fill="var(--text-3)">L</text>
      <text x="102" y="168" fontSize="10" fill="var(--text-3)">R</text>
    </svg>
  );
}

/** Pain by area, side and (on runs) the mile it started. */
export function PainEntry({ value, onChange, onRun }: { value: Partial<Record<PainSite, PainMark>>; onChange: (v: Partial<Record<PainSite, PainMark>>) => void; onRun?: boolean }) {
  const set = (site: PainSite, p?: Partial<PainMark>) => {
    const next = { ...value };
    const merged = p && { ...value[site], ...p };
    if (!merged || merged.lvl === undefined) delete next[site];
    else next[site] = merged as PainMark;
    onChange(next);
  };
  return (
    <div className="pain-entry">
      <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
        <div className="grow stack">
          {PAIN_SITES.map((s) => {
            const m = value[s.key];
            return (
              <div key={s.key}>
                <div className="row between" style={{ marginBottom: 4 }}>
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>{s.label}</span>
                  {m && m.lvl > 0 && (
                    <span className="mini-seg">
                      {(['L', 'R', 'B'] as const).map((sd) => (
                        <button key={sd} className={m.side === sd ? 'on' : ''} onClick={() => set(s.key, { side: sd })}>{sd === 'B' ? 'Both' : sd}</button>
                      ))}
                    </span>
                  )}
                </div>
                <PainScale compact label={s.label} value={m?.lvl} onChange={(lvl) => set(s.key, lvl === undefined ? undefined : { lvl })} />
                {onRun && m && m.lvl >= 3 && (
                  <div className="row" style={{ gap: 8, marginTop: 6 }}>
                    <span className="faint" style={{ fontSize: 12.5 }}>Started at mile</span>
                    <input className="input" style={{ width: 70, minHeight: 34, padding: '4px 8px' }} inputMode="decimal" placeholder="–" value={m.mile ?? ''} onChange={(e) => set(s.key, { mile: e.target.value === '' ? undefined : parseFloat(e.target.value) })} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <BodyMap marks={value} size={56} />
      </div>
      <div className="pain-scale" style={{ marginTop: 10 }}>
        <span style={{ borderColor: 'var(--good)' }}>0–2 fine</span>
        <span style={{ borderColor: 'var(--warn)' }}>3–5 adjust</span>
        <span style={{ borderColor: 'var(--bad)' }}>6+ stop</span>
      </div>
    </div>
  );
}

/** Morning check on Today: 3 taps, then the call for the day. */
export function MorningCheck({ date, todays, week }: { date: string; todays: Session[]; week: Week }) {
  const check = useStore((s) => s.daily[date]);
  const setDaily = useStore((s) => s.setDaily);
  const updateSession = useStore((s) => s.updateSession);
  const patchLog = useStore((s) => s.patchLog);
  const log = useStore((s) => s.logs);

  if (!check || check.at === undefined) {
    const draft: DailyCheck = check ?? { pain: {} };
    const ready = PAIN_SITES.every((s) => draft.pain[s.key] !== undefined);
    return (
      <div className="card morning">
        <div className="row between">
          <div>
            <div className="eyebrow">Morning check · 10 s</div>
            <div style={{ fontWeight: 600, fontSize: 15.5, marginTop: 2 }}>How do these feel right now?</div>
          </div>
          <BodyMap marks={Object.fromEntries(Object.entries(draft.pain).map(([k, v]) => [k, { lvl: v! }]))} size={44} />
        </div>
        {PAIN_SITES.map((s) => (
          <div key={s.key} style={{ marginTop: 10 }}>
            <div className="faint" style={{ fontSize: 12.5, marginBottom: 4 }}>{s.label}</div>
            <PainScale compact label={s.label} value={draft.pain[s.key]} onChange={(v) => useStore.setState((st) => ({ daily: { ...st.daily, [date]: { ...draft, pain: { ...draft.pain, [s.key]: v } } } }))} />
          </div>
        ))}
        <button className="btn primary block" style={{ marginTop: 12 }} disabled={!ready} onClick={() => setDaily(date, draft)}>
          {ready ? 'Get today’s call' : 'Tap a number for each area'}
        </button>
      </div>
    );
  }

  const v = verdictFor(check, todays);
  const shortened = v.shorten && v.shorten.session.run!.miles <= v.shorten.miles;
  return (
    <div className="card verdict" style={{ ['--st' as string]: ZC[v.zone] }}>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <div className="eyebrow" style={{ color: ZC[v.zone] }}>Today’s call</div>
          <div style={{ fontWeight: 700, fontSize: 18, marginTop: 2 }}>{v.title}</div>
          <ul className="verdict-lines">
            {v.lines.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </div>
        <BodyMap marks={Object.fromEntries(Object.entries(check.pain).map(([k, x]) => [k, { lvl: x! }]))} size={48} />
      </div>
      <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
        {v.shorten && !shortened && (
          <button
            className="btn sm primary"
            onClick={() => {
              const s = v.shorten!.session;
              updateSession(week.id, s.id, { run: { ...s.run!, miles: v.shorten!.miles }, title: s.title.replace(/\d+(\.\d+)? mi/, `${v.shorten!.miles} mi`) });
            }}
          >
            Shorten run to {v.shorten.miles} mi
          </button>
        )}
        {v.skip && !log[v.skip.id]?.skipped && (
          <button className="btn sm primary" onClick={() => patchLog(v.skip!.id, { skipped: true, done: false })}>Skip today’s run</button>
        )}
        <button className="btn sm ghost" onClick={() => useStore.setState((st) => ({ daily: { ...st.daily, [date]: { pain: check.pain } } }))}>
          <Icon name="edit" size={14} /> Redo check
        </button>
      </div>
    </div>
  );
}

const PREP = [
  { k: 'lat-walk', name: 'Banded lateral walk', dose: '2 × 10 steps each way · toes forward' },
  { k: 'side-plank', name: 'Side plank + top-leg lift', dose: '2 × 8 per side · left first' },
  { k: 'sl-bridge', name: 'Single-leg glute bridge', dose: '2 × 8 per side' },
  { k: 'hip-hike', name: 'Hip hike off a step', dose: '2 × 10 per side · level pelvis' },
];

/** 5 min of glute med activation before long runs, plus in-run cues. */
export function LongRunPrep({ miles, checks, toggle }: { miles: number; checks: Record<string, boolean>; toggle: (k: string) => void }) {
  const n = PREP.filter((p) => checks[`lr-${p.k}`]).length;
  return (
    <div className="card lr-prep">
      <div className="row between">
        <span style={{ fontWeight: 600 }}>Hip activation · 5 min</span>
        <span className="num faint">{n}/{PREP.length}</span>
      </div>
      <p className="faint" style={{ fontSize: 12.5, margin: '4px 0 6px' }}>Wakes up glute med so the TFL doesn’t take over late in the run.</p>
      {PREP.map((p) => {
        const k = `lr-${p.k}`;
        return (
          <button key={k} className={`drill${checks[k] ? ' on' : ''}`} style={{ ['--accent' as string]: 'var(--strength)' }} onClick={() => toggle(k)}>
            <span className={`check${checks[k] ? ' on' : ''}`} style={{ ['--accent' as string]: 'var(--strength)' }}>{checks[k] && <Icon name="check" size={16} stroke={3} />}</span>
            <span className="grow">
              <div className="name">{p.name}</div>
              <div className="dose">{p.dose}</div>
            </span>
          </button>
        );
      })}
      <div className="lr-cues">
        <div><b>Every 3 mi:</b> tall hips, quick feet (170+ spm), fuel every 30–40 min.</div>
        <div><b>Outer hip starts?</b> Shorten your stride and slow 20–30 s/mi before it builds. Note the mile.</div>
        {miles >= 10 && <div style={{ color: 'var(--warn)' }}><b>{miles} mi:</b> past your old ~10 mi pain point. Even pacing matters more than pace.</div>}
      </div>
    </div>
  );
}

/** Each long run as a bar; the red/amber tail starts at the mile pain began. */
export function LongRunPainChart({ runs }: { runs: { label: string; miles: number; onset?: number; worst?: number }[] }) {
  const max = Math.max(14, ...runs.map((r) => r.miles));
  const pct = (m: number) => `${(m / max) * 100}%`;
  if (!runs.length) return <p className="faint" style={{ fontSize: 13 }}>Your runs of 6 mi+ show up here once you log pain after them.</p>;
  return (
    <div className="lrp">
      {runs.map((r, i) => {
        const z = zoneOf(r.worst);
        const col = z ? ZC[z] : 'var(--surface-3)';
        const from = r.onset ?? (z && z !== 'good' ? 0 : undefined);
        return (
          <div key={i} className="lrp-row">
            <span className="faint">{r.label}</span>
            <span className="lrp-track">
              <span className="lrp-bar" style={{ width: pct(r.miles), background: z === 'good' ? 'var(--good)' : 'var(--strength)' }} />
              {from !== undefined && <span className="lrp-pain" style={{ left: pct(from), width: pct(r.miles - from), background: col }} />}
              <span className="lrp-ten" style={{ left: pct(10) }} />
            </span>
            <b className="num">{+r.miles.toFixed(1)}</b>
          </div>
        );
      })}
      <div className="lrp-row">
        <span />
        <span className="lrp-track axis"><span style={{ left: pct(10) }}>10 mi · old hip pain point</span></span>
        <span />
      </div>
    </div>
  );
}

/** Worst pain per area per week (runs + morning checks), as coloured cells. */
export function PainGrid({ weeks, values }: { weeks: string[]; values: Record<PainSite, (number | undefined)[]> }) {
  return (
    <div className="paingrid" style={{ gridTemplateColumns: `64px repeat(${weeks.length}, minmax(0, 1fr))` }}>
      {PAIN_SITES.map((s) => (
        <Fragment key={s.key}>
          <span className="lbl">{s.short}</span>
          {values[s.key].map((v, i) => (
            <span key={`${s.key}${i}`} className="cell" title={v === undefined ? 'no data' : `${v}/10`} style={{ background: v === undefined ? 'var(--surface-2)' : ZC[zoneOf(v)!], opacity: v === undefined ? 1 : 0.85 }}>
              {v !== undefined && v > 0 ? v : ''}
            </span>
          ))}
        </Fragment>
      ))}
      <span />
      {weeks.map((w) => <span key={w} className="pg-wk">{w}</span>)}
    </div>
  );
}
