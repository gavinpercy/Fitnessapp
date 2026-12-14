import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CheckIn,
  CheckpointKey,
  CheckpointTime,
  DailyCheck,
  Item,
  Program,
  Session,
  SessionLog,
  Settings,
  StravaState,
  Week,
} from './types';
import { buildProgram, buildWeek, convertStrength, newId, retopWeek, EASY_HR } from './data/program';
import { workoutByKey } from './data/stravaStrength';
import { locate } from './lib/plan';
import { ADD_TEMPLATES } from './data/library';
import { addDays, parseISO, toISO } from './lib/dates';

export type Scope = 'session' | 'forward';

interface State {
  program: Program;
  logs: Record<string, SessionLog>;
  checkIns: Record<string, CheckIn>;
  /** Morning checks by date (yyyy-mm-dd). */
  daily: Record<string, DailyCheck>;
  setDaily: (date: string, c: DailyCheck) => void;
  checkpoints: Partial<Record<CheckpointKey, Partial<Record<CheckpointTime, string>>>>;
  settings: Settings;
  strava: StravaState;

  // strava
  setStrava: (p: Partial<StravaState>) => void;
  applySync: (p: Pick<State, 'program' | 'logs'> & { imported: Record<string, string>; checkpoints?: State['checkpoints'] }) => void;

  // logging
  patchLog: (sessionId: string, patch: Partial<SessionLog>) => void;
  toggleDone: (sessionId: string) => void;
  setCheckIn: (weekId: string, c: CheckIn) => void;
  setCheckpoint: (k: CheckpointKey, t: CheckpointTime, v: string) => void;

  // editing the plan
  updateSession: (weekId: string, sessionId: string, patch: Partial<Session>) => void;
  moveSession: (weekId: string, sessionId: string, toWeekId: string, toDay: number) => void;
  swapDays: (weekId: string, a: number, b: number) => void;
  deleteSession: (weekId: string, sessionId: string) => void;
  addSession: (weekId: string, day: number, templateKey: string) => void;
  updateItem: (weekId: string, sessionId: string, itemId: string, patch: Partial<Item>, scope?: Scope) => void;
  removeItem: (weekId: string, sessionId: string, itemId: string, scope?: Scope) => void;
  addItem: (weekId: string, sessionId: string, item: Omit<Item, 'id'>) => void;
  moveItem: (weekId: string, sessionId: string, itemId: string, dir: -1 | 1) => void;
  updatePreRun: (items: Item[]) => void;
  repeatMileage: (weekId: string) => void;
  skipHops: (weekId: string) => void;
  resetWeek: (weekId: string) => void;
  /** Pick which Strava workout a strength day is; top-ups across the week are re-worked. */
  setStravaWorkout: (weekId: string, sessionId: string, workout: string) => void;
  setStrengthMode: (mode: 'strava' | 'plan') => void;

  // settings
  setSettings: (p: Partial<Settings>) => void;
  shiftStart: (days: number) => void;
  importAll: (data: unknown) => boolean;
  resetAll: () => void;
}

const DEFAULT_SETTINGS: Settings = { startDate: '2026-12-07', units: 'lb', easyPace: 12, strengthMode: 'strava' };

const currentWeekIdx = (program: Program, settings: Settings) => {
  const pos = locate(program, settings);
  return pos.kind === 'in' ? pos.weekIdx : pos.kind === 'before' ? 0 : program.weeks.length;
};

const mapWeek = (p: Program, weekId: string, fn: (w: Week) => Week): Program => ({
  ...p,
  weeks: p.weeks.map((w) => (w.id === weekId ? fn(w) : w)),
});

const mapSession = (w: Week, sessionId: string, fn: (s: Session) => Session): Week => ({
  ...w,
  days: w.days.map((d) => ({ sessions: d.sessions.map((s) => (s.id === sessionId ? fn(s) : s)) })),
});

const findSession = (p: Program, weekId: string, sessionId: string) => {
  const w = p.weeks.find((x) => x.id === weekId);
  for (const d of w?.days ?? []) for (const s of d.sessions) if (s.id === sessionId) return s;
  return undefined;
};

