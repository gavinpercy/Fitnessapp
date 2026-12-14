import { useRef, useState } from 'react';
import { useStore } from '../store';
import { useUI } from '../ui';
import { fmtShort, parseISO, addDays, fmtPace } from '../lib/dates';
import { Icon } from '../components/Icon';
import { Segmented } from '../components/common';
import { ItemEditor } from '../components/ItemEditor';
import { StravaSettings, BackupSettings } from '../components/Strava';
import type { Item } from '../types';

const ZONES = [
  { from: 125, to: 145, label: 'Easy', color: 'var(--strength)' },
  { from: 150, to: 158, label: 'Steady', color: 'var(--run)' },
];

export function Guide() {
  const settings = useStore((s) => s.settings);
  const st = useStore();
  const notify = useUI((s) => s.notify);
  const fileRef = useRef<HTMLInputElement>(null);
  const [editPre, setEditPre] = useState<Item | 'new'>();
  const lo = 115;
  const hi = 165;
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const start = parseISO(settings.startDate);

  const exportData = () => {
    const { program, logs, checkIns, daily, checkpoints, settings } = useStore.getState();
    const blob = new Blob([JSON.stringify({ app: 'durability-block', version: 1, exportedAt: new Date().toISOString(), program, logs, checkIns, daily, checkpoints, settings }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `durability-block-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    notify('Backup downloaded');
  };

  return (
    <>
      <div className="screen-head">
        <div>
          <div className="eyebrow">How the block works</div>
          <h1>Guide</h1>
        </div>
      </div>

      {/* ---- Strava */}
      <div className="section-title"><h2>Run sync</h2></div>
      <StravaSettings />

      <div className="section-title"><h2>Backup</h2></div>
      <div className="card"><BackupSettings /></div>

      {/* ---- Zones */}
      <div className="section-title"><h2>Heart-rate zones</h2></div>
      <div className="card">
        <div className="zones">
          {ZONES.map((z) => (
            <div key={z.label} className="z" style={{ left: `${pct(z.from)}%`, width: `${pct(z.to) - pct(z.from)}%`, background: `color-mix(in srgb, ${z.color} 30%, transparent)`, color: z.color }}>
              {z.label}
            </div>
          ))}
          <div className="z" style={{ left: `${pct(137)}%`, width: `${pct(141) - pct(137)}%`, top: 'auto', bottom: 0, height: 8, borderRadius: '4px 4px 0 0', background: 'var(--test)' }} title="Zone 2 check" />
        </div>
        <div className="zone-axis">
          {[[125, '125'], [139, '137–141'], [145, ''], [150, '150'], [158, '158']].map(([v, l]) => <span key={v} className="num" style={{ left: `${pct(v as number)}%`, color: v === 139 ? 'var(--test)' : undefined }}>{l || v}</span>)}
        </div>
        <div className="stack" style={{ marginTop: 14, fontSize: 14 }}>
          <div className="row"><span className="dot bg-strength" /> <span className="grow"><b>Easy 125–145</b> <span className="muted">— every easy and long run</span></span></div>
          <div className="row"><span className="dot bg-test" /> <span className="grow"><b>Zone 2 check 137–141</b> <span className="muted">— 3-mile test, weeks 4, 8, 12</span></span></div>
          <div className="row"><span className="dot bg-run" /> <span className="grow"><b>Steady 150–158</b> <span className="muted">— 10–15 min blocks, weeks 9–11</span></span></div>
          <div className="row"><span className="dot" style={{ background: 'var(--text-3)' }} /> <span className="grow"><b>Strides</b> <span className="muted">— ignore HR; ~20 s relaxed and fast</span></span></div>
        </div>
        <p className="faint" style={{ fontSize: 12.5, marginTop: 12 }}>Skip Strava's zones — its 122–151 Zone 2 is an age-based estimate, not yours. Baseline: 12:09/mi at 139 bpm (Nov 13).</p>
      </div>

      {/* ---- Phases */}
      <div className="section-title"><h2>Lifting phases</h2></div>
      <div className="card">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          {[
            { w: 'Wk 1–4', rir: '3 in reserve', t: 'Base', o: 0.45 },
            { w: 'Wk 5–8', rir: '2 in reserve', t: 'Build', o: 0.7 },
            { w: 'Wk 9–12', rir: '1–2 in reserve', t: 'Heavy', o: 1 },
          ].map((p) => (
            <div key={p.w} style={{ borderRadius: 12, padding: 10, background: `color-mix(in srgb, var(--strength) ${p.o * 30}%, var(--surface-2))` }}>
              <div className="faint" style={{ fontSize: 11.5, fontWeight: 600 }}>{p.w}</div>
              <div style={{ fontFamily: 'var(--display)', fontWeight: 700, fontSize: 17, marginTop: 2 }}>{p.t}</div>
              <div style={{ fontSize: 12.5, marginTop: 2 }} className="muted">{p.rir}</div>
              <div style={{ height: 4, borderRadius: 4, marginTop: 8, background: 'var(--strength)', width: `${p.o * 100}%` }} />
            </div>
          ))}
        </div>
        <p className="muted" style={{ fontSize: 13.5, marginTop: 12, lineHeight: 1.5 }}>
          Add weight once you hit the top of the rep range with clean form. In lighter weeks 4, 8 and 12, drop one set and keep the weights. Heavy loads (≥80% max) and plyometrics improve running economy; light or isometric work doesn't (Llanos-Lagos 2024).
        </p>
      </div>

      {/* ---- Rules */}
      <div className="section-title"><h2>The rules</h2></div>
      <div className="card">
        <div style={{ fontWeight: 650, marginBottom: 10 }}>Pain rule · shins, outer hip, glute med</div>
        <div style={{ display: 'grid', gridTemplateColumns: '3fr 3fr 5fr', gap: 4 }}>
          {[
            { c: 'var(--good)', n: '0–2', t: 'Carry on if no worse next morning' },
            { c: 'var(--warn)', n: '3–5', t: "Repeat last week's miles, skip hops" },
            { c: 'var(--bad)', n: '6+', t: 'Stop running, get it checked' },
          ].map((z) => (
            <div key={z.n} style={{ borderTop: `4px solid ${z.c}`, background: 'var(--surface-2)', borderRadius: '0 0 10px 10px', padding: 8 }}>
              <div className="num" style={{ fontWeight: 700, color: z.c }}>{z.n}</div>
              <div style={{ fontSize: 12, marginTop: 2 }} className="muted">{z.t}</div>
            </div>
          ))}
        </div>
      </div>
      {[
        { ic: 'strength', c: 'var(--strength)', t: 'Left side first', b: "Start every single-leg set on the left and match the right to the left's reps. One extra left set of split squats, cable abduction and single-leg calf lowering until the Checkpoint gaps close." },
        { ic: 'mobility', c: 'var(--mobility)', t: 'TFL', b: 'TFL pain often means it is covering for a weak glute med. Cable abduction, step-ups and single-leg hip thrusts train the glute to take the job back. Release the TFL in mobility 2 and 3. Before every long run, do the 5-min hip activation in the run card, and note the mile any outer-hip pain starts: pushing that mile later is how you know it is working.' },
        { ic: 'run', c: 'var(--run)', t: 'Cadence', b: 'Long runs sit around 165–170 spm. Over weeks 1–8, nudge easy runs up ~5% to 173–176 with the Coros metronome — less load at the knee and shins (Heiderscheit 2011).' },
        { ic: 'calendar', c: 'var(--test)', t: 'Mileage', b: "Don't add miles beyond the plan, even on good weeks. Weeks 4, 8 and 12 are lighter for a reason." },
        { ic: 'flame', c: 'var(--strength)', t: 'Hops', b: '5 min at the start of each strength session. Pogos → A-skips → line hops → single-leg pogos & bounds. Quiet, quick contacts. Only when shins are 0–2/10; if they flare, repeat the previous step.' },
      ].map((r) => (
        <div key={r.t} className="card row" style={{ alignItems: 'flex-start', marginTop: 8 }}>
          <span style={{ color: r.c, marginTop: 2 }}><Icon name={r.ic} /></span>
          <div>
            <div style={{ fontWeight: 650 }}>{r.t}</div>
            <p className="muted" style={{ fontSize: 13.5, marginTop: 4, lineHeight: 1.5 }}>{r.b}</p>
          </div>
        </div>
      ))}

      {/* ---- Pre-run */}
      <div className="section-title"><h2>Pre-run routine</h2><span className="muted">before every run</span></div>
      <div className="card" style={{ padding: 8 }}>
        {st.program.preRun.map((i) => (
          <button key={i.id} className="list-btn" style={{ border: 0, background: 'transparent', padding: '10px 8px' }} onClick={() => setEditPre(i)}>
            <span className="grow">
              <div style={{ fontWeight: 600 }}>{i.name}</div>
              <div className="muted" style={{ fontSize: 13 }}>{i.dose}</div>
            </span>
            <Icon name="edit" size={17} />
          </button>
        ))}
        <button className="add-slot" onClick={() => setEditPre('new')}>+ Add move</button>
      </div>

      {/* ---- Settings */}
      <div className="section-title"><h2>Settings</h2></div>
      <div className="card stack">
        <div className="field">
          <label>Strength days</label>
          <Segmented
            value={settings.strengthMode ?? 'strava'}
            onChange={(m) => {
              st.setStrengthMode(m);
              notify(m === 'strava' ? 'Strength days now use Strava workouts' : 'Strength days back to the plan’s A/B lifts');
            }}
            options={[{ value: 'strava', label: 'Strava workouts' }, { value: 'plan', label: 'Plan A/B lifts' }]}
          />
          <p className="faint" style={{ fontSize: 12.5, marginTop: 6, lineHeight: 1.45 }}>
            Strava workouts: do a Strength for Running session in Strava, plus a short top-up the app adds for anything that week misses. Changes apply from this week on; logged sessions stay as they are.
          </p>
        </div>
        <div className="field">
          <label>Weight units</label>
          <Segmented value={settings.units} onChange={(units) => st.setSettings({ units })} options={[{ value: 'lb', label: 'Pounds' }, { value: 'kg', label: 'Kilograms' }]} />
        </div>
        <div className="field">
          <label>Plan dates</label>
          <div className="row between">
            <div>
              <div style={{ fontWeight: 600 }}>Recovery starts {fmtShort(start)}</div>
              <div className="faint" style={{ fontSize: 12.5 }}>Week 1 starts {fmtShort(addDays(start, 14))}</div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn sm" onClick={() => { st.shiftStart(-7); notify('Plan moved 1 week earlier'); }}>−1 wk</button>
              <button className="btn sm" onClick={() => { st.shiftStart(7); notify('Plan pushed back 1 week'); }}>+1 wk</button>
            </div>
          </div>
        </div>
        <div className="field">
          <label>Easy pace for time estimates</label>
          <div className="row between">
            <span className="num" style={{ fontSize: 20, fontWeight: 700 }}>{fmtPace(settings.easyPace)}/mi</span>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn sm" onClick={() => st.setSettings({ easyPace: Math.max(6, settings.easyPace - 0.25) })}>−15 s</button>
              <button className="btn sm" onClick={() => st.setSettings({ easyPace: settings.easyPace + 0.25 })}>+15 s</button>
            </div>
          </div>
        </div>
        <hr className="sep" style={{ margin: '4px 0' }} />
        <div className="label">Your data lives on this device</div>
        <div className="grid2">
          <button className="btn" onClick={exportData}><Icon name="download" size={17} /> Export</button>
          <button className="btn" onClick={() => fileRef.current?.click()}><Icon name="upload" size={17} /> Import</button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const ok = st.importAll(JSON.parse(await f.text()));
              notify(ok ? 'Backup restored' : "That file isn't a Durability Block backup");
            } catch {
              notify("Couldn't read that file");
            }
            e.target.value = '';
          }}
        />
        <button
          className="btn danger"
          onClick={() => {
            if (confirm('Reset the whole plan to the original and delete all logs, check-ins and checkpoints? Export a backup first if unsure.')) {
              st.resetAll();
              notify('Everything reset');
            }
          }}
        >
          <Icon name="reset" size={17} /> Reset everything
        </button>
      </div>

      <div className="section-title"><h2>Sources</h2></div>
      <div className="card" style={{ fontSize: 13, lineHeight: 1.55 }}>
        <p className="muted">Llanos-Lagos et al., <i>Effect of Strength Training Programs in Middle- and Long-Distance Runners' Economy</i>, Sports Medicine, 2024.</p>
        <p className="muted" style={{ marginTop: 8 }}>Heiderscheit et al., <i>Effects of Step Rate Manipulation on Joint Mechanics during Running</i>, MSSE, 2011.</p>
      </div>

      {editPre && (
        <ItemEditor
          item={editPre === 'new' ? { key: `pre-${Date.now().toString(36)}` } : editPre}
          pillar="mobility"
          isNew={editPre === 'new'}
          allowForward={false}
          onClose={() => setEditPre(undefined)}
          onSave={(p) => {
            const list = st.program.preRun;
            st.updatePreRun(
              editPre === 'new'
                ? [...list, { ...p, id: p.key ?? `pre-${Date.now()}`, key: p.key ?? 'pre', name: p.name ?? 'Move' }]
                : list.map((x) => (x.id === editPre.id ? { ...x, ...p } : x)),
            );
            setEditPre(undefined);
          }}
          onRemove={() => {
            if (editPre !== 'new') st.updatePreRun(st.program.preRun.filter((x) => x.id !== editPre.id));
            setEditPre(undefined);
          }}
        />
      )}
    </>
  );
}
