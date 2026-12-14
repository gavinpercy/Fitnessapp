import type { Session } from '../types';
import { useStore } from '../store';
import { useUI } from '../ui';
import { Icon, PILLAR_ICON } from './Icon';
import { fmtMinutes } from '../lib/dates';

export const sessionMeta = (s: Session) => {
  const bits: string[] = [];
  if (s.run) {
    if (!s.title.includes(`${s.run.miles} mi`)) bits.push(`${s.run.miles} mi`);
    if (s.run.workout && !s.title.includes(s.run.workout)) bits.push(s.run.workout);
    bits.push(s.run.kind === 'z2check' ? '137–141 bpm' : s.run.kind === 'recovery' ? '120–140 bpm' : '125–145 bpm');
  } else if (s.strava) {
    bits.push('In Strava · 45 min');
    if (s.items.length) bits.push(`+${s.items.length} top-up`);
    return bits.join(' · ');
  } else if (s.minutes && !s.subtitle?.includes('min')) bits.push(fmtMinutes(s.minutes));
  if (s.items.length) bits.push(`${s.items.length} ${s.pillar === 'strength' ? 'exercises' : 'moves'}`);
  if (!s.run && s.subtitle) bits.push(s.subtitle);
  return bits.join(' · ');
};

export function SessionCard({ weekId, session }: { weekId: string; session: Session }) {
  const log = useStore((s) => s.logs[session.id]);
  const toggle = useStore((s) => s.toggleDone);
  const open = useUI((s) => s.openSession);
  const notify = useUI((s) => s.notify);
  const done = !!log?.done;
  const isRest = session.pillar === 'rest';
  return (
    <div
      className={`session${done ? ' done' : ''}${log?.skipped ? ' skipped' : ''}`}
      style={{ ['--accent' as string]: `var(--${session.pillar})` }}
      role="button"
      tabIndex={0}
      onClick={() => open(weekId, session.id)}
      onKeyDown={(e) => e.key === 'Enter' && open(weekId, session.id)}
    >
      <div className="glyph">
        <Icon name={PILLAR_ICON[session.pillar]} size={22} />
      </div>
      <div className="grow">
        <div className="row" style={{ gap: 8 }}>
          <span className="title">{session.title}</span>
          {session.optional && <span className="chip" style={{ padding: '2px 7px', fontSize: 11 }}>Optional</span>}
        </div>
        <div className="sub">{log?.skipped ? 'Skipped' : sessionMeta(session)}</div>
      </div>
      {!isRest && (
        <button
          className={`check${done ? ' on' : ''}`}
          aria-label={done ? 'Mark not done' : 'Mark done'}
          onClick={(e) => {
            e.stopPropagation();
            toggle(session.id);
            if (!done) notify('Logged ✓ — tap the card to add details');
          }}
        >
          {done && <Icon name="check" size={16} stroke={3} />}
        </button>
      )}
    </div>
  );
}
