import { useState } from 'react';
import type { Item, Pillar } from '../types';
import { ALTERNATIVES } from '../data/library';
import { Sheet, Segmented } from './common';
import { Icon } from './Icon';
import type { Scope } from '../store';

export function ItemEditor({
  item,
  pillar,
  isNew,
  allowForward,
  onSave,
  onRemove,
  onClose,
}: {
  item: Partial<Item>;
  pillar: Pillar;
  isNew?: boolean;
  allowForward: boolean;
  onSave: (patch: Partial<Item>, scope: Scope) => void;
  onRemove?: (scope: Scope) => void;
  onClose: () => void;
}) {
  const [d, setD] = useState<Partial<Item>>(item);
  const [scope, setScope] = useState<Scope>('session');
  const isLift = pillar === 'strength' && d.block !== 'hops';
  const alts = item.key ? ALTERNATIVES[item.key] ?? [] : [];
  const up = (p: Partial<Item>) => setD((x) => ({ ...x, ...p }));

  return (
    <Sheet
      onClose={onClose}
      eyebrow={isNew ? 'Add exercise' : 'Edit or swap'}
      title={d.name || 'New exercise'}
      accent={`var(--${pillar})`}
      footer={
        <>
          {onRemove && !isNew && (
            <button className="btn danger" onClick={() => onRemove(scope)} aria-label="Remove">
              <Icon name="trash" size={18} />
            </button>
          )}
          <button
            className="btn primary grow"
            disabled={!d.name?.trim()}
            onClick={() => onSave({ ...d, name: d.name?.trim() }, scope)}
          >
            {isNew ? 'Add' : 'Save changes'}
          </button>
        </>
      }
    >
      <div className="stack">
        {alts.length > 0 && (
          <div>
            <div className="label" style={{ marginBottom: 8 }}>Quick swap</div>
            <div className="chips">
              {alts.map((a) => (
                <button
                  key={a.name}
                  className={`chip ${d.name === a.name ? pillar : ''}`}
                  style={{ border: '1px solid var(--line)', padding: '8px 12px' }}
                  onClick={() => up({ name: a.name, equipment: a.equipment })}
                >
                  <Icon name="swap" size={14} /> {a.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <label>Name</label>
          <input className="input" value={d.name ?? ''} onChange={(e) => up({ name: e.target.value })} placeholder="e.g. Reverse lunge" />
        </div>
        {isLift ? (
          <>
            <div className="field">
              <label>Equipment</label>
              <input className="input" value={d.equipment ?? ''} onChange={(e) => up({ equipment: e.target.value })} />
            </div>
            <div className="grid3">
              <div className="field">
                <label>Sets</label>
                <input className="input" inputMode="numeric" value={d.sets ?? ''} onChange={(e) => up({ sets: Number(e.target.value.replace(/\D/g, '')) || undefined })} />
              </div>
              <div className="field">
                <label>Reps</label>
                <input className="input" value={d.reps ?? ''} onChange={(e) => up({ reps: e.target.value })} placeholder="8/leg" />
              </div>
              <div className="field">
                <label>Load</label>
                <input className="input" value={d.load ?? ''} onChange={(e) => up({ load: e.target.value })} placeholder="heavy" />
              </div>
            </div>
            <div className="row wrap">
              <button className={`chip ${d.leftFirst ? 'strength' : ''}`} style={{ padding: '8px 12px' }} onClick={() => up({ leftFirst: !d.leftFirst })}>
                {d.leftFirst && <Icon name="check" size={14} />} Left side first
              </button>
              <button className={`chip ${d.extraLeftSet ? 'strength' : ''}`} style={{ padding: '8px 12px' }} onClick={() => up({ extraLeftSet: !d.extraLeftSet })}>
                {d.extraLeftSet && <Icon name="check" size={14} />} +1 extra left set
              </button>
              <button className={`chip ${d.tracksWeight !== false ? 'strength' : ''}`} style={{ padding: '8px 12px' }} onClick={() => up({ tracksWeight: d.tracksWeight === false })}>
                {d.tracksWeight !== false && <Icon name="check" size={14} />} Log weight
              </button>
            </div>
          </>
        ) : (
          <div className="field">
            <label>Dose</label>
            <input className="input" value={d.dose ?? ''} onChange={(e) => up({ dose: e.target.value })} placeholder="2×45 s per side" />
          </div>
        )}
        <div className="field">
          <label>Cue / note</label>
          <input className="input" value={d.note ?? ''} onChange={(e) => up({ note: e.target.value })} placeholder="Optional" />
        </div>
        {allowForward && !isNew && (
          <div className="field">
            <label>Apply to</label>
            <Segmented
              value={scope}
              onChange={setScope}
              options={[
                { value: 'session', label: 'This session' },
                { value: 'forward', label: 'This + later weeks' },
              ]}
            />
            {scope === 'forward' && (
              <p className="faint" style={{ fontSize: 12.5 }}>
                Name, equipment and cues carry forward. Later weeks keep their own sets and reps unless you change them here.
              </p>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