/** Apply fn to the given session and, if scope is forward, to same-key sessions in later weeks. */
const forEachScoped = (
  p: Program,
  weekId: string,
  sessionId: string,
  scope: Scope,
  fn: (s: Session) => Session,
): Program => {
  const src = findSession(p, weekId, sessionId);
  if (!src) return p;
  const startNum = p.weeks.find((w) => w.id === weekId)!.num;
  return {
    ...p,
    weeks: p.weeks.map((w) => {
      if (w.id === weekId) return mapSession(w, sessionId, fn);
      if (scope !== 'forward' || w.num <= startNum) return w;
      return {
        ...w,
        days: w.days.map((d) => ({ sessions: d.sessions.map((s) => (s.key === src.key ? fn(s) : s)) })),
      };
    }),
  };
};

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      program: buildProgram(),
      logs: {},
      checkIns: {},
      daily: {},
      checkpoints: { z2pace: { start: '12:09' } },
      settings: DEFAULT_SETTINGS,
      strava: { imported: {} },

      setDaily: (date, c) => set((st) => ({ daily: { ...st.daily, [date]: { ...c, at: new Date().toISOString() } } })),
      setStrava: (p) => set((st) => ({ strava: { ...st.strava, ...p } })),
      applySync: ({ program, logs, imported, checkpoints }) =>
        set((st) => ({
          program,
          logs,
          checkpoints: checkpoints ?? st.checkpoints,
          strava: { ...st.strava, imported: { ...st.strava.imported, ...imported }, lastSync: new Date().toISOString() },
        })),

      patchLog: (id, patch) =>
        set((st) => ({ logs: { ...st.logs, [id]: { ...st.logs[id], ...patch } } })),

      toggleDone: (id) =>
        set((st) => {
          const cur = st.logs[id] ?? {};
          const done = !cur.done;
          return {
            logs: { ...st.logs, [id]: { ...cur, done, skipped: done ? false : cur.skipped, at: done ? new Date().toISOString() : undefined } },
          };
        }),

      setCheckIn: (weekId, c) =>
        set((st) => ({ checkIns: { ...st.checkIns, [weekId]: { ...c, savedAt: new Date().toISOString() } } })),

      setCheckpoint: (k, t, v) =>
        set((st) => ({ checkpoints: { ...st.checkpoints, [k]: { ...st.checkpoints[k], [t]: v } } })),

      updateSession: (weekId, sessionId, patch) =>
        set((st) => ({
          program: mapWeek(st.program, weekId, (w) =>
            mapSession(w, sessionId, (s) => ({ ...s, ...patch, edited: true })),
          ),
        })),

      moveSession: (weekId, sessionId, toWeekId, toDay) =>
        set((st) => {
          const s = findSession(st.program, weekId, sessionId);
          if (!s) return st;
          let p = mapWeek(st.program, weekId, (w) => ({
            ...w,
            days: w.days.map((d) => ({ sessions: d.sessions.filter((x) => x.id !== sessionId) })),
          }));
          p = mapWeek(p, toWeekId, (w) => ({
            ...w,
            days: w.days.map((d, i) => (i === toDay ? { sessions: [...d.sessions.filter((x) => x.pillar !== 'rest' || s.pillar === 'rest'), s] } : d)),
          }));
          return { program: p };
        }),

      swapDays: (weekId, a, b) =>
        set((st) => ({
          program: mapWeek(st.program, weekId, (w) => {
            const days = [...w.days];
            [days[a], days[b]] = [days[b], days[a]];
            return { ...w, days };
          }),
        })),

      deleteSession: (weekId, sessionId) =>
        set((st) => ({
          program: mapWeek(st.program, weekId, (w) => ({
            ...w,
            days: w.days.map((d) => ({ sessions: d.sessions.filter((x) => x.id !== sessionId) })),
          })),
        })),

      addSession: (weekId, day, templateKey) =>
        set((st) => {
          const t = ADD_TEMPLATES.find((x) => x.key === templateKey);
          if (!t) return st;
          const week = st.program.weeks.find((w) => w.id === weekId)!;
          // Borrow items from the original plan so a re-added Strength A has this week's prescription.
          const ref = buildWeek(Math.max(week.num, 1));
          let items: Item[] = [];
          for (const d of ref.days) for (const s of d.sessions) if (s.key === t.key && !items.length) items = s.items;
          const id = newId(`${weekId}-d${day}-${t.key}`);
          const s: Session = {
            id,
            key: t.key,
            pillar: t.pillar,
            title: t.miles ? `${t.title} ${t.miles} mi` : t.title,
            subtitle: t.subtitle,
            minutes: t.minutes,
            run: t.miles ? { miles: t.miles, kind: t.key === 'run-long' ? 'long' : 'easy', hr: EASY_HR } : undefined,
            items: items.map((it) => ({ ...it, id: `${id}-${it.key}` })),
            edited: true,
          };
          return {
            program: mapWeek(st.program, weekId, (w) => ({
              ...w,
              days: w.days.map((d, i) => (i === day ? { sessions: [...d.sessions, s] } : d)),
            })),
          };
        }),

      updateItem: (weekId, sessionId, itemId, patch, scope = 'session') =>
        set((st) => {
          const src = findSession(st.program, weekId, sessionId)?.items.find((i) => i.id === itemId);
          if (!src) return st;
          return {
            program: forEachScoped(st.program, weekId, sessionId, scope, (s) => ({
              ...s,
              edited: true,
              items: s.items.map((i) => {
                if (i.id === itemId) return { ...i, ...patch };
                if (s.id !== sessionId && i.key === src.key) {
                  // Later weeks keep their own prescription; carry identity & cues forward.
                  const { name, equipment, note, leftFirst, extraLeftSet, tracksWeight } = { ...i, ...patch };
                  return { ...i, name, equipment, note, leftFirst, extraLeftSet, tracksWeight };
                }
                return i;
              }),
            })),
          };
        }),

      removeItem: (weekId, sessionId, itemId, scope = 'session') =>
        set((st) => {
          const src = findSession(st.program, weekId, sessionId)?.items.find((i) => i.id === itemId);
          if (!src) return st;
          return {
            program: forEachScoped(st.program, weekId, sessionId, scope, (s) => ({
              ...s,
              edited: true,
              items: s.items.filter((i) => !(i.id === itemId || (s.id !== sessionId && i.key === src.key))),
            })),
          };
        }),

      addItem: (weekId, sessionId, item) =>
        set((st) => ({
          program: mapWeek(st.program, weekId, (w) =>
            mapSession(w, sessionId, (s) => ({ ...s, edited: true, items: [...s.items, { ...item, id: newId(item.key) }] })),
          ),
        })),

      moveItem: (weekId, sessionId, itemId, dir) =>
        set((st) => ({
          program: mapWeek(st.program, weekId, (w) =>
            mapSession(w, sessionId, (s) => {
              const i = s.items.findIndex((x) => x.id === itemId);
              const j = i + dir;
              if (i < 0 || j < 0 || j >= s.items.length) return s;
              const items = [...s.items];
              [items[i], items[j]] = [items[j], items[i]];
              return { ...s, items, edited: true };
            }),
          ),
        })),

      updatePreRun: (items) => set((st) => ({ program: { ...st.program, preRun: items } })),

      /** Shin-pain rule: repeat the previous week's mileage in this week. */
      repeatMileage: (weekId) =>
        set((st) => {
          const idx = st.program.weeks.findIndex((w) => w.id === weekId);
          const prev = st.program.weeks[idx - 1];
          if (!prev) return st;
          // Match runs by type (long ↔ long, hills ↔ hills…), then by order, so moved runs still line up.
          const prevRuns = prev.days.flatMap((d) => d.sessions.filter((x) => x.run));
          const curRuns = st.program.weeks[idx].days.flatMap((d) => d.sessions.filter((x) => x.run));
          const used = new Set<string>();
          const match = new Map<string, number>();
          for (const c of curRuns) {
            const m = prevRuns.find((x) => !used.has(x.id) && x.key === c.key);
            if (m) { used.add(m.id); match.set(c.id, m.run!.miles); }
          }
          for (const c of curRuns) {
            if (match.has(c.id)) continue;
            const m = prevRuns.find((x) => !used.has(x.id));
            if (m) { used.add(m.id); match.set(c.id, m.run!.miles); }
          }
          return {
            program: mapWeek(st.program, weekId, (w) => ({
              ...w,
              days: w.days.map((d) => ({
                sessions: d.sessions.map((s) => {
                  const m = match.get(s.id);
                  if (!s.run || m === undefined) return s;
                  return { ...s, edited: true, run: { ...s.run, miles: m }, title: s.title.replace(/\d+(\.\d+)? mi/, `${m} mi`) };
                }),
              })),
            })),
          };
        }),

      skipHops: (weekId) =>
        set((st) => ({
          program: mapWeek(st.program, weekId, (w) => ({
            ...w,
            days: w.days.map((d) => ({
              sessions: d.sessions.map((s) =>
                s.items.some((i) => i.block === 'hops')
                  ? { ...s, edited: true, items: s.items.filter((i) => i.block !== 'hops') }
                  : s,
              ),
            })),
          })),
        })),

      resetWeek: (weekId) =>
        set((st) => {
          const w = st.program.weeks.find((x) => x.id === weekId);
          if (!w) return st;
          return { program: mapWeek(st.program, weekId, () => buildWeek(w.num, st.settings.strengthMode ?? 'strava')) };
        }),

      setStravaWorkout: (weekId, sessionId, workout) =>
        set((st) => {
          const wo = workoutByKey(workout);
          if (!wo) return st;
          return {
            program: mapWeek(st.program, weekId, (w) =>
              retopWeek(
                mapSession(w, sessionId, (s) => ({ ...s, title: wo.name, subtitle: wo.focus, minutes: 45, strava: { workout: wo.key }, edited: true })),
                st.logs,
              ),
            ),
          };
        }),

      setStrengthMode: (mode) =>
        set((st) => ({
          settings: { ...st.settings, strengthMode: mode },
          program: convertStrength(st.program, mode, currentWeekIdx(st.program, st.settings), st.logs),
        })),

      setSettings: (p) => set((st) => ({ settings: { ...st.settings, ...p } })),

      shiftStart: (days) =>
        set((st) => ({
          settings: { ...st.settings, startDate: toISO(addDays(parseISO(st.settings.startDate), days)) },
        })),

      importAll: (data) => {
        const d = data as Partial<State>;
        if (!d || typeof d !== 'object' || !d.program?.weeks) return false;
        set({
          program: d.program,
          logs: d.logs ?? {},
          checkIns: d.checkIns ?? {},
          daily: d.daily ?? {},
          checkpoints: d.checkpoints ?? {},
          settings: { ...DEFAULT_SETTINGS, ...d.settings },
        });
        return true;
      },

      resetAll: () =>
        set({
          program: buildProgram(get().settings.strengthMode ?? 'strava'),
          logs: {},
          checkIns: {},
          daily: {},
          checkpoints: { z2pace: { start: '12:09' } },
          settings: get().settings,
          // Keep the Strava link, but let past activities be imported again into the fresh plan.
          strava: { ...get().strava, imported: {}, lastSync: undefined, backupReady: false },
        }),
    }),
    {
      name: 'durability-block',
      version: 3,
      migrate: (persisted, version) => {
        const st = persisted as Pick<State, 'program' | 'logs' | 'settings'>;
        if (version < 2 && st?.program?.weeks) {
          // Strength days move to Strava's Strength for Running workouts from this week on.
          st.settings = { ...DEFAULT_SETTINGS, ...st.settings, strengthMode: 'strava' };
          st.program = convertStrength(st.program, 'strava', currentWeekIdx(st.program, st.settings), st.logs ?? {});
        }
        if (version < 3 && st?.program?.weeks && (st.settings?.strengthMode ?? 'strava') === 'strava') {
          // Glute med now counts twice a week (outer-hip pain): re-work the top-ups.
          st.program = { ...st.program, weeks: st.program.weeks.map((w) => retopWeek(w, st.logs ?? {})) };
        }
        return st as unknown as State;
      },
      partialize: (s) => ({
        program: s.program,
        logs: s.logs,
        checkIns: s.checkIns,
        daily: s.daily,
        checkpoints: s.checkpoints,
        settings: s.settings,
        strava: s.strava,
      }),
    },
  ),
);

