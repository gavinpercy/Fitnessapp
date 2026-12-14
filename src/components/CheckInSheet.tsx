import { useState } from 'react';
import type { CheckIn } from '../types';
import { useStore, maxShin, pillarCounts, plannedMiles, loggedMiles } from '../store';
import { useUI } from '../ui';
import { Icon } from './Icon';
import { PainScale, Sheet, painZone, Segmented } from './common';

const FEELS = ['Rough', 'Meh', 'Solid', 'Strong', 'Flying'];

export function CheckInHost() {
  const weekId = useUI((s) => s.checkInWeek);
  const close = useUI((s) => s.openCheckIn);
  if (!weekId) return null;
  return <CheckInSheet key={weekId} weekId={weekId} onClose={() => close(undefined)} />;
}

function CheckInSheet({ weekId, onClose }: { weekId: string; onClose: () => void }) {
  const st = useStore();
  const notify = useUI((s) => s.notify);
  const idx = st.program.weeks.findIndex((w) => w.id === weekId);
  const week = st.program.weeks[idx];
  const next = st.program.weeks[idx + 1];
  const logged = maxShin(week, st.logs);
  const [c, setC] = useState<CheckIn>(st.checkIns[weekId] ?? { shinMax: logged });
  const counts = pillarCounts(week, st.logs);
  const pm = plannedMiles(week);
  const lm = loggedMiles(week, st.logs);
  const save = () => st.setCheckIn(weekId, c);

  const shin = c.shinMax === undefined && c.hipMax === undefined ? undefined : Math.max(c.shinMax ?? 0, c.hipMax ?? 0);
  const zone = shin === undefined ? undefined : painZone(shin);
  const struggling = (c.feel !== undefined && c.feel <= 1) || c.legs === 'sore';

  return (
    <Sheet
      onClose={() => {
        save();
        onClose();
      }}
      eyebrow="Weekly check-in"
      title={`How did ${week.label.toLowerCase()} go?`}
      accent="var(--test)"
      footer={
        <button
          className="btn primary block"
          onClick={() => {
            save();
            notify('Check-in saved');
            onClose();
          }}
        >
          Save check-in
        </button>
      }
    >
      <div className="stack">
        <div className="stats">
          <div className="stat">
            <div className="v" style={{ color: 'var(--run)' }}>{lm.toFixed(lm % 1 ? 1 : 0)}<span className="faint" style={{ fontSize: 13 }}>/{pm}</span></div>
            <div className="k">Miles</div>
          </div>
          <div className="stat">
            <div className="v" style={{ color: 'var(--strength)' }}>{counts.strength[0]}<span className="faint" style={{ fontSize: 13 }}>/{counts.strength[1]}</span></div>
            <div className="k">Strength</div>
          </div>
          <div className="stat">
            <div className="v" style={{ color: 'var(--mobility)' }}>{counts.mobility[0]}<span className="faint" style={{ fontSize: 13 }}>/{counts.mobility[1]}</span></div>
            <div className="k">Mobility</div>
          </div>
        </div>

        <div className="field">
          <label>Overall</label>
          <div className="segmented">
            {FEELS.map((f, i) => (
              <button key={f} className={c.feel === i ? 'on' : ''} onClick={() => setC({ ...c, feel: i })}>
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Worst shin pain this week {logged !== undefined && <span style={{ textTransform: 'none' }}>(runs logged: {logged})</span>}</label>
          <PainScale value={c.shinMax} onChange={(v) => setC({ ...c, shinMax: v })} />
        </div>
        <div className="field">
          <label>Worst outer hip / glute med pain this week</label>
          <PainScale value={c.hipMax} onChange={(v) => setC({ ...c, hipMax: v })} />
        </div>
        <div className="field">
          <label>Legs right now</label>
          <Segmented
            value={(c.legs ?? '') as NonNullable<CheckIn['legs']>}
            onChange={(v) => setC({ ...c, legs: v })}
            options={[
              { value: 'fresh', label: 'Fresh' },
              { value: 'normal', label: 'Normal' },
              { value: 'heavy', label: 'Heavy' },
              { value: 'sore', label: 'Sore' },
            ]}
          />
        </div>
        <div className="grid2">
          <div className="field">
            <label>Avg sleep (h)</label>
            <input className="input" inputMode="decimal" value={c.sleep ?? ''} onChange={(e) => setC({ ...c, sleep: e.target.value })} placeholder="7.5" />
          </div>
        </div>
        <div className="field">
          <label>Notes</label>
          <textarea className="textarea" value={c.notes ?? ''} onChange={(e) => setC({ ...c, notes: e.target.value })} placeholder="Life, stress, niggles, wins…" />
        </div>

        <div className="section-title"><h2>Recommendation for next week</h2></div>
        {zone === undefined && c.feel === undefined && (
          <p className="faint" style={{ fontSize: 14 }}>Fill in shin and hip pain and how the week felt to get a suggestion.</p>
        )}
        {zone === 'bad' && (
          <div className="callout bad">
            <span className="ic"><Icon name="alert" /></span>
            <span><strong>Stop running and get it checked.</strong> Above 5/10 (or sharp pain in one spot on the shin bone) needs a physio or doctor before you build again. Strength for the upper leg and mobility are fine if pain-free.</span>
          </div>
        )}
        {zone === 'warn' && next && (
          <div className="callout warn" style={{ flexDirection: 'column' }}>
            <span><strong>Hold steady:</strong> repeat this week's mileage in {next.label} and skip hops.</span>
            <div className="row wrap">
              <button
                className="btn sm"
                onClick={() => {
                  st.repeatMileage(next.id);
                  st.skipHops(next.id);
                  notify(`${next.label}: mileage held, hops removed`);
                }}
              >
                <Icon name="repeat" size={15} /> Apply to {next.label}
              </button>
            </div>
          </div>
        )}
        {struggling && zone !== 'bad' && (
          <div className="callout warn" style={{ flexDirection: 'column' }}>
            <span><strong>Legs not bouncing back?</strong> The plan says it's fine to push everything back a week. That shifts all dates by 7 days; nothing you've logged is lost.</span>
            <div className="row wrap">
              <button
                className="btn sm"
                onClick={() => {
                  if (confirm('Shift the whole plan one week later?')) {
                    st.shiftStart(7);
                    notify('Plan pushed back one week');
                  }
                }}
              >
                <Icon name="calendar" size={15} /> Push plan back 1 week
              </button>
            </div>
          </div>
        )}
        {zone === 'good' && !struggling && (
          <div className="callout good">
            <span className="ic"><Icon name="check" /></span>
            <span><strong>Progress as planned.</strong> Don't add extra miles on good weeks — the lighter weeks are there for a reason.</span>
          </div>
        )}
      </div>
    </Sheet>
  );
}
