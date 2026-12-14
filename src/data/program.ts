import type { Item, Phase, Program, Session, Week, RunKind, CheckpointTime } from '../types';

/**
 * The Post-Marathon Durability Block, encoded from the PDF.
 * Everything here is the *original* plan. The store keeps an editable copy,
 * and "Reset week" regenerates a week from this file.
 */

export const EASY_HR = '125–145 bpm';
export const Z2_HR = '137–141 bpm';
export const STEADY_HR = '150–158 bpm';
export const RECOVERY_HR = '120–140 bpm';

const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

// ---------------------------------------------------------------- mobility

const mob = (key: string, name: string, dose: string, note?: string): Item => ({
  id: uid(key),
  key,
  name,
  dose,
  note,
});

export const preRunRoutine = (): Item[] => [
  mob('pre-ktw', 'Knee-to-wall ankle rocks', '10 per side, 15 on the left'),
  mob('pre-swings', 'Leg swings', '10 each way per leg', 'Front-to-back and side-to-side'),
  mob('pre-bridge', 'Glute bridges', '10'),
  mob('pre-askip', 'A-skips', '2×20 m'),
];

const mobility1 = (): Item[] => [
  mob('m1-ktw', 'Knee-to-wall rocks', '2×10 right, 3×10 left'),
  mob('m1-kb-rocks', 'Kettlebell-loaded ankle rocks', '2×8 per side', 'Bell on your knee in a half-kneel'),
  mob('m1-squat', 'Deep squat hold, heels on slant board', '3×30 s'),
  mob('m1-soleus', 'Bent-knee calf (soleus) stretch', '2×45 s per side'),
  mob('m1-balance', 'Single-leg balance, eyes closed', '3×30 s per side'),
];

const mobility2 = (): Item[] => [
  mob('m2-9090', '90/90 hip switches', '2×8 per side'),
  mob('m2-flexor', 'Half-kneeling hip-flexor stretch', '2×45 s per side', 'Squeeze the glute of the back leg (front of hip & TFL)'),
  mob('m2-couch', 'Couch stretch', '60 s per side'),
  mob('m2-adductor', 'Adductor rock-backs', '2×10 per side'),
  mob('m2-abduction', 'Side-lying hip abduction', '2×12 + 1 extra set left', 'Toes pointed slightly down'),
];

const mobility3 = (): Item[] => [
  mob('m3-roll', 'Foam roll / lacrosse ball: TFL & calves', '60 s per spot'),
  mob('m3-wgs', "World's greatest stretch", '5 per side'),
  mob('m3-pigeon', 'Pigeon stretch', '60 s per side'),
  mob('m3-squat', 'Deep squat hold', '2×45 s'),
  mob('m3-books', 'Thoracic open books', '8 per side'),
];

// ---------------------------------------------------------------- strength

type Rx = [sets: number, reps: string, load?: string] | null;

interface LiftDef {
  key: string;
  name: string;
  equipment: string;
  rx: [Rx, Rx, Rx]; // weeks 1–4, 5–8, 9–12
  leftFirst?: boolean;
  extraLeftSet?: boolean;
  tracksWeight?: boolean;
  note?: string;
}

export const STRENGTH_A: LiftDef[] = [
  {
    key: 'calf-standing',
    name: 'Standing calf raise, straight knee',
    equipment: 'Smith machine, toes on a plate',
    note: '3 s down',
    rx: [[3, '12'], [4, '8'], [4, '6', 'heavy']],
  },
  {
    key: 'calf-seated',
    name: 'Seated calf raise, bent knee (soleus)',
    equipment: 'Bench, Smith bar or kettlebell on knees',
    rx: [[3, '15'], [3, '12'], [4, '10', 'heavy']],
  },
  {
    key: 'tib-raise',
    name: 'Tibialis raise (shins)',
    equipment: 'Back to wall, heels on slant board; cable ankle cuff later',
    rx: [[2, '20'], [3, '15', 'loaded'], [3, '12', 'loaded']],
  },
  {
    key: 'bss',
    name: 'Bulgarian split squat',
    equipment: 'Smith machine, rear foot on bench',
    leftFirst: true,
    extraLeftSet: true,
    rx: [[3, '10/leg'], [3, '8/leg'], [4, '6/leg', 'heavy']],
  },
  {
    key: 'cable-abd',
    name: 'Standing cable hip abduction',
    equipment: 'Cable with ankle cuff',
    leftFirst: true,
    extraLeftSet: true,
    rx: [[2, '15/side'], [3, '12/side'], [3, '10/side']],
  },
  {
    key: 'sled',
    name: 'Sled push',
    equipment: 'Sled',
    rx: [null, [4, '20 m', 'moderate'], [5, '20 m', 'heavy']],
  },
];

