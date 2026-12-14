import { useStore } from '../store';
import { useUI } from '../ui';
import { locate, weekDays } from '../lib/plan';
import { DOW_LONG, fmtShort, today, toISO } from '../lib/dates';
import { Icon } from '../components/Icon';
import { StravaToday } from '../components/Strava';
import { TodayBrief, Tomorrow } from '../components/Brief';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export function Today() {
  const program = useStore((s) => s.program);
  const settings = useStore((s) => s.settings);
  const showPlanWeek = useUI((s) => s.showPlanWeek);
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
  const todays = week.days[pos.day].sessions;
  const nextDay = pos.day < 6 ? week.days[pos.day + 1] : program.weeks[pos.weekIdx + 1]?.days[0];
  const nextWeekId = pos.day < 6 ? week.id : program.weeks[pos.weekIdx + 1]?.id;

  return (
    <>
      <Head eyebrow={`${DOW_LONG[pos.day]}, ${fmtShort(now)}`} title={greeting()} />
      <StravaToday />
      <TodayBrief week={week} day={pos.day} todays={todays} date={toISO(now)} />
      {nextDay && nextWeekId && <Tomorrow sessions={nextDay.sessions} weekId={nextWeekId} label={pos.day < 6 ? 'Tomorrow' : 'Monday'} />}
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
