export const parseISO = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const sameDay = (a: Date, b: Date) => toISO(a) === toISO(b);

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DOW_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const fmtShort = (d: Date) => `${MON[d.getMonth()]} ${d.getDate()}`;

export const fmtRange = (a: Date, b: Date) =>
  a.getMonth() === b.getMonth() ? `${fmtShort(a)}–${b.getDate()}` : `${fmtShort(a)} – ${fmtShort(b)}`;

/** Monday=0 … Sunday=6 */
export const dowIdx = (d: Date) => (d.getDay() + 6) % 7;

/** "Today", allowing ?date=2026-12-21 for previewing other days. */
export const today = () => {
  const q = new URLSearchParams(location.search).get('date');
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return parseISO(q);
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

/** Parse "45", "45:30", "1:05:00" → minutes. */
export const parseDuration = (s?: string): number | undefined => {
  if (!s) return undefined;
  const parts = s.trim().split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return undefined;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts[0] + parts[1] / 60;
  return parts[0] * 60 + parts[1] + parts[2] / 60;
};

/** minutes/mile → "12:09" */
export const fmtPace = (minPerMile?: number) => {
  if (!minPerMile || !Number.isFinite(minPerMile)) return '–';
  let m = Math.floor(minPerMile);
  let s = Math.round((minPerMile - m) * 60);
  if (s === 60) {
    m += 1;
    s = 0;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
};

/** "12:09" → 12.15 */
export const parsePace = (s?: string) => {
  if (!s) return undefined;
  const m = s.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return undefined;
  return Number(m[1]) + Number(m[2]) / 60;
};

export const fmtMinutes = (min?: number) => {
  if (!min) return '';
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h} h ${m}` : `${h} h`;
};
