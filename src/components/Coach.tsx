import type { RunAnalysis } from '../types';
import { BASELINE, STATUS_COLOR, STATUS_LABEL, ZONE_COLORS, ZONE_LABELS, cadenceHold, type Focus } from '../lib/coach';
import { fmtPace } from '../lib/dates';

/** 2×2 grid of focus areas: status dot, value, target. */
export function FocusGrid({ items }: { items: Focus[] }) {
  return (
    <div className="focus-grid">
      {items.map((f) => (
        <div key={f.key} className={`focus${f.key === 'pain' ? ' wide' : ''}`} style={{ ['--st' as string]: STATUS_COLOR[f.status] }}>
          <div className="row between">
            <span className="focus-title">{f.title}</span>
            <span className="focus-st"><i />{STATUS_LABEL[f.status]}</span>
          </div>
          <div className="focus-v">
            {f.value}
            {f.unit && <small> {f.unit}</small>}
          </div>
          <div className="focus-t">Target: {f.target}</div>
          <div className="focus-cue">{f.cue}</div>
          <div className="focus-base">Start: {f.baseline}</div>
        </div>
      ))}
    </div>
  );
}

/** The single most important focus, for the Today screen. */
export function FocusStrip({ items, onOpen }: { items: Focus[]; onOpen: () => void }) {
  const f = items.find((x) => x.status === 'fix') ?? items.find((x) => x.status === 'watch');
  const good = items.filter((x) => x.status === 'good').length;
  if (!f && !good) return null;
  return (
    <button className="card focus-strip" onClick={onOpen} style={{ ['--st' as string]: STATUS_COLOR[f?.status ?? 'good'] }}>
      <div className="row between" style={{ marginBottom: 4 }}>
        <span className="eyebrow" style={{ margin: 0 }}>Coach’s focus</span>
        <span className="dots">
          {items.map((x) => <i key={x.key} title={x.title} style={{ background: STATUS_COLOR[x.status] }} />)}
        </span>
      </div>
      {f ? (
        <>
          <div className="focus-strip-h">{f.title}: <span className="num">{f.value}{f.unit ? ` ${f.unit}` : ''}</span></div>
          <div className="muted" style={{ fontSize: 13.5 }}>{f.cue}</div>
        </>
      ) : (
        <div className="focus-strip-h">All {good} focus areas on track</div>
      )}
    </button>
  );
}

/** Stacked bar of time in each heart-rate zone. */
export function ZoneBar({ zones, compact }: { zones: number[]; compact?: boolean }) {
  const total = zones.reduce((a, b) => a + b, 0) || 1;
  return (
    <div>
      <div className="zonebar" role="img" aria-label={zones.map((z, i) => `${ZONE_LABELS[i]} ${Math.round((z / total) * 100)}%`).join(', ')}>
        {zones.map((z, i) => (z > 0 ? <span key={i} style={{ flex: z, background: ZONE_COLORS[i] }} /> : null))}
      </div>
      {!compact && (
        <div className="legend" style={{ marginTop: 8, marginBottom: 0, gap: 10 }}>
          {zones.map((z, i) => (
            <span key={i}><i style={{ background: ZONE_COLORS[i] }} />{ZONE_LABELS[i].split(' ')[0]} <b className="num">{Math.round((z / total) * 100)}%</b></span>
          ))}
        </div>
      )}
    </div>
  );
}

const delta = (a?: number, b?: number, digits = 0) => (a === undefined || b === undefined ? undefined : +(b - a).toFixed(digits));

/** First half vs second half for one run. */
export function HalfCompare({ an }: { an: RunAnalysis }) {
  if (!an.h1 || !an.h2) return null;
  const rows: { k: string; a?: number; b?: number; fmt: (v: number) => string; good: (d: number) => boolean; unit: string }[] = [
    { k: 'Pace', a: an.h1.pace, b: an.h2.pace, fmt: fmtPace, good: (d) => d <= 0.15, unit: '/mi' },
    { k: 'Heart rate', a: an.h1.hr, b: an.h2.hr, fmt: (v) => String(Math.round(v)), good: (d) => d <= 5, unit: ' bpm' },
    { k: 'Cadence', a: an.h1.cad, b: an.h2.cad, fmt: (v) => String(Math.round(v)), good: (d) => d >= -2, unit: ' spm' },
  ];
  const dec = an.decoupling;
  return (
    <div>
      <table className="tbl halves">
        <thead>
          <tr><th /><th>1st half</th><th>2nd half</th><th>Change</th></tr>
        </thead>
        <tbody>
          {rows.filter((r) => r.a !== undefined && r.b !== undefined).map((r) => {
            const d = delta(r.a, r.b, 2)!;
            const ok = r.good(d);
            const shown = r.k === 'Pace' ? `${d > 0 ? '+' : d < 0 ? '−' : ''}${fmtPace(Math.abs(d))}` : `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(Math.round(d))}`;
            return (
              <tr key={r.k}>
                <td>{r.k}</td>
                <td className="num">{r.fmt(r.a!)}</td>
                <td className="num">{r.fmt(r.b!)}</td>
                <td className="num" style={{ color: ok ? 'var(--good)' : 'var(--warn)' }}>{shown}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {dec !== undefined && (
        <p className="faint" style={{ fontSize: 12.5, marginTop: 8 }}>
          Pace:HR drift <b className="num" style={{ color: dec < 5 ? 'var(--good)' : dec < 10 ? 'var(--warn)' : 'var(--bad)' }}>{dec > 0 ? '+' : ''}{dec}%</b>
          {' '}— under 5% means your engine and legs held together.
          {cadenceHold(an) !== undefined && cadenceHold(an)! <= -3 && ' Cadence sagged late: that is the first sign of tiring legs.'}
        </p>
      )}
    </div>
  );
}

/** Where the block starts from: the marathon fade, drawn. */
export function Baseline() {
  const m = BASELINE.marathon;
  const toMin = (s: string) => s.split(':').map(Number).reduce((a, b) => a * 60 + b, 0) / 60;
  const a = toMin(m.firstHalf);
  const b = toMin(m.secondHalf);
  const max = Math.max(a, b);
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div>
        <div className="row between" style={{ fontSize: 12.5, marginBottom: 6 }}>
          <span className="muted">SATX Marathon halves</span>
          <span className="num" style={{ color: 'var(--bad)' }}>+{m.slowdown}% slower</span>
        </div>
        {[
          { k: '1st half', v: m.firstHalf, w: a, c: 'var(--strength)' },
          { k: '2nd half', v: m.secondHalf, w: b, c: 'var(--run)' },
        ].map((x) => (
          <div key={x.k} className="hbar">
            <span className="faint">{x.k}</span>
            <span className="track"><span style={{ width: `${(x.w / max) * 100}%`, background: x.c }} /></span>
            <b className="num">{x.v}</b>
          </div>
        ))}
      </div>
      <div className="stats">
        <div className="stat"><div className="v num">{m.cadence[0]}→{m.cadence[1]}</div><div className="k">Cadence, mi 1–17 → 18+</div></div>
        <div className="stat"><div className="v num">{BASELINE.cadence}</div><div className="k">Easy cadence, spm</div></div>
        <div className="stat"><div className="v num">45–50%</div><div className="k">Long run share of week</div></div>
      </div>
      <p className="faint" style={{ fontSize: 12.5, lineHeight: 1.5 }}>{m.note} The block builds the legs to hold form late: easy aerobic miles, quicker steps, steady ramps and strength work.</p>
    </div>
  );
}
