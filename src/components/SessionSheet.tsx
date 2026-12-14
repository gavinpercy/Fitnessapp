import { HalfCompare, ZoneBar } from './Coach';
import { StravaWorkoutCard } from './StravaStrength';
import { LongRunPrep, PainEntry } from './Pain';
import { runPainMax } from '../lib/pain';
import { useState } from 'react';
import type { CheckpointKey, Item, Session, SessionLog, SetLog, Week } from '../types';
import { useStore, lastSetsFor } from '../store';
import { useUI } from '../ui';
import { RUN_KIND_INFO, PHASE_INFO } from '../data/program';
import { DOW, DOW_LONG, fmtPace, fmtShort, parseDuration, fmtMinutes } from '../lib/dates';
import { weekDays } from '../lib/plan';
import { Icon, PILLAR_ICON, PILLAR_LABEL } from './Icon';
import { Sheet, ShinAdvice, Segmented } from './common';
import { ItemEditor } from './ItemEditor';
import { FromStrava } from './Strava';

export function SessionSheetHost() {
  const open = useUI((s) => s.open);
  const close = useUI((s) => s.closeSession);
  const program = useStore((s) => s.program);
  if (!open) return null;
  const weekIdx = program.weeks.findIndex((w) => w.id === open.weekId);
  const week = program.weeks[weekIdx];
  let day = -1;
  let session: Session | undefined;
  week?.days.forEach((d, i) =>
    d.sessions.forEach((s) => {
      if (s.id === open.sessionId) {
        session = s;
        day = i;
      }
    }),
  );
  if (!week || !session) return null;
  return <SessionSheet key={session.id} week={week} weekIdx={weekIdx} day={day} session={session} onClose={close} />;
}

type Sub = { kind: 'item'; item?: Item } | { kind: 'details' } | { kind: 'move' } | undefined;

