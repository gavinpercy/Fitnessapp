import { useState, type ReactNode } from 'react';

/** Shared chart frame: tooltip positioned in % of the SVG box. */
function Frame({ children, tip }: { children: ReactNode; tip?: { x: number; y: number; body: ReactNode } }) {
  return (
    <div style={{ position: 'relative' }}>
      {children}
      {tip && (
        <div className="tooltip" style={{ left: `${tip.x}%`, top: `${tip.y}%`, marginTop: -8 }}>
          {tip.body}
        </div>
      )}
    </div>
  );
}

const W = 340;

// ------------------------------------------------------------------ mileage bars

export function MileageChart({ data }: { data: { label: string; planned: number; done: number; lighter?: boolean }[] }) {
  const [hover, setHover] = useState<number>();
  const H = 170;
  const pad = { l: 26, r: 4, t: 10, b: 22 };
  const max = Math.max(5, ...data.map((d) => Math.max(d.planned, d.done)));
  const top = Math.ceil(max / 10) * 10;
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const bw = iw / data.length;
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const ticks = [0, top / 2, top];
  const barW = Math.max(6, bw - 8);
  const h = hover !== undefined ? data[hover] : undefined;

  return (
    <Frame
      tip={
        h && hover !== undefined
          ? {
              x: ((pad.l + bw * hover + bw / 2) / W) * 100,
              y: (y(Math.max(h.planned, h.done)) / H) * 100,
              body: (
                <>
                  <div className="faint" style={{ fontSize: 11 }}>Week {h.label}{h.lighter ? ' · lighter' : ''}</div>
                  <b>{+h.done.toFixed(1)}</b> of {h.planned} mi
                </>
              ),
            }
          : undefined
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" onMouseLeave={() => setHover(undefined)} role="img" aria-label="Weekly mileage, planned versus done">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
            <text x={pad.l - 6} y={y(t) + 3.5} textAnchor="end">{t}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pad.l + bw * i + (bw - barW) / 2;
          const ph = (d.planned / top) * ih;
          const dh = (Math.min(d.done, top) / top) * ih;
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)} onClick={() => setHover(hover === i ? undefined : i)} style={{ cursor: 'pointer' }}>
              <rect x={pad.l + bw * i} y={pad.t} width={bw} height={ih} fill="transparent" />
              {/* planned: outlined ghost bar */}
              <rect x={x + 0.75} y={y(d.planned) + 0.75} width={barW - 1.5} height={Math.max(0, ph - 1.5)} rx={4} fill="var(--surface-2)" stroke="var(--text-3)" strokeWidth={1.5} strokeDasharray={d.lighter ? '3 3' : undefined} />
              {/* done */}
              {d.done > 0 && <rect x={x + 2} y={y(Math.min(d.done, top))} width={barW - 4} height={Math.max(0, dh)} rx={4} fill="var(--run)" opacity={hover === undefined || hover === i ? 1 : 0.55} />}
              <text x={x + barW / 2} y={H - 6} textAnchor="middle" style={hover === i ? { fill: 'var(--text)' } : undefined}>{d.label}</text>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

// ------------------------------------------------------------------ consistency grid

export function ConsistencyGrid({
  weeks,
  rows,
}: {
  weeks: string[];
  rows: { label: string; color: string; values: ([number, number] | undefined)[] }[];
}) {
  const [hover, setHover] = useState<[number, number]>();
  const lw = 66;
  const cell = (W - lw) / weeks.length;
  const ch = 26;
  const H = rows.length * (ch + 4) + 18;
  const hv = hover ? rows[hover[0]].values[hover[1]] : undefined;
  return (
    <Frame
      tip={
        hover && hv
          ? {
              x: ((lw + cell * hover[1] + cell / 2) / W) * 100,
              y: ((hover[0] * (ch + 4)) / H) * 100,
              body: (
                <>
                  <div className="faint" style={{ fontSize: 11 }}>{rows[hover[0]].label} · week {weeks[hover[1]]}</div>
                  <b>{hv[0]}</b> of {hv[1]} done
                </>
              ),
            }
          : undefined
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" onMouseLeave={() => setHover(undefined)} role="img" aria-label="Sessions completed per pillar per week">
        {rows.map((r, ri) => (
          <g key={r.label}>
            <text x={0} y={ri * (ch + 4) + ch / 2 + 4} style={{ fill: 'var(--text-2)', fontWeight: 600 }}>{r.label}</text>
            {r.values.map((v, wi) => {
              const pct = v && v[1] ? v[0] / v[1] : 0;
              return (
                <rect
                  key={wi}
                  x={lw + wi * cell + 1}
                  y={ri * (ch + 4)}
                  width={cell - 2}
                  height={ch}
                  rx={5}
                  fill={v && v[1] ? r.color : 'transparent'}
                  fillOpacity={v && v[1] ? 0.12 + pct * 0.88 : 0}
                  stroke={hover && hover[0] === ri && hover[1] === wi ? 'var(--text)' : v && v[1] ? 'none' : 'var(--line)'}
                  strokeWidth={1.5}
                  onMouseEnter={() => setHover([ri, wi])}
                  onClick={() => setHover([ri, wi])}
                  style={{ cursor: 'pointer' }}
                />
              );
            })}
          </g>
        ))}
        {weeks.map((w, wi) => (
          <text key={w} x={lw + wi * cell + cell / 2} y={H - 3} textAnchor="middle">{w}</text>
        ))}
      </svg>
    </Frame>
  );
}

// ------------------------------------------------------------------ line chart (single series)

export function LineChart({
  points,
  color,
  format,
  invert,
  bands,
  yMin,
  yMax,
  label,
  unit,
}: {
  points: { x: string; y?: number }[];
  color: string;
  format: (v: number) => string;
  invert?: boolean;
  bands?: { from: number; to: number; color: string }[];
  yMin?: number;
  yMax?: number;
  label: string;
  unit?: string;
}) {
  const [hover, setHover] = useState<number>();
  const H = 150;
  const pad = { l: 38, r: 12, t: 12, b: 22 };
  const vals = points.map((p) => p.y).filter((v): v is number => v !== undefined);
  let lo = yMin ?? (vals.length ? Math.min(...vals) : 0);
  let hi = yMax ?? (vals.length ? Math.max(...vals) : 1);
  if (yMin === undefined || yMax === undefined) {
    const span = Math.max(hi - lo, 0.5);
    lo -= span * 0.25;
    hi += span * 0.25;
  }
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (i: number) => pad.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = (v: number) => {
    const t = (v - lo) / (hi - lo || 1);
    return pad.t + (invert ? t : 1 - t) * ih;
  };
  const pts = points.map((p, i) => (p.y === undefined ? undefined : [x(i), y(p.y)] as const));
  // Connect consecutive known points.
  const segs: string[] = [];
  let cur = '';
  pts.forEach((p) => {
    if (!p) {
      if (cur) segs.push(cur);
      cur = '';
      return;
    }
    cur += `${cur ? 'L' : 'M'}${p[0]},${p[1]}`;
  });
  if (cur) segs.push(cur);
  const ticks = [lo, (lo + hi) / 2, hi];
  const hp = hover !== undefined ? points[hover] : undefined;

  return (
    <Frame
      tip={
        hp?.y !== undefined && hover !== undefined
          ? { x: (x(hover) / W) * 100, y: (y(hp.y) / H) * 100, body: <><div className="faint" style={{ fontSize: 11 }}>{hp.x}</div><b>{format(hp.y)}</b>{unit}</> }
          : undefined
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={label} onMouseLeave={() => setHover(undefined)}>
        {bands?.map((b) => {
          const y1 = y(Math.min(b.to, hi));
          const y2 = y(Math.max(b.from, lo));
          return <rect key={b.from} x={pad.l} width={iw} y={Math.min(y1, y2)} height={Math.abs(y2 - y1)} fill={b.color} opacity={0.1} />;
        })}
        {ticks.map((t, i) => (
          <g key={i}>
            <line className="grid" x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
            {(vals.length > 0 || yMin !== undefined) && <text x={pad.l - 6} y={y(t) + 3.5} textAnchor="end">{format(t)}</text>}
          </g>
        ))}
        {segs.map((d, i) => <path key={i} d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
        {points.map((p, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} style={{ cursor: 'pointer' }}>
            <rect x={x(i) - iw / points.length / 2} y={pad.t} width={iw / points.length} height={ih} fill="transparent" />
            {p.y !== undefined && <circle cx={x(i)} cy={y(p.y)} r={hover === i ? 6 : 4.5} fill={color} stroke="var(--surface)" strokeWidth={2} />}
            <text x={x(i)} y={H - 6} textAnchor="middle">{p.x}</text>
          </g>
        ))}
        {!vals.length && <text x={W / 2} y={H / 2} textAnchor="middle" style={{ fill: 'var(--text-3)', fontSize: 13 }}>No data yet</text>}
      </svg>
    </Frame>
  );
}

// ------------------------------------------------------------------ left vs right dumbbell

export function LeftRight({ label, unit, times, left, right, higherBetter = true }: { label: string; unit: string; times: string[]; left: (number | undefined)[]; right: (number | undefined)[]; higherBetter?: boolean }) {
  const all = [...left, ...right].filter((v): v is number => v !== undefined);
  const H = times.length * 30 + 8;
  const lw = 54;
  const rw = 52;
  const lo = all.length ? Math.min(...all) * 0.85 : 0;
  const hi = all.length ? Math.max(...all) * 1.08 : 1;
  const x = (v: number) => lw + ((v - lo) / (hi - lo || 1)) * (W - lw - rw);
  return (
    <div>
      <div className="row between" style={{ marginBottom: 4 }}>
        <span style={{ fontWeight: 650, fontSize: 14 }}>{label}</span>
        <span className="faint" style={{ fontSize: 12 }}>{unit}{higherBetter ? ', higher is better' : ''}</span>
      </div>
      {!all.length ? (
        <p className="faint" style={{ fontSize: 13, padding: '6px 0 4px' }}>No tests logged yet — fill these in during the Checkpoint sessions.</p>
      ) : (
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${label}: left versus right over time`}>
        {times.map((t, i) => {
          const L = left[i];
          const R = right[i];
          const cy = i * 30 + 16;
          const gap = L !== undefined && R !== undefined ? Math.abs(L - R) : undefined;
          return (
            <g key={t}>
              <text x={0} y={cy + 4}>{t}</text>
              <line className="grid" x1={lw} x2={W - rw} y1={cy} y2={cy} strokeDasharray="2 4" />
              {L !== undefined && R !== undefined && (
                <line x1={x(L)} x2={x(R)} y1={cy} y2={cy} stroke="var(--text-3)" strokeWidth={3} strokeLinecap="round" />
              )}
              {R !== undefined && <circle cx={x(R)} cy={cy} r={6.5} fill="var(--strength)" stroke="var(--surface)" strokeWidth={2} />}
              {L !== undefined && <circle cx={x(L)} cy={cy} r={6.5} fill="var(--run)" stroke="var(--surface)" strokeWidth={2} />}
              {gap !== undefined && (
                <text x={W} y={cy + 4} textAnchor="end" style={{ fill: 'var(--text-2)', fontWeight: 600 }}>
                  Δ {+gap.toFixed(1)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      )}
    </div>
  );
}