export const STRENGTH_B: LiftDef[] = [
  {
    key: 'rdl',
    name: 'Romanian deadlift',
    equipment: 'Barbell or Smith machine',
    rx: [[3, '10'], [4, '8'], [4, '5–6', 'heavy']],
  },
  {
    key: 'hip-thrust',
    name: 'Hip thrust',
    equipment: 'Barbell, back on bench',
    rx: [[3, '12'], [4, '8'], [4, '6', 'heavy']],
  },
  {
    key: 'sl-hip-thrust',
    name: 'Single-leg hip thrust',
    equipment: 'Bench, bodyweight then kettlebell',
    leftFirst: true,
    rx: [[2, '10/leg'], [3, '10/leg'], [3, '8/leg', 'loaded']],
  },
  {
    key: 'step-up',
    name: 'Step-up',
    equipment: 'Bench, kettlebell',
    leftFirst: true,
    rx: [[3, '8/leg'], [3, '8/leg', 'heavier'], [3, '6/leg', 'heavy']],
  },
  {
    key: 'sl-rdl',
    name: 'Single-leg Romanian deadlift',
    equipment: 'Kettlebell',
    leftFirst: true,
    rx: [[2, '10/leg'], [3, '8/leg'], [3, '8/leg', 'heavier']],
  },
  {
    key: 'calf-lower',
    name: 'Single-leg calf lowering',
    equipment: 'Slant board or step',
    note: 'Up on two feet, down on one over 4 s',
    leftFirst: true,
    extraLeftSet: true,
    rx: [[2, '10/leg'], [3, '10/leg', '+ kettlebell'], [3, '8/leg', 'heavy']],
  },
  {
    key: 'copenhagen',
    name: 'Copenhagen plank (inner thigh)',
    equipment: 'Knee on bench, then foot',
    tracksWeight: false,
    rx: [[2, '15 s/side'], [3, '20 s/side'], [3, '30 s/side', 'foot on bench']],
  },
  {
    key: 'pallof',
    name: 'Pallof press (core, anti-rotation)',
    equipment: 'Cable',
    rx: [[2, '10/side'], [3, '10/side'], [3, '12/side']],
  },
];

const hops = (week: number): Item[] => {
  const h = (key: string, name: string, dose: string, note?: string): Item => ({
    id: uid(key),
    key,
    name,
    dose,
    note,
    block: 'hops',
  });
  if (week <= 2) return [h('hop-pogo', 'Pogo hops', '2×15', 'Both feet, stiff ankles, small and fast')];
  if (week <= 4)
    return [h('hop-pogo', 'Pogo hops', '3×20', 'Both feet, stiff ankles'), h('hop-askip', 'A-skips', '2×20 m')];
  if (week <= 8)
    return [h('hop-pogo', 'Pogo hops', '3×20'), h('hop-line', 'Side-to-side line hops', '2×15 each way')];
  return [
    h('hop-slpogo', 'Single-leg pogos (left first)', '3×10 per leg'),
    h('hop-bounds', 'Short bounds', '3×20 m'),
  ];
};

const phaseIdx = (week: number) => (week <= 4 ? 0 : week <= 8 ? 1 : 2);

const lifts = (defs: LiftDef[], week: number, opts: { light?: boolean } = {}): Item[] => {
  const p = week <= 0 ? 0 : phaseIdx(week);
  const lighter = week === 4 || week === 8 || week === 12;
  const out: Item[] = [];
  for (const d of defs) {
    const rx = d.rx[p];
    if (!rx) continue;
    let sets = rx[0];
    if (opts.light) sets = 2;
    else if (lighter) sets = Math.max(1, sets - 1);
    out.push({
      id: uid(d.key),
      key: d.key,
      name: d.name,
      equipment: d.equipment,
      sets,
      reps: rx[1],
      load: opts.light ? 'light' : rx[2],
      note: d.note,
      leftFirst: d.leftFirst,
      extraLeftSet: d.extraLeftSet && !opts.light,
      block: 'main',
      tracksWeight: d.tracksWeight ?? true,
    });
  }
  return out;
};

// ---------------------------------------------------------------- runs

interface RunRow {
  mon: number;
  wed: number;
  wedKind: RunKind;
  wedWorkout: string;
  sat: number;
  sun: number;
  sunStrides: boolean;
}

const r = (
  mon: number,
  wed: number,
  wedKind: RunKind,
  wedWorkout: string,
  sat: number,
  sun: number,
  sunStrides = false,
): RunRow => ({ mon, wed, wedKind, wedWorkout, sat, sun, sunStrides });