function SessionSheet({ week, weekIdx, day, session, onClose }: { week: Week; weekIdx: number; day: number; session: Session; onClose: () => void }) {
  const settings = useStore((s) => s.settings);
  const log = useStore((s) => s.logs[session.id]) ?? {};
  const patchLog = useStore((s) => s.patchLog);
  const toggleDone = useStore((s) => s.toggleDone);
  const st = useStore();
  const notify = useUI((s) => s.notify);
  const [sub, setSub] = useState<Sub>();
  const date = weekDays(settings, weekIdx)[day];
  const acc = `var(--${session.pillar})`;

  const patch = (p: Partial<SessionLog>) => patchLog(session.id, p);

  const footer =
    session.pillar === 'rest' ? undefined : (
      <>
        <button
          className={`btn ${log.skipped ? '' : 'ghost'}`}
          onClick={() => {
            patch({ skipped: !log.skipped, done: false });
            notify(log.skipped ? 'Back on the plan' : 'Marked as skipped');
          }}
        >
          <Icon name="skip" size={16} /> {log.skipped ? 'Unskip' : 'Skip'}
        </button>
        <button
          className="btn block grow"
          style={log.done ? { borderColor: acc, color: acc } : { background: acc, borderColor: acc, color: '#0e1217' }}
          onClick={() => {
            toggleDone(session.id);
            if (!log.done) {
              notify('Nice work — logged ✓');
              onClose();
            }
          }}
        >
          <Icon name="check" size={18} /> {log.done ? 'Completed — undo' : 'Mark complete'}
        </button>
      </>
    );

  return (
    <>
      <Sheet
        onClose={onClose}
        accent={acc}
        eyebrow={
          <span className="row" style={{ gap: 6 }}>
            <span style={{ color: acc }}>{PILLAR_LABEL[session.pillar]}</span>· {DOW_LONG[day]} {fmtShort(date)} · {week.label}
          </span>
        }
        title={
          <span>
            {session.title}
            {session.optional && <span className="chip" style={{ marginLeft: 8, verticalAlign: 'middle' }}>Optional</span>}
          </span>
        }
        footer={footer}
      >
        {session.subtitle && <p className="muted" style={{ marginTop: -6, marginBottom: 14 }}>{session.subtitle}</p>}

        {session.pillar === 'run' && <RunPanel session={session} week={week} log={log} patch={patch} />}
        {session.pillar === 'strength' && (
          <StrengthPanel session={session} week={week} log={log} patch={patch} onEditItem={(item) => setSub({ kind: 'item', item })} />
        )}
        {(session.pillar === 'mobility' || (session.pillar === 'cross' && session.items.length > 0)) && (
          <DrillList session={session} log={log} patch={patch} onEditItem={(item) => setSub({ kind: 'item', item })} />
        )}
        {session.pillar === 'test' && session.checkpoint && <CheckpointPanel time={session.checkpoint} />}
        {(session.pillar === 'cross' || session.pillar === 'rest') && session.items.length === 0 && (
          <div className="callout info">
            <span className="ic"><Icon name="info" /></span>
            <span>
              {session.pillar === 'rest'
                ? 'Full rest. Recovery is when the adaptations from the week actually happen.'
                : `${session.minutes ? fmtMinutes(session.minutes) + ', ' : ''}keep it truly easy — this supports recovery, it isn't training.`}
            </span>
          </div>
        )}

        {session.pillar !== 'rest' && (
          <div className="field" style={{ marginTop: 18 }}>
            <label>Notes</label>
            <textarea
              className="textarea"
              placeholder="How did it go? Anything to remember next time?"
              value={log.notes ?? ''}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </div>
        )}

        <div className="section-title" style={{ marginTop: 22 }}>
          <h2>Adjust the plan</h2>
          {session.edited && <span className="tag-edited">Edited</span>}
        </div>
        <div className="grid3">
          <button className="btn sm" onClick={() => setSub({ kind: 'details' })}>
            <Icon name="edit" size={16} /> Edit
          </button>
          <button className="btn sm" onClick={() => setSub({ kind: 'move' })}>
            <Icon name="move" size={16} /> Move
          </button>
          <button
            className="btn sm danger"
            onClick={() => {
              if (confirm(`Remove “${session.title}” from ${DOW_LONG[day]}?`)) {
                st.deleteSession(week.id, session.id);
                notify('Session removed');
                onClose();
              }
            }}
          >
            <Icon name="trash" size={16} /> Remove
          </button>
        </div>
      </Sheet>

      {sub?.kind === 'item' && (
        <ItemEditor
          item={sub.item ?? { key: `custom-${Date.now().toString(36)}`, block: 'main', tracksWeight: session.pillar === 'strength', sets: 3, reps: '10' }}
          pillar={session.pillar}
          isNew={!sub.item}
          allowForward={week.num < 12}
          onClose={() => setSub(undefined)}
          onSave={(p, scope) => {
            if (sub.item) st.updateItem(week.id, session.id, sub.item.id, p, scope);
            else st.addItem(week.id, session.id, { key: p.key ?? 'custom', ...p, name: p.name ?? 'Exercise' });
            notify(scope === 'forward' ? 'Updated here and in later weeks' : 'Saved');
            setSub(undefined);
          }}
          onRemove={(scope) => {
            if (sub.item) st.removeItem(week.id, session.id, sub.item.id, scope);
            notify('Removed');
            setSub(undefined);
          }}
        />
      )}
      {sub?.kind === 'details' && <DetailsEditor week={week} session={session} onClose={() => setSub(undefined)} />}
      {sub?.kind === 'move' && (
        <MoveSheet
          week={week}
          weekIdx={weekIdx}
          day={day}
          session={session}
          onClose={() => setSub(undefined)}
          onMoved={() => {
            setSub(undefined);
            onClose();
          }}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------ run

function RunPanel({ session, week, log, patch }: { session: Session; week: Week; log: SessionLog; patch: (p: Partial<SessionLog>) => void }) {
  const run = session.run!;
  const easyPace = useStore((s) => s.settings.easyPace);
  const preRun = useStore((s) => s.program.preRun);
  const setCheckpoint = useStore((s) => s.setCheckpoint);
  const z2 = useStore((s) => s.checkpoints.z2pace);
  const info = RUN_KIND_INFO[run.kind];
  const r = log.run ?? {};
  const setRun = (p: Partial<typeof r>) => patch({ run: { ...r, ...p } });
  const miles = parseFloat(r.miles ?? '');
  const mins = parseDuration(r.minutes);
  const pace = miles && mins ? mins / miles : undefined;
  const hr = parseFloat(r.avgHr ?? '');
  const lo = run.kind === 'recovery' ? 120 : 125;
  const hi = run.kind === 'recovery' ? 140 : 145;
  const hrOk = !hr || run.kind === 'steady' ? undefined : hr >= lo && hr <= hi;
  const checks = log.checks ?? {};
  const preDone = preRun.filter((i) => checks[`pre-${i.id}`]).length;
  const cpTime = week.num === 4 ? 'w4' : week.num === 8 ? 'w8' : week.num === 12 ? 'w12' : undefined;

  return (
    <div className="stack">
      <div className="stats">
        <div className="stat">
          <div className="v" style={{ color: 'var(--run)' }}>{run.miles}<span style={{ fontSize: 13, color: 'var(--text-3)' }}> mi</span></div>
          <div className="k">Planned</div>
        </div>
        <div className="stat">
          <div className="v" style={{ fontSize: 16, lineHeight: '27px' }}>{run.kind === 'recovery' ? '120–140' : run.kind === 'z2check' ? '137–141' : '125–145'}</div>
          <div className="k">Target bpm</div>
        </div>
        <div className="stat">
          <div className="v" style={{ fontSize: 18, lineHeight: '27px' }}>~{fmtMinutes(run.miles * easyPace)}</div>
          <div className="k">Est. time</div>
        </div>
      </div>

      <div className="card flat">
        <div className="row" style={{ marginBottom: 6 }}>
          <span className="chip run">{info.label}</span>
          {run.workout && <span className="kbd">{run.workout}</span>}
        </div>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>{info.how}</p>
        {week.num >= 1 && week.num <= 8 && (
          <p className="faint" style={{ fontSize: 13, marginTop: 8 }}>
            Cadence: nudge toward <b className="num" style={{ color: 'var(--text-2)' }}>173–176 spm</b> with the Coros metronome.
          </p>
        )}
      </div>

      <details className="disclose card" style={{ padding: 0 }}>
        <summary className="row" style={{ padding: 14 }}>
          <span className="glyph" style={{ color: 'var(--mobility)' }}><Icon name="mobility" /></span>
          <span className="grow" style={{ fontWeight: 600 }}>Pre-run routine · 5 min</span>
          <span className="num faint">{preDone}/{preRun.length}</span>
          <Icon name="down" size={18} />
        </summary>
        <div style={{ padding: '0 10px 10px' }}>
          {preRun.map((i) => {
            const k = `pre-${i.id}`;
            return (
              <button key={i.id} className={`drill${checks[k] ? ' on' : ''}`} style={{ ['--accent' as string]: 'var(--mobility)' }} onClick={() => patch({ checks: { ...checks, [k]: !checks[k] } })}>
                <span className={`check${checks[k] ? ' on' : ''}`} style={{ ['--accent' as string]: 'var(--mobility)' }}>{checks[k] && <Icon name="check" size={16} stroke={3} />}</span>
                <span className="grow">
                  <div className="name">{i.name}</div>
                  <div className="dose">{i.dose}</div>
                </span>
              </button>
            );
          })}
        </div>
      </details>

      {(run.kind === 'long' || run.miles >= 8) && (
        <LongRunPrep miles={run.miles} checks={checks} toggle={(k) => patch({ checks: { ...checks, [k]: !checks[k] } })} />
      )}

      <div className="section-title"><h2>Log your run</h2>{log.strava && <span className="faint" style={{ fontSize: 12.5 }}>edit anything below</span>}</div>
      {log.strava && <FromStrava id={log.strava.id} name={log.strava.name} />}
      {(r.an?.zones || r.an?.h1) && (
        <div className="card flat">
          <div className="row between" style={{ marginBottom: 8 }}>
            <span style={{ fontWeight: 600 }}>How it went</span>
            <span className="faint" style={{ fontSize: 12.5 }}>
              {r.an.easyPct !== undefined && <>{r.an.easyPct}% at ≤145 bpm</>}
              {r.elev && Number(r.elev) > 0 && <> · +{r.elev} ft</>}
            </span>
          </div>
          {r.an.zones && <ZoneBar zones={r.an.zones} />}
          {r.an.h1 && <div style={{ marginTop: 12 }}><HalfCompare an={r.an} /></div>}
        </div>
      )}
      <div className="grid2">
        <div className="field">
          <label>Distance (mi)</label>
          <input className="input big" inputMode="decimal" placeholder={String(run.miles)} value={r.miles ?? ''} onChange={(e) => setRun({ miles: e.target.value })} />
        </div>
        <div className="field">
          <label>Time (min or h:mm:ss)</label>
          <input className="input big" inputMode="numeric" placeholder="48:30" value={r.minutes ?? ''} onChange={(e) => setRun({ minutes: e.target.value })} />
        </div>
        <div className="field">
          <label>Avg heart rate</label>
          <input className="input big" inputMode="numeric" placeholder="138" value={r.avgHr ?? ''} onChange={(e) => setRun({ avgHr: e.target.value })} />
        </div>
        <div className="field">
          <label>Cadence (spm)</label>
          <input className="input big" inputMode="numeric" placeholder="172" value={r.cadence ?? ''} onChange={(e) => setRun({ cadence: e.target.value })} />
        </div>
      </div>
      {(pace || hrOk !== undefined) && (
        <div className="row wrap">
          {pace && <span className="chip run">Pace <b className="num">{fmtPace(pace)}/mi</b></span>}
          {hrOk === true && <span className="chip lighter"><Icon name="check" size={14} /> HR in range</span>}
          {hrOk === false && <span className="chip test"><Icon name="alert" size={14} /> HR outside {lo}–{hi}</span>}
        </div>
      )}

      {run.kind === 'z2check' && cpTime && (
        <div className="card" style={{ borderColor: 'color-mix(in srgb, var(--test) 45%, var(--line))' }}>
          <div className="row between">
            <div>
              <div style={{ fontWeight: 650 }}>Zone 2 check pace</div>
              <div className="faint" style={{ fontSize: 12.5 }}>Avg pace for the 3 miles at 137–141 bpm · baseline {z2?.start ?? '12:09'}</div>
            </div>
            <input
              className="input big"
              style={{ width: 110 }}
              placeholder="12:00"
              value={z2?.[cpTime] ?? ''}
              onChange={(e) => setCheckpoint('z2pace', cpTime, e.target.value)}
            />
          </div>
        </div>
      )}

      <div className="field">
        <label>Any pain on the run?</label>
        <PainEntry
          onRun
          value={r.pain ?? (r.shin !== undefined ? { shin: { lvl: r.shin } } : {})}
          onChange={(pain) => setRun({ pain, shin: pain.shin?.lvl })}
        />
      </div>
      <ShinAdvice value={runPainMax(r)} />

      <div className="field">
        <label>How did it feel?</label>
        <Segmented
          value={String(r.rpe ?? '')}
          onChange={(v) => setRun({ rpe: Number(v) })}
          options={[
            { value: '1', label: 'Easy' },
            { value: '2', label: 'Moderate' },
            { value: '3', label: 'Hard' },
          ]}
        />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ strength

const topReps = (reps?: string) => {
  const nums = (reps ?? '').match(/\d+/g)?.map(Number) ?? [];
  if (!nums.length) return undefined;
  // "5–6" → 6, "10/leg" → 10, "15 s/side" → 15
  return reps?.includes('–') ? Math.max(...nums.slice(0, 2)) : nums[0];
};

function StrengthPanel({ session, week, log, patch, onEditItem }: { session: Session; week: Week; log: SessionLog; patch: (p: Partial<SessionLog>) => void; onEditItem: (i?: Item) => void }) {
  const program = useStore((s) => s.program);
  const logs = useStore((s) => s.logs);
  const units = useStore((s) => s.settings.units);
  const moveItem = useStore((s) => s.moveItem);
  const hops = session.items.filter((i) => i.block === 'hops');
  const lifts = session.items.filter((i) => i.block !== 'hops');
  const phase = PHASE_INFO[week.phase];
  const checks = log.checks ?? {};
  const sets = log.sets ?? {};

  const setRows = (it: Item): SetLog[] => {
    const n = Math.max(it.sets ?? 3, sets[it.id]?.length ?? 0);
    return Array.from({ length: n }, (_, i) => sets[it.id]?.[i] ?? {});
  };
  const updateSet = (it: Item, idx: number, p: Partial<SetLog>) => {
    const rows = setRows(it);
    rows[idx] = { ...rows[idx], ...p };
    patch({ sets: { ...sets, [it.id]: rows } });
  };

  const sv = !!session.strava;
  return (
    <div className="stack">
      {sv && <StravaWorkoutCard session={session} week={week} log={log} />}
      {sv && (hops.length > 0 || lifts.length > 0) && (
        <div className="section-title" style={{ marginTop: 18 }}>
          <h2>Top-up · ~10 min</h2>
          <span className="faint" style={{ fontSize: 12.5 }}>fills this week’s gaps</span>
        </div>
      )}
      {!sv && (phase.rir || week.num === 0) && (
        <div className="callout info">
          <span className="ic"><Icon name="flame" /></span>
          <span>
            {week.num === 0 ? (
              <><strong>2 light sets each.</strong> Re-learn the movements; nothing should feel hard.</>
            ) : (
              <>
                <strong>Effort: {phase.rir}.</strong> Add weight once you hit the top of the range with clean form.
                {week.lighter && <> Lighter week — one set dropped, keep the weights the same.</>}
              </>
            )}
          </span>
        </div>
      )}

      {hops.length > 0 && (
        <>
          <div className="section-title" style={{ marginTop: 8 }}>
            <h2>{sv ? 'Hops' : 'Hops first · 5 min'}</h2>
            <span className="faint" style={{ fontSize: 12.5 }}>Only if shins are 0–2/10</span>
          </div>
          {hops.map((it) => (
            <DrillRow key={it.id} item={it} on={!!checks[it.id]} accent="var(--strength)" onToggle={() => patch({ checks: { ...checks, [it.id]: !checks[it.id] } })} onEdit={() => onEditItem(it)} />
          ))}
        </>
      )}

      {(!sv || lifts.length > 0) && <div className="section-title"><h2>{sv ? 'Strength top-up' : 'Lifts'}</h2><span className="faint" style={{ fontSize: 12.5 }}>{units}</span></div>}
      {lifts.map((it, idx) => {
        const last = lastSetsFor(program, logs, it.key, session.id);
        const top = topReps(it.reps);
        const hitTop = !!(last && top && last.sets.length && last.sets.every((s) => Number(s.r) >= top));
        const rows = setRows(it);
        const doneCount = rows.filter((r) => r.done).length;
        return (
          <div key={it.id} className="ex">
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <div className="grow">
                <div className="name">{it.name}</div>
                {it.equipment && <div className="eq">{it.equipment}</div>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="rx">{it.sets}×{it.reps}</div>
                {it.load && <div className="faint" style={{ fontSize: 12 }}>{it.load}</div>}
              </div>
            </div>
            <div className="row wrap flags" style={{ gap: 6 }}>
              {it.leftFirst && <span className="chip strength">Left first</span>}
              {it.extraLeftSet && <span className="chip strength">+1 left set</span>}
              {it.note && <span className="chip">{it.note}</span>}
              {hitTop && <span className="chip lighter"><Icon name="up" size={14} /> Add weight</span>}
            </div>
            {last && (
              <div className="last">
                Last ({last.week === 'R1' || last.week === 'R2' ? last.week : `wk ${last.week}`}):{' '}
                <span className="num">
                  {last.sets.filter((s) => s.w || s.r).map((s) => `${s.w || 'BW'}×${s.r || '–'}`).join(' · ')}
                </span>
              </div>
            )}
            <div className="set-grid">
              <span className="h" />
              <span className="h">{it.tracksWeight === false ? 'Load' : units}</span>
              <span className="h">Reps</span>
              <span className="h" style={{ textAlign: 'center' }}>{doneCount}/{rows.length}</span>
              {rows.map((row, i) => (
                <SetRow
                  key={i}
                  i={i}
                  row={row}
                  wPh={last?.sets[i]?.w || (it.tracksWeight === false ? 'BW' : '–')}
                  rPh={String(top ?? '')}
                  onChange={(p) => updateSet(it, i, p)}
                />
              ))}
            </div>
            <div className="row" style={{ marginTop: 10, gap: 6 }}>
              <button className="btn sm ghost" onClick={() => patch({ sets: { ...sets, [it.id]: [...rows, {}] } })}>
                <Icon name="plus" size={15} /> Set
              </button>
              <span className="grow" />
              <button className="icon-btn plain" aria-label="Move up" disabled={idx === 0} onClick={() => moveItem(week.id, session.id, it.id, -1)}>
                <Icon name="up" size={18} />
              </button>
              <button className="icon-btn plain" aria-label="Move down" disabled={idx === lifts.length - 1} onClick={() => moveItem(week.id, session.id, it.id, 1)}>
                <Icon name="down" size={18} />
              </button>
              <button className="btn sm" onClick={() => onEditItem(it)}>
                <Icon name="swap" size={15} /> Edit / swap
              </button>
            </div>
          </div>
        );
      })}
      <button className="add-slot" onClick={() => onEditItem()}>
        + Add exercise
      </button>
    </div>
  );
}

function SetRow({ i, row, wPh, rPh, onChange }: { i: number; row: SetLog; wPh: string; rPh: string; onChange: (p: Partial<SetLog>) => void }) {
  return (
    <>
      <span className="i">{i + 1}</span>
      <input className="input" inputMode="decimal" placeholder={wPh} value={row.w ?? ''} onChange={(e) => onChange({ w: e.target.value })} aria-label={`Set ${i + 1} weight`} />
      <input className="input" inputMode="numeric" placeholder={rPh} value={row.r ?? ''} onChange={(e) => onChange({ r: e.target.value })} aria-label={`Set ${i + 1} reps`} />
      <button
        className={`check${row.done ? ' on' : ''}`}
        style={{ ['--accent' as string]: 'var(--strength)' }}
        aria-label={`Set ${i + 1} done`}
        onClick={() =>
          onChange({
            done: !row.done,
            // Tapping done on an empty row accepts the placeholder values.
            w: row.w || (!row.done && !['–', 'BW'].includes(wPh) ? wPh : row.w),
            r: row.r || (!row.done ? rPh : row.r),
          })
        }
      >
        {row.done && <Icon name="check" size={18} stroke={3} />}
      </button>
    </>
  );
}

// ------------------------------------------------------------------ mobility

function DrillRow({ item, on, accent, onToggle, onEdit }: { item: Item; on: boolean; accent: string; onToggle: () => void; onEdit: () => void }) {
  return (
    <div className={`drill${on ? ' on' : ''}`} style={{ ['--accent' as string]: accent }}>
      <button className={`check${on ? ' on' : ''}`} onClick={onToggle} aria-label={`Done: ${item.name}`}>
        {on && <Icon name="check" size={16} stroke={3} />}
      </button>
      <button className="grow" style={{ background: 'none', border: 0, textAlign: 'left', padding: 0 }} onClick={onToggle}>
        <div className="name">{item.name}</div>
        <div className="dose">
          <span className="num" style={{ color: 'var(--text)' }}>{item.dose}</span>
          {item.note && <> · {item.note}</>}
        </div>
      </button>
      <button className="icon-btn plain" onClick={onEdit} aria-label={`Edit ${item.name}`}>
        <Icon name="edit" size={17} />
      </button>
    </div>
  );
}

function DrillList({ session, log, patch, onEditItem }: { session: Session; log: SessionLog; patch: (p: Partial<SessionLog>) => void; onEditItem: (i?: Item) => void }) {
  const checks = log.checks ?? {};
  const n = session.items.filter((i) => checks[i.id]).length;
  return (
    <div>
      <div className="row between" style={{ margin: '0 2px 10px' }}>
        <span className="label">{session.minutes ? `${session.minutes} min · ` : ''}tap to tick off</span>
        <span className="num" style={{ color: 'var(--mobility)', fontWeight: 700 }}>{n}/{session.items.length}</span>
      </div>
      {session.items.map((it) => (
        <DrillRow key={it.id} item={it} on={!!checks[it.id]} accent={`var(--${session.pillar})`} onToggle={() => patch({ checks: { ...checks, [it.id]: !checks[it.id] } })} onEdit={() => onEditItem(it)} />
      ))}
      <button className="add-slot" onClick={() => onEditItem()}>+ Add drill</button>
    </div>
  );
}

// ------------------------------------------------------------------ checkpoints

export const CP_TESTS: { key: CheckpointKey; label: string; unit: string; how?: string }[] = [
  { key: 'ktwL', label: 'Knee-to-wall, left', unit: 'cm', how: 'Knee on the wall; slide the foot back until the heel lifts. Measure toe to wall.' },
  { key: 'ktwR', label: 'Knee-to-wall, right', unit: 'cm' },
  { key: 'calfL', label: 'Calf raises, left', unit: 'reps', how: 'Step edge, straight knee, full range, one rep every 2 s until form breaks.' },
  { key: 'calfR', label: 'Calf raises, right', unit: 'reps' },
  { key: 'bridgeL', label: 'Glute bridge, left', unit: 'reps', how: 'Shoulders down, one foot planted, other leg straight. Reps to fatigue.' },
  { key: 'bridgeR', label: 'Glute bridge, right', unit: 'reps' },
];

function CheckpointPanel({ time }: { time: 'start' | 'w4' | 'w8' | 'w12' }) {
  const cps = useStore((s) => s.checkpoints);
  const set = useStore((s) => s.setCheckpoint);
  return (
    <div className="stack">
      <div className="callout info">
        <span className="ic"><Icon name="info" /></span>
        <span>Test when you're fresh. You're looking for the <strong>left/right gap to close</strong> over the block. Results feed the Progress charts.</span>
      </div>
      {[0, 2, 4].map((i) => {
        const L = CP_TESTS[i];
        const R = CP_TESTS[i + 1];
        return (
          <div key={L.key} className="card">
            <div style={{ fontWeight: 650 }}>{L.label.replace(', left', '')}</div>
            <p className="faint" style={{ fontSize: 12.5, marginTop: 2 }}>{L.how}</p>
            <div className="grid2" style={{ marginTop: 10 }}>
              {[L, R].map((t) => (
                <div key={t.key} className="field">
                  <label>{t.key.endsWith('L') ? 'Left' : 'Right'} ({t.unit})</label>
                  <input className="input big" inputMode="decimal" value={cps[t.key]?.[time] ?? ''} onChange={(e) => set(t.key, time, e.target.value)} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ editing

function DetailsEditor({ week, session, onClose }: { week: Week; session: Session; onClose: () => void }) {
  const update = useStore((s) => s.updateSession);
  const notify = useUI((s) => s.notify);
  const [d, setD] = useState({
    title: session.title,
    subtitle: session.subtitle ?? '',
    miles: session.run ? String(session.run.miles) : '',
    workout: session.run?.workout ?? '',
    minutes: session.minutes ? String(session.minutes) : '',
    optional: !!session.optional,
  });
  return (
    <Sheet
      short
      onClose={onClose}
      eyebrow="Edit session"
      title={d.title || 'Session'}
      accent={`var(--${session.pillar})`}
      footer={
        <button
          className="btn primary block"
          onClick={() => {
            const miles = parseFloat(d.miles);
            update(week.id, session.id, {
              title: d.title.trim() || session.title,
              subtitle: d.subtitle.trim() || undefined,
              minutes: Number(d.minutes) || undefined,
              optional: d.optional,
              run: session.run ? { ...session.run, miles: Number.isFinite(miles) ? miles : session.run.miles, workout: d.workout.trim() || undefined } : undefined,
            });
            notify('Session updated');
            onClose();
          }}
        >
          Save
        </button>
      }
    >
      <div className="stack">
        <div className="field">
          <label>Title</label>
          <input className="input" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        </div>
        {session.run ? (
          <div className="grid2">
            <div className="field">
              <label>Miles</label>
              <input className="input big" inputMode="decimal" value={d.miles} onChange={(e) => setD({ ...d, miles: e.target.value })} />
            </div>
            <div className="field">
              <label>Workout</label>
              <input className="input" value={d.workout} placeholder="+ 6 strides" onChange={(e) => setD({ ...d, workout: e.target.value })} />
            </div>
          </div>
        ) : (
          <div className="field">
            <label>Minutes</label>
            <input className="input" inputMode="numeric" value={d.minutes} onChange={(e) => setD({ ...d, minutes: e.target.value })} />
          </div>
        )}
        <div className="field">
          <label>Description</label>
          <input className="input" value={d.subtitle} onChange={(e) => setD({ ...d, subtitle: e.target.value })} />
        </div>
        <Segmented
          value={d.optional ? 'opt' : 'req'}
          onChange={(v) => setD({ ...d, optional: v === 'opt' })}
          options={[
            { value: 'req', label: 'Planned' },
            { value: 'opt', label: 'Optional' },
          ]}
        />
        {session.run && <p className="faint" style={{ fontSize: 12.5 }}>Changing miles here doesn't rename the session; edit the title too if you like.</p>}
      </div>
    </Sheet>
  );
}

function MoveSheet({ week, weekIdx, day, session, onClose, onMoved }: { week: Week; weekIdx: number; day: number; session: Session; onClose: () => void; onMoved: () => void }) {
  const program = useStore((s) => s.program);
  const settings = useStore((s) => s.settings);
  const move = useStore((s) => s.moveSession);
  const notify = useUI((s) => s.notify);
  const [wi, setWi] = useState(weekIdx);
  const target = program.weeks[wi];
  const dates = weekDays(settings, wi);
  return (
    <Sheet short onClose={onClose} eyebrow="Move session" title={session.title} accent={`var(--${session.pillar})`}>
      <div className="row between" style={{ marginBottom: 12 }}>
        <button className="icon-btn" disabled={wi === 0} onClick={() => setWi(wi - 1)} aria-label="Previous week">
          <Icon name="left" />
        </button>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 700, fontFamily: 'var(--display)' }}>{target.label}</div>
          <div className="faint" style={{ fontSize: 12.5 }}>{fmtShort(dates[0])} – {fmtShort(dates[6])}</div>
        </div>
        <button className="icon-btn" disabled={wi === program.weeks.length - 1} onClick={() => setWi(wi + 1)} aria-label="Next week">
          <Icon name="right" />
        </button>
      </div>
      {target.days.map((d, i) => {
        const here = wi === weekIdx && i === day;
        return (
          <button
            key={i}
            className="list-btn"
            disabled={here}
            style={here ? { opacity: 0.45 } : undefined}
            onClick={() => {
              move(week.id, session.id, target.id, i);
              notify(`Moved to ${DOW[i]} ${fmtShort(dates[i])}`);
              onMoved();
            }}
          >
            <div style={{ width: 52 }}>
              <div style={{ fontWeight: 700, fontFamily: 'var(--display)' }}>{DOW[i]}</div>
              <div className="faint" style={{ fontSize: 12 }}>{fmtShort(dates[i])}</div>
            </div>
            <div className="grow row wrap" style={{ gap: 5 }}>
              {d.sessions.length === 0 && <span className="faint" style={{ fontSize: 13 }}>Empty</span>}
              {d.sessions.map((s) => (
                <span key={s.id} className={`chip ${s.pillar}`}>
                  <Icon name={PILLAR_ICON[s.pillar]} size={13} /> {s.title}
                </span>
              ))}
            </div>
            {here ? <span className="faint" style={{ fontSize: 12 }}>Now</span> : <Icon name="right" size={18} />}
          </button>
        );
      })}
    </Sheet>
  );
}
