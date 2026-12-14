import type { Program, Settings } from '../types';
import { addDays, parseISO, today } from './dates';

export const weekDays = (settings: Settings, weekIdx: number) => {
  const start = addDays(parseISO(settings.startDate), weekIdx * 7);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
};

export type Position =
  | { kind: 'before'; daysUntil: number }
  | { kind: 'in'; weekIdx: number; day: number }
  | { kind: 'after' };

export const locate = (program: Program, settings: Settings, date = today()): Position => {
  const start = parseISO(settings.startDate);
  const diff = Math.round((date.getTime() - start.getTime()) / 86400000);
  if (diff < 0) return { kind: 'before', daysUntil: -diff };
  const weekIdx = Math.floor(diff / 7);
  if (weekIdx >= program.weeks.length) return { kind: 'after' };
  return { kind: 'in', weekIdx, day: diff % 7 };
};