// ---------------------------------------------------------------- selectors

export const weekStart = (settings: Settings, weekIndex: number) =>
  addDays(parseISO(settings.startDate), weekIndex * 7);

export const plannedMiles = (w: Week) =>
  w.days.reduce((a, d) => a + d.sessions.reduce((b, s) => b + (s.run?.miles ?? 0), 0), 0);

export const loggedMiles = (w: Week, logs: Record<string, SessionLog>) =>
  w.days.reduce(
    (a, d) =>
      a +
      d.sessions.reduce((b, s) => {
        const l = logs[s.id];
        if (!s.run || !l?.done) return b;
        const m = parseFloat(l.run?.miles ?? '');
        return b + (Number.isFinite(m) ? m : s.run.miles);
      }, 0),
    0,
  );

export const pillarCounts = (w: Week, logs: Record<string, SessionLog>) => {
  const c = { run: [0, 0], strength: [0, 0], mobility: [0, 0] } as Record<'run' | 'strength' | 'mobility', [number, number]>;
  for (const d of w.days)
    for (const s of d.sessions) {
      if (s.optional) continue;
      if (s.pillar === 'run' || s.pillar === 'strength' || s.pillar === 'mobility') {
        c[s.pillar][1]++;
        if (logs[s.id]?.done) c[s.pillar][0]++;
      }
    }
  return c;
};

export const maxShin = (w: Week, logs: Record<string, SessionLog>) => {
  let m: number | undefined;
  for (const d of w.days)
    for (const s of d.sessions) {
      const v = logs[s.id]?.run?.shin;
      if (v !== undefined) m = Math.max(m ?? 0, v);
    }
  return m;
};

/** Most recent logged sets for an exercise key, before the given session. */
export const lastSetsFor = (
  program: Program,
  logs: Record<string, SessionLog>,
  key: string,
  beforeSessionId: string,
) => {
  let last: { sets: SessionLog['sets'] extends Record<string, infer V> | undefined ? V : never; week: string } | undefined;
  for (const w of program.weeks)
    for (const d of w.days)
      for (const s of d.sessions) {
        if (s.id === beforeSessionId) return last;
        const it = s.items.find((i) => i.key === key);
        const sets = it && logs[s.id]?.sets?.[it.id];
        if (sets && sets.some((x) => x.w || x.r)) last = { sets, week: w.short };
      }
  return last;
};
