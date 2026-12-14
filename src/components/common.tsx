import { useEffect, type ReactNode } from 'react';
import { Icon } from './Icon';

export function Sheet({
  onClose,
  title,
  eyebrow,
  accent,
  children,
  footer,
  short,
  right,
}: {
  onClose: () => void;
  title: ReactNode;
  eyebrow?: ReactNode;
  accent?: string;
  children: ReactNode;
  footer?: ReactNode;
  short?: boolean;
  right?: ReactNode;
}) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className={`sheet${short ? ' short' : ''}`} role="dialog" aria-modal style={{ ['--accent' as string]: accent }}>
        {accent && <div className="sheet-band" />}
        <div className="sheet-grip" />
        <div className="sheet-head">
          <div className="grow">
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            <h3 style={{ marginTop: eyebrow ? 4 : 0 }}>{title}</h3>
          </div>
          {right}
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </>
  );
}

export function Ring({ value, max, color, size = 64, stroke = 7, children }: { value: number; max: number; color: string; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max ? Math.min(1, value / max) : 0;
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--surface-3)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          style={{ transition: 'stroke-dasharray 0.5s ease' }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color }}>{children}</div>
    </div>
  );
}

export const painZone = (n: number) => (n <= 2 ? 'good' : n <= 5 ? 'warn' : 'bad');

export function PainScale({ value, onChange, compact, label = 'Pain' }: { value?: number; onChange: (n: number | undefined) => void; compact?: boolean; label?: string }) {
  return (
    <div>
      <div className={`pain${compact ? ' compact' : ''}`} role="radiogroup" aria-label={`${label} 0 to 10`}>
        {Array.from({ length: 11 }, (_, n) => (
          <button
            key={n}
            role="radio"
            aria-checked={value === n}
            className={`z-${painZone(n)}${value === n ? ' on' : ''}`}
            onClick={() => onChange(value === n ? undefined : n)}
          >
            {n}
          </button>
        ))}
      </div>
      {!compact && <div className="pain-scale">
        <span style={{ borderColor: 'var(--good)' }}>0–2 carry on</span>
        <span style={{ borderColor: 'var(--warn)' }}>3–5 repeat week</span>
        <span style={{ borderColor: 'var(--bad)' }}>6+ stop &amp; get checked</span>
      </div>}
    </div>
  );
}

export function ShinAdvice({ value }: { value?: number }) {
  if (value === undefined) return null;
  const z = painZone(value);
  if (z === 'good')
    return (
      <div className="callout good">
        <span className="ic"><Icon name="check" /></span>
        <span><strong>Carry on.</strong> If it's no worse tomorrow morning, keep progressing.</span>
      </div>
    );
  if (z === 'warn')
    return (
      <div className="callout warn">
        <span className="ic"><Icon name="alert" /></span>
        <span><strong>Hold steady.</strong> Repeat last week's mileage next week and skip hops. Use the weekly check-in to apply it in one tap.</span>
      </div>
    );
  return (
    <div className="callout bad">
      <span className="ic"><Icon name="alert" /></span>
      <span><strong>Stop running and get it checked.</strong> Pain above 5, or sharp pain in one spot on the bone, can be a stress reaction.</span>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
