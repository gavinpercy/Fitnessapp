import { useEffect, useRef, useState } from 'react';
import { useStore, plannedMiles, loggedMiles } from '../store';
import { useUI } from '../ui';
import { locate, weekDays } from '../lib/plan';
import { DOW, fmtShort, sameDay, today } from '../lib/dates';
import { PHASE_INFO } from '../data/program';
import { ADD_TEMPLATES } from '../data/library';
import { Icon, PILLAR_ICON } from '../components/Icon';
import { Sheet } from '../components/common';
import { sessionMeta } from '../components/SessionCard';

export function Plan() {
  const program = useStore((s) => s.program);
  const settings = useStore((s) => s.settings);
  const logs = useStore((s) => s.logs);
  const checkIns = useStore((s) => s.checkIns);
  const st = useStore();
  const { planWeek, showPlanWeek, openSession, openCheckIn, notify } = useUI();
  const pos = locate(program, settings);
  const currentIdx = pos.kind === 'in' ? pos.weekIdx : pos.kind === 'after' ? program.weeks.length - 1 : 0;
  const idx = Math.max(0, program.weeks.findIndex((w) => w.id === (planWeek ?? program.weeks[currentIdx].id)));
  const week = program.weeks[idx];
  const dates = weekDays(settings, idx);
  const [editing, setEditing] = useState(false);
  const [addDay, setAddDay] = useState<number>();
  const [swapFrom, setSwapFrom] = useState<number>();
  const [menu, setMenu] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);
  const now = today();

  useEffect(() => {
    stripRef.current?.querySelector('.wk.active')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [idx]);

  const pm = plannedMiles(week);
  const lm = loggedMiles(week, logs);
  const phase = PHASE_INFO[week.phase];
  const phases = ['recovery', 'base', 'build', 'heavy'] as const;

  return (
    <>
      <div className="screen-head">
        <div>
          <div className="eyebrow">Durability Block · 12 weeks</div>
          <h1>Plan</h1>
        </div>
        <button className={`btn sm ${editing ? 'primary' : ''}`} onClick={() => { setEditing(!editing); setSwapFrom(undefined); }}>
          <Icon name={editing ? 'check' : 'edit'} size={16} /> {editing ? 'Done' : 'Edit week'}
        </button>
      </div>

      <div className="phase-line">
        {phases.map((p) => <div key={p} className={week.phase === p ? 'on' : ''} />)}
      </div>
      <div className="phase-labels">
        {phases.map((p) => <span key={p} style={week.phase === p ? { color: 'var(--text)' } : undefined}>{PHASE_INFO[p].label}</span>)}
      </div>

      <div className="week-strip" ref={stripRef} style={{ marginTop: 10 }}>
        {program.weeks.map((w, i) => {
          const p = plannedMiles(w);
          const l = loggedMiles(w, logs);
          return (
            <button
              key={w.id}
              className={`wk phase-${w.phase}${i === idx ? ' active' : ''}${i === currentIdx && pos.kind === 'in' ? ' current' : ''}${w.lighter ? ' lighter' : ''}`}
              onClick={() => showPlanWeek(w.id)}
            >
              <div className="n">{w.short}</div>
              <div className="m num">{p ? `${p} mi` : '—'}</div>
              <div className="bar"><i style={{ width: `${p ? Math.min(100, (l / p) * 100) : 0}%` }} /></div>
            </button>
          );
        })}
      </div>

      <div className="card" style={{ marginTop: 6 }}>
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="row" style={{ gap: 8 }}>
              <h2 style={{ fontSize: 21 }}>{week.label}</h2>
              {week.lighter && <span className="chip lighter">Lighter</span>}
            </div>
            <div className="muted" style={{ fontSize: 13.5, marginTop: 3 }}>{fmtShort(dates[0])} – {fmtShort(dates[6])} · {phase.label}</div>
          </div>
          <button className="icon-btn" onClick={() => setMenu(true)} aria-label="Week actions"><Icon name="more" /></button>
        </div>
        <p style={{ fontSize: 14, marginTop: 10, lineHeight: 1.45 }}>{week.focus}</p>
        <div className="stats" style={{ marginTop: 12 }}>
          <div className="stat">
            <div className="v" style={{ color: 'var(--run)' }}>{+lm.toFixed(1)}<span className="faint" style={{ fontSize: 13 }}>/{pm}</span></div>
            <div className="k">Miles</div>
          </div>
          <div className="stat">
            <div className="v" style={{ fontSize: 15, lineHeight: '27px' }}>{week.rir ? week.rir.replace('reps in reserve', 'RIR').replace('~', '') : 'Light'}</div>
            <div className="k">Reps in reserve</div>
          </div>
          <button className="stat" style={{ border: 0, textAlign: 'left' }} onClick={() => openCheckIn(week.id)}>
            <div className="v" style={{ fontSize: 15, lineHeight: '27px', color: checkIns[week.id] ? 'var(--good)' : 'var(--test)' }}>
              {checkIns[week.id] ? 'Done ✓' : 'Check in'}
            </div>
            <div className="k">How it went</div>
          </button>
        </div>
      </div>

      {editing && (
        <div className="callout info" style={{ marginTop: 10 }}>
          <span className="ic"><Icon name="info" /></span>
          <span>
            {swapFrom === undefined
              ? <>Tap <b>⇅</b> on a day to swap it with another, <b>+</b> to add a session, or open any session to move, edit or remove it.</>
              : <>Now tap the day to swap <b>{DOW[swapFrom]}</b> with.</>}
          </span>
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        {week.days.map((d, i) => {
          const isToday = sameDay(dates[i], now);
          return (
            <div
              key={i}
              className={`day${isToday ? ' today' : ''}`}
              style={swapFrom !== undefined ? { borderColor: swapFrom === i ? 'var(--run)' : 'var(--line)', cursor: 'pointer' } : undefined}
              onClick={() => {
                if (swapFrom === undefined || swapFrom === i) return;
                st.swapDays(week.id, swapFrom, i);
                notify(`Swapped ${DOW[swapFrom]} ↔ ${DOW[i]}`);
                setSwapFrom(undefined);
              }}
            >
              <div className="day-head">
                <div className="row" style={{ gap: 0 }}>
                  <span className="d">{DOW[i]}</span>
                  <span className="date">{fmtShort(dates[i])}</span>
                  {isToday && <span className="chip run" style={{ marginLeft: 8, padding: '2px 8px', fontSize: 11 }}>Today</span>}
                </div>
                {editing && (
                  <div className="edit-tools">
                    <button
                      className="icon-btn"
                      aria-label={`Swap ${DOW[i]}`}
                      style={swapFrom === i ? { background: 'var(--run)', color: '#1a0f0a' } : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSwapFrom(swapFrom === i ? undefined : i);
                      }}
                    >
                      <Icon name="swap" size={16} />
                    </button>
                    <button className="icon-btn" aria-label={`Add to ${DOW[i]}`} onClick={(e) => { e.stopPropagation(); setAddDay(i); }}>
                      <Icon name="plus" size={16} />
                    </button>
                  </div>
                )}
              </div>
              {d.sessions.length === 0 && <div className="faint" style={{ fontSize: 13.5, padding: '4px 2px' }}>Nothing planned</div>}
              {d.sessions.map((s) => {
                const l = logs[s.id];
                return (
                  <button
                    key={s.id}
                    className={`pill${l?.done ? ' done' : ''}`}
                    style={{ ['--accent' as string]: `var(--${s.pillar})`, opacity: l?.skipped ? 0.5 : 1 }}
                    onClick={(e) => {
                      if (swapFrom !== undefined) return;
                      e.stopPropagation();
                      openSession(week.id, s.id);
                    }}
                  >
                    <span className="bar-acc" />
                    <span style={{ color: `var(--${s.pillar})` }}><Icon name={PILLAR_ICON[s.pillar]} size={18} /></span>
                    <span className="grow">
                      <div className="t">
                        {s.title}
                        {s.edited && <span className="tag-edited" style={{ marginLeft: 6 }}>• edited</span>}
                      </div>
                      <div className="s">{l?.skipped ? 'Skipped' : sessionMeta(s)}{s.optional && !s.subtitle?.toLowerCase().includes('optional') ? ' · optional' : ''}</div>
                    </span>
                    {s.pillar !== 'rest' && <span className="tick">{l?.done && <Icon name="check" size={14} stroke={3} />}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {addDay !== undefined && (
        <Sheet short onClose={() => setAddDay(undefined)} eyebrow={`Add to ${DOW[addDay]} ${fmtShort(dates[addDay])}`} title="Add a session">
          {ADD_TEMPLATES.map((t) => (
            <button
              key={t.key}
              className="list-btn"
              onClick={() => {
                st.addSession(week.id, addDay, t.key);
                notify(`${t.title} added to ${DOW[addDay]}`);
                setAddDay(undefined);
              }}
            >
              <span style={{ color: `var(--${t.pillar})` }}><Icon name={PILLAR_ICON[t.pillar]} /></span>
              <span className="grow">
                <div style={{ fontWeight: 600 }}>{t.title}</div>
                <div className="faint" style={{ fontSize: 12.5 }}>{t.miles ? `${t.miles} mi — edit after adding` : t.subtitle ?? ''}</div>
              </span>
              <Icon name="plus" size={18} />
            </button>
          ))}
        </Sheet>
      )}

      {menu && (
        <Sheet short onClose={() => setMenu(false)} eyebrow={week.label} title="Adjust this week">
          <button className="list-btn" onClick={() => { setMenu(false); openCheckIn(week.id); }}>
            <span style={{ color: 'var(--test)' }}><Icon name="chat" /></span>
            <span className="grow"><div style={{ fontWeight: 600 }}>Weekly check-in</div><div className="faint" style={{ fontSize: 12.5 }}>Log how it went; get a suggestion for next week</div></span>
          </button>
          {idx > 0 && program.weeks[idx - 1].days.some((d) => d.sessions.some((s) => s.run)) && (
            <button
              className="list-btn"
              onClick={() => {
                st.repeatMileage(week.id);
                notify(`${week.label} now matches last week's mileage`);
                setMenu(false);
              }}
            >
              <span style={{ color: 'var(--run)' }}><Icon name="repeat" /></span>
              <span className="grow"><div style={{ fontWeight: 600 }}>Repeat last week's mileage</div><div className="faint" style={{ fontSize: 12.5 }}>Shin pain rule: 3–5/10 → hold mileage</div></span>
            </button>
          )}
          <button
            className="list-btn"
            onClick={() => {
              st.skipHops(week.id);
              notify('Hops removed for this week');
              setMenu(false);
            }}
          >
            <span style={{ color: 'var(--strength)' }}><Icon name="skip" /></span>
            <span className="grow"><div style={{ fontWeight: 600 }}>Skip hops this week</div><div className="faint" style={{ fontSize: 12.5 }}>When shins are above 2/10</div></span>
          </button>
          <button
            className="list-btn"
            onClick={() => {
              if (confirm(`Reset ${week.label} to the original plan? Your logged data stays.`)) {
                st.resetWeek(week.id);
                notify(`${week.label} reset to original`);
                setMenu(false);
              }
            }}
          >
            <span className="faint"><Icon name="reset" /></span>
            <span className="grow"><div style={{ fontWeight: 600 }}>Reset week to original</div><div className="faint" style={{ fontSize: 12.5 }}>Undo all edits, swaps and moves for this week</div></span>
          </button>
        </Sheet>
      )}
    </>
  );
}
