import { useStore, pillarCounts, plannedMiles, loggedMiles } from '../store';
import { useUI } from '../ui';
import { locate, weekDays } from '../lib/plan';
import { DOW_LONG, fmtShort, today } from '../lib/dates';
import { PHASE_INFO } from '../data/program';
import { SessionCard, sessionMeta } from '../components/SessionCard';
import { Icon, PILLAR_ICON } from '../components/Icon';
import { Ring } from '../components/common';
import { StravaToday } from '../components/Strava';
import { FocusStrip } from '../components/Coach';
import { focusAreas } from '../lib/coach';
import { MorningCheck } from '../components/Pain';
import { toISO, addDays } from '../lib/dates';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export function Today() {
  const program = useStore((s) => s.program);
  const settings = useStore((s) => s.settings);
  const logs = useStore((s) => s.logs);
  const checkIns = useStore((s) => s.checkIns);
  const moveSession = useStore((s) => s.moveSession);
  const daily = useStore((s) => s.daily);
  const { showPlanWeek, openCheckIn, openSession, setTab } = useUI();
  const pos = locate(program, settings);
  const now = today();

  if (pos.kind === 'before') {
    const w = program.weeks[0];
    return (
      <>
        <Head title={`${pos.daysUntil} days to go`} eyebrow={`${DOW_LONG[(now.getDay() + 6) % 7]}, ${fmtShort(now)}`} />
        <div className="card hero">
          <p className="muted">Your block starts with {w.label.toLowerCase()} on {fmtShort(weekDays(settings, 0)[0])}.</p>
          <button className="btn primary" style={{ marginTop: 14 }} onClick={() => showPlanWeek(w.id)}>Preview the plan</button>
        </div>
      </>
    );
  }
  if (pos.kind === 'after') {
    return (
      <>
        <Head title="Block complete" eyebrow="Durability Block" />
        <div className="card hero">
          <p className="muted">Twelve weeks done. Check your Progress tab for how the left/right gaps and Zone 2 pace moved.</p>
        </div>
      </>
    );
  }

  const week = program.weeks[pos.weekIdx];
  const dates = weekDays(settings, pos.weekIdx);
  const todays = week.days[pos.day].sessions;
  const counts = pillarCounts(week, logs);
  const pm = plannedMiles(week);
  const lm = loggedMiles(week, logs);
  const phase = PHASE_INFO[week.phase];
  const nextDay = pos.day < 6 ? week.days[pos.day + 1] : program.weeks[pos.weekIdx + 1]?.days[0];
  const nextWeekId = pos.day < 6 ? week.id : program.weeks[pos.weekIdx + 1]?.id;
  const weekendCheckIn = pos.day >= 5 && !checkIns[week.id];
  const blockWeek = week.num >= 1 ? week.num : 0;

  return (
    <>
      <Head eyebrow={`${DOW_LONG[pos.day]}, ${fmtShort(now)}`} title={greeting()} />
      <StravaToday />
      <MorningCheck date={toISO(now)} todays={todays} week={week} />

      {(() => {
        // Runs from the last 3 days that synced without a pain/effort rating.
        const unrated: { weekId: string; s: (typeof todays)[number]; day: number }[] = [];
        for (let back = 0; back <= 3; back++) {
          const p = locate(program, settings, addDays(now, -back));
          if (p.kind !== 'in') continue;
          const w = program.weeks[p.weekIdx];
          for (const s of w.days[p.day].sessions) {
            const l = logs[s.id];
            if (s.run && l?.done && l.strava && !l.run?.pain && l.run?.shin === undefined && !l.run?.rpe) unrated.push({ weekId: w.id, s, day: back });
          }
        }
        const u = unrated[0];
        if (!u) return null;
        return (
          <button className="list-btn" style={{ marginTop: 12, borderColor: 'color-mix(in srgb, var(--run) 45%, var(--line))' }} onClick={() => openSession(u.weekId, u.s.id)}>
            <span style={{ color: 'var(--run)' }}><Icon name="run" size={22} /></span>
            <span className="grow">
              <div style={{ fontWeight: 650 }}>Rate {u.day === 0 ? 'today’s' : u.day === 1 ? 'yesterday’s' : 'your'} {u.s.title.toLowerCase()}</div>
              <div className="muted" style={{ fontSize: 13 }}>2 taps: any shin or hip pain, and the mile it started.</div>
            </span>
            <Icon name="right" />
          </button>
        );
      })()}

      {/* Week hero */}
      <div className="card hero">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="row" style={{ gap: 8 }}>
              <h2 style={{ fontSize: 22 }}>{week.label}</h2>
              {week.lighter && <span className="chip lighter">Lighter</span>}
            </div>
            <p className="muted" style={{ fontSize: 13.5, marginTop: 4 }}>
              {phase.label} phase · {fmtShort(dates[0])} – {fmtShort(dates[6])}
            </p>
          </div>
          <button className="btn sm" onClick={() => showPlanWeek(week.id)}>
            Week <Icon name="right" size={16} />
          </button>
        </div>
        <p style={{ fontSize: 14.5, marginTop: 12, lineHeight: 1.45 }}>{week.focus}</p>

        {blockWeek > 0 && (
          <div style={{ marginTop: 14 }}>
            <div className="row between faint" style={{ fontSize: 11.5, marginBottom: 6 }}>
              <span>Block progress</span>
              <span className="num">Week {blockWeek} of 12</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 3 }}>
              {Array.from({ length: 12 }, (_, i) => (
                <div
                  key={i}
                  style={{
                    height: 6,
                    borderRadius: 4,
                    background: i + 1 < blockWeek ? 'var(--text-2)' : i + 1 === blockWeek ? 'var(--run)' : 'var(--surface-3)',
                    opacity: [3, 7, 11].includes(i) && i + 1 > blockWeek ? 0.55 : 1,
                  }}
                />
              ))}
            </div>
          </div>
        )}

        <div className="rings" style={{ marginTop: 16 }}>
          <div className="ring">
            <Ring value={lm} max={pm} color="var(--run)">
              <Icon name="run" size={20} />
            </Ring>
            <div className="val num">{+lm.toFixed(1)}<span className="faint">/{pm} mi</span></div>
            <div className="lbl">Run</div>
          </div>
          <div className="ring">
            <Ring value={counts.strength[0]} max={counts.strength[1]} color="var(--strength)">
              <Icon name="strength" size={20} />
            </Ring>
            <div className="val num">{counts.strength[0]}<span className="faint">/{counts.strength[1]}</span></div>
            <div className="lbl">Strength</div>
          </div>
          <div className="ring">
            <Ring value={counts.mobility[0]} max={counts.mobility[1]} color="var(--mobility)">
              <Icon name="mobility" size={20} />
            </Ring>
            <div className="val num">{counts.mobility[0]}<span className="faint">/{counts.mobility[1]}</span></div>
            <div className="lbl">Mobility</div>
          </div>
        </div>
      </div>

      <div className="section-title">
        <h2>Today</h2>
        <span className="muted">{todays.length ? `${todays.filter((s) => logs[s.id]?.done).length}/${todays.filter((s) => s.pillar !== 'rest').length} done` : ''}</span>
      </div>
      {todays.length === 0 ? (
        <div className="card empty">Nothing planned today. Enjoy it.</div>
      ) : (
        todays.map((s) => <SessionCard key={s.id} weekId={week.id} session={s} />)
      )}

      {todays.some((s) => s.pillar === 'run') && (
        <div className="callout info" style={{ marginTop: 10 }}>
          <span className="ic"><Icon name="heart" /></span>
          <span>Easy means <b className="num">125–145 bpm</b>. Do the 5-min pre-run routine first — it's inside the run card.</span>
        </div>
      )}

      {weekendCheckIn && (
        <button className="list-btn" style={{ marginTop: 16, borderColor: 'color-mix(in srgb, var(--test) 45%, var(--line))' }} onClick={() => openCheckIn(week.id)}>
          <span style={{ color: 'var(--test)' }}><Icon name="chat" size={22} /></span>
          <span className="grow">
            <div style={{ fontWeight: 650 }}>Weekly check-in</div>
            <div className="muted" style={{ fontSize: 13 }}>2 minutes. Get a recommendation for next week.</div>
          </span>
          <Icon name="right" />
        </button>
      )}

      {(() => {
        // Missed a strength day earlier this week? Offer to do it today (not the day before the long run).
        if (todays.some((s) => s.pillar === 'strength')) return null;
        const longTomorrow = week.days[pos.day + 1]?.sessions.some((s) => s.run?.kind === 'long');
        if (longTomorrow) return null;
        const missed = week.days.slice(0, pos.day).flatMap((d) => d.sessions).find((s) => s.pillar === 'strength' && !logs[s.id]?.done && !logs[s.id]?.skipped);
        if (!missed) return null;
        return (
          <div className="card makeup" style={{ marginTop: 16 }}>
            <div className="eyebrow" style={{ color: 'var(--strength)' }}>Strength catch-up</div>
            <div style={{ fontWeight: 600, fontSize: 15.5, marginTop: 4 }}>{missed.title} hasn’t happened yet</div>
            <p className="muted" style={{ fontSize: 13.5, marginTop: 2 }}>
              {counts.strength[0]}/{counts.strength[1]} strength done this week. Today works — it’s not the day before your long run.
            </p>
            <div className="row" style={{ gap: 8, marginTop: 10 }}>
              <button className="btn sm primary" onClick={() => moveSession(week.id, missed.id, week.id, pos.day)}>Move to today</button>
              <button className="btn sm ghost" onClick={() => openSession(week.id, missed.id)}>Open</button>
            </div>
          </div>
        );
      })()}

      {(() => {
        const focus = focusAreas(program, logs, settings, now, daily);
        return focus.some((f) => f.status !== 'none') ? (
          <div style={{ marginTop: 16 }}>
            <FocusStrip items={focus} onOpen={() => setTab('progress')} />
          </div>
        ) : null;
      })()}

      {nextDay && nextWeekId && (
        <>
          <div className="section-title">
            <h2>Up next</h2>
            <span className="muted">{pos.day < 6 ? DOW_LONG[pos.day + 1] : 'Monday'}</span>
          </div>
          <div className="card flat">
            {nextDay.sessions.length === 0 && <span className="faint">Nothing planned</span>}
            {nextDay.sessions.map((s) => (
              <button key={s.id} className="row" style={{ background: 'none', border: 0, width: '100%', padding: '6px 0', textAlign: 'left' }} onClick={() => openSession(nextWeekId, s.id)}>
                <span style={{ color: `var(--${s.pillar})` }}><Icon name={PILLAR_ICON[s.pillar]} size={18} /></span>
                <span className="grow">
                  <span style={{ fontWeight: 600 }}>{s.title}</span>
                  <span className="faint" style={{ fontSize: 13 }}> · {sessionMeta(s)}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Head({ eyebrow, title }: { eyebrow: string; title: string }) {
  const setTab = useUI((s) => s.setTab);
  return (
    <div className="screen-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
      </div>
      <button className="icon-btn" onClick={() => setTab('guide')} aria-label="Guide & settings">
        <Icon name="settings" size={19} />
      </button>
    </div>
  );
}