export const RUN_TABLE: Record<number, RunRow> = {
  1: r(4, 4, 'strides', '+ 4 strides', 6, 3),
  2: r(4, 5, 'strides', '+ 5 strides', 7, 3),
  3: r(5, 5, 'strides', '+ 6 strides', 8, 4, true),
  4: r(4, 5, 'z2check', 'Zone 2 check', 6, 3),
  5: r(5, 5, 'hills', '+ 6 hill strides', 9, 4, true),
  6: r(5, 6, 'hills', '+ 8 hill strides', 10, 4, true),
  7: r(5, 6, 'hills', '+ 8 hill strides', 11, 5, true),
  8: r(4, 5, 'z2check', 'Zone 2 check', 8, 4),
  9: r(5, 6, 'steady', '2×10 min steady', 11, 5, true),
  10: r(6, 7, 'steady', '3×10 min steady', 12, 5, true),
  11: r(6, 7, 'steady', '2×15 min steady', 13, 6, true),
  12: r(4, 5, 'z2check', 'Zone 2 check', 8, 4),
};

export const RUN_KIND_INFO: Record<RunKind, { label: string; how: string }> = {
  easy: { label: 'Easy', how: `Conversational. Keep heart rate ${EASY_HR}.` },
  long: { label: 'Long run', how: `All easy, ${EASY_HR}. Fuel and keep cadence quick.` },
  recovery: { label: 'Recovery jog', how: `Short and gentle, ${RECOVERY_HR}. Walk breaks are fine.` },
  strides: {
    label: 'Strides',
    how: 'Easy run, then strides: ~20 s relaxed and fast, then a full minute of easy jogging between. Ignore heart rate on strides.',
  },
  hills: {
    label: 'Hill strides',
    how: '25 s up a moderate hill, quick and tall, then walk back down. Rest of the run easy.',
  },
  steady: {
    label: 'Steady blocks',
    how: `2-mile easy warm-up, then the blocks at ${STEADY_HR} with 2–3 min easy between. Easy to finish.`,
  },
  z2check: {
    label: 'Zone 2 check',
    how: `Warm up, then 3 miles at ${Z2_HR}. Record the average pace for those 3 miles — log it in Checkpoints.`,
  },
};

const run = (
  weekId: string,
  day: number,
  miles: number,
  kind: RunKind,
  title: string,
  workout?: string,
  hr = EASY_HR,
): Session => ({
  id: `${weekId}-d${day}-run`,
  key: `run-${kind}`,
  pillar: 'run',
  title,
  subtitle: workout,
  run: { miles, kind, workout, hr: kind === 'z2check' ? Z2_HR : kind === 'steady' ? `${EASY_HR} · steady ${STEADY_HR}` : hr },
  items: [],
});

const strength = (weekId: string, day: number, which: 'A' | 'B', week: number, light = false): Session => ({
  id: `${weekId}-d${day}-str${which}`,
  key: `strength-${which}`,
  pillar: 'strength',
  title: `Strength ${which}`,
  subtitle: which === 'A' ? 'Calves, shins, single-leg' : 'Hips, glutes, posterior chain, core',
  minutes: 45,
  items: [...(light ? [] : hops(week)), ...lifts(which === 'A' ? STRENGTH_A : STRENGTH_B, week, { light })],
});

const mobility = (weekId: string, day: number, n: 1 | 2 | 3): Session => ({
  id: `${weekId}-d${day}-mob${n}`,
  key: `mobility-${n}`,
  pillar: 'mobility',
  title: `Mobility ${n}`,
  subtitle: n === 1 ? 'Ankles & calves' : n === 2 ? 'Hips' : 'Full lower body',
  minutes: 20,
  items: n === 1 ? mobility1() : n === 2 ? mobility2() : mobility3(),
});

const rest = (weekId: string, day: number): Session => ({
  id: `${weekId}-d${day}-rest`,
  key: 'rest',
  pillar: 'rest',
  title: 'Rest day',
  subtitle: 'Full rest. Walk if you like.',
  items: [],
});

const testSession = (weekId: string, day: number, cp: CheckpointTime): Session => ({
  id: `${weekId}-d${day}-test`,
  key: 'checkpoint',
  pillar: 'test',
  title: 'Checkpoint tests',
  subtitle: 'Knee-to-wall, calf raises, glute bridge',
  minutes: 15,
  checkpoint: cp,
  items: [],
});

// ---------------------------------------------------------------- weeks

const phaseOf = (n: number): Phase => (n <= 0 ? 'recovery' : n <= 4 ? 'base' : n <= 8 ? 'build' : 'heavy');

export const PHASE_INFO: Record<Phase, { label: string; rir?: string; blurb: string }> = {
  recovery: { label: 'Recovery', blurb: 'Let the marathon wash out. Light and easy.' },
  base: { label: 'Base', rir: '~3 reps in reserve', blurb: 'Learn the lifts, build the habit. Stop with ~3 reps left.' },
  build: { label: 'Build', rir: '~2 reps in reserve', blurb: 'Heavier loads, sled pushes and hill strides arrive. Stop with ~2 left.' },
  heavy: { label: 'Heavy', rir: '1–2 reps in reserve', blurb: 'Heavy lifting and steady blocks. Stop with 1–2 left.' },
};

const focusOf = (n: number): string => {
  if (n === -1) return 'No running. Walk daily, 10 min easy mobility.';
  if (n === 0) return 'Short easy runs, light lifting and baseline tests.';
  if (n === 4 || n === 8 || n === 12) return 'Lighter week: drop one set, same weights. Zone 2 check + Checkpoint tests.';
  if (n <= 3) return 'Easy miles with strides. Nudge cadence up ~5%.';
  if (n <= 7) return 'Hill strides and heavier lifting. Optional Tue spin.';
  return 'Steady blocks on Wednesday, heavy lifting.';
};

export function buildWeek(n: number): Week {
  const id = n === -1 ? 'r1' : n === 0 ? 'r2' : `w${n}`;
  const phase = phaseOf(n);
  const lighter = n === 4 || n === 8 || n === 12;
  const days: Session[][] = [[], [], [], [], [], [], []];

  if (n === -1) {
    for (let d = 0; d < 7; d++) {
      days[d].push({
        id: `${id}-d${d}-walk`,
        key: 'walk',
        pillar: 'cross',
        title: 'Walk',
        subtitle: '20–40 min, easy',
        minutes: 30,
        items: [],
      });
      days[d].push({
        id: `${id}-d${d}-mob`,
        key: 'mobility-easy',
        pillar: 'mobility',
        title: 'Easy mobility',
        subtitle: 'Pre-run routine + a few Session 1 & 2 moves',
        minutes: 10,
        items: [...preRunRoutine().slice(0, 3), ...mobility1().slice(0, 2), ...mobility2().slice(0, 2)],
      });
      if (d >= 3)
        days[d].push({
          id: `${id}-d${d}-spin`,
          key: 'spin',
          pillar: 'cross',
          title: 'Easy spin',
          subtitle: 'Only if your legs feel fine',
          minutes: 25,
          optional: true,
          items: [],
        });
    }
  } else if (n === 0) {
    days[0].push(strength(id, 0, 'A', 0, true));
    days[1].push(run(id, 1, 3, 'recovery', 'Easy 3 mi', undefined, RECOVERY_HR), mobility(id, 1, 1));
    days[2].push(testSession(id, 2, 'start'));
    days[3].push(run(id, 3, 3, 'recovery', 'Easy 3 mi', undefined, RECOVERY_HR), strength(id, 3, 'B', 0, true), mobility(id, 3, 2));
    days[4].push(rest(id, 4));
    days[5].push(run(id, 5, 4, 'recovery', 'Easy 4 mi', undefined, RECOVERY_HR));
    days[6].push(mobility(id, 6, 3));
  } else {
    const t = RUN_TABLE[n];
    days[0].push(run(id, 0, t.mon, 'easy', `Easy ${t.mon} mi`), strength(id, 0, 'A', n));
    days[1].push(mobility(id, 1, 1));
    if (lighter) days[1].push(testSession(id, 1, `w${n}` as CheckpointTime));
    if (n >= 5)
      days[1].push({
        id: `${id}-d1-spin`,
        key: 'spin',
        pillar: 'cross',
        title: 'Easy spin',
        subtitle: 'Optional, 30 min',
        minutes: 30,
        optional: true,
        items: [],
      });
    days[2].push(run(id, 2, t.wed, t.wedKind, `${RUN_KIND_INFO[t.wedKind].label} · ${t.wed} mi`, t.wedWorkout));
    days[3].push(strength(id, 3, 'B', n), mobility(id, 3, 2));
    days[4].push(rest(id, 4));
    days[5].push(run(id, 5, t.sat, 'long', `Long run ${t.sat} mi`));
    days[6].push(
      run(id, 6, t.sun, t.sunStrides ? 'strides' : 'easy', `Easy ${t.sun} mi`, t.sunStrides ? '+ 4–6 strides' : undefined),
      mobility(id, 6, 3),
    );
  }

  // Deterministic item ids so logs survive "Reset week".
  for (const day of days)
    for (const s of day) s.items = s.items.map((it) => ({ ...it, id: `${s.id}-${it.key}` }));

  return {
    id,
    num: n,
    label: n === -1 ? 'Recovery week 1' : n === 0 ? 'Recovery week 2' : `Week ${n}`,
    short: n === -1 ? 'R1' : n === 0 ? 'R2' : String(n),
    phase,
    lighter,
    focus: focusOf(n),
    rir: PHASE_INFO[phase].rir,
    days: days.map((sessions) => ({ sessions })),
  };
}

export const WEEK_NUMS = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function buildProgram(): Program {
  return { weeks: WEEK_NUMS.map(buildWeek), preRun: preRunRoutine().map((it) => ({ ...it, id: it.key })) };
}

export const newId = uid;
