/**
 * Strava's "Strength for Running" series: 6 guided 45-minute workouts. Exercise lists are the
 * main efforts as shown in the Strava app (every workout also has a short warm-up and the same
 * hip-flexor / pigeon / hamstring cool-down).
 */

export type Target = 'calf' | 'shin' | 'plyo' | 'hipStab' | 'hinge' | 'singleLeg' | 'core';

export const TARGETS: { key: Target; label: string; why: string }[] = [
  { key: 'calf', label: 'Calves & Achilles', why: 'They absorb most of each landing. Weak calves pass the load to the shins.' },
  { key: 'shin', label: 'Shins (tibialis)', why: 'Directly strengthens the muscle that hurts with shin splints.' },
  { key: 'plyo', label: 'Hops & elastic', why: 'Stiffer, springier tendons: less effort per stride late in a run.' },
  { key: 'hipStab', label: 'Glute med & hips', why: 'Your outer-hip (TFL) pain is the TFL covering for a tired glute med. A stronger glute med keeps the pelvis level past 10 miles.' },
  { key: 'hinge', label: 'Posterior chain', why: 'Hamstrings and glutes drive the stride, so the quads and calves do less.' },
  { key: 'singleLeg', label: 'Single-leg strength', why: 'Running is one leg at a time. This is also where the left side catches up.' },
  { key: 'core', label: 'Trunk', why: 'Holds posture when form starts to fade.' },
];

/** How many times a week each target should be hit. Calves (shins) and glute med (outer hip) twice: your two trouble spots. */
export const WEEKLY_NEED: Record<Target, number> = { calf: 2, shin: 1, plyo: 1, hipStab: 2, hinge: 1, singleLeg: 1, core: 1 };

export interface StravaExercise {
  name: string;
  rx: string;
  /** Single-leg move: do the left side first, plus one extra left set. */
  perSide?: boolean;
}

export interface StravaWorkout {
  key: string;
  name: string;
  part: number;
  focus: string;
  equipment: string;
  covers: Target[];
  exercises: StravaExercise[];
}

export const STRAVA_WORKOUTS: StravaWorkout[] = [
  {
    key: 'impact',
    name: 'Impact & landings',
    part: 1,
    focus: 'Landing mechanics, plyos, soleus',
    equipment: 'Barbell, box, leg extension, bench, dumbbell',
    covers: ['plyo', 'calf', 'singleLeg'],
    exercises: [
      { name: 'Barbell back squat', rx: '3 × 8' },
      { name: 'Step down', rx: '3 × 8/side', perSide: true },
      { name: 'Pogo jumps', rx: '3 × 20' },
      { name: 'Machine single-leg quad extension', rx: '3 × 8/side', perSide: true },
      { name: 'Seated calf raise', rx: '3 × 12' },
    ],
  },
  {
    key: 'power',
    name: 'Power & propulsion',
    part: 2,
    focus: 'Heavy hinge, jumps, single-leg calves',
    equipment: 'Barbell, dumbbell',
    covers: ['plyo', 'hinge', 'singleLeg', 'calf'],
    exercises: [
      { name: 'Bodyweight jump squat', rx: '3 × 5' },
      { name: 'Pogo jumps', rx: '3 × 10' },
      { name: 'Barbell Romanian deadlift', rx: '3 × 6' },
      { name: 'Dumbbell split squat', rx: '3 × 6/side', perSide: true },
      { name: 'Single-leg dumbbell standing calf raise', rx: '3 × 10/side', perSide: true },
    ],
  },
  {
    key: 'trunk',
    name: 'Trunk & hips',
    part: 3,
    focus: 'Glute med, adductors, core',
    equipment: 'Dumbbell, band, bench',
    covers: ['hipStab', 'core', 'hinge'],
    exercises: [
      { name: 'Side-lying leg raise', rx: '3 × 12/side', perSide: true },
      { name: 'Bird dog', rx: '3 × 10/side' },
      { name: 'Single-leg dumbbell Romanian deadlift', rx: '3 × 8/side', perSide: true },
      { name: 'Banded side plank hip flexion', rx: '3 × 12/side', perSide: true },
      { name: 'Short-lever Copenhagen plank', rx: '3 × 1:30' },
    ],
  },
  {
    key: 'mobility',
    name: 'Mobility & stride',
    part: 4,
    focus: 'Range of motion under load, frontal plane',
    equipment: 'Dumbbell, kettlebell',
    covers: ['singleLeg', 'core'],
    exercises: [
      { name: 'Heel-elevated squat', rx: '3 × 10' },
      { name: 'Hollow rock', rx: '3 × 8' },
      { name: 'Lateral lunge', rx: '3 × 8/side', perSide: true },
      { name: 'Curtsy lunge', rx: '3 × 10/side', perSide: true },
      { name: 'Dumbbell split squat', rx: '3 × 8/side', perSide: true },
      { name: 'Kettlebell around the world', rx: '3 × 10/side' },
    ],
  },
  {
    key: 'lower',
    name: 'Lower legs & feet',
    part: 5,
    focus: 'Shins, calves, ankles',
    equipment: 'Resistance band, dumbbell',
    covers: ['shin', 'calf', 'hipStab', 'singleLeg'],
    exercises: [
      { name: 'Tibialis raise', rx: '3 × 15' },
      { name: 'Lateral walks with band', rx: '3 × 15/side' },
      { name: 'Dumbbell split squat', rx: '3 × 8/side', perSide: true },
      { name: 'Lunge hold calf raise', rx: '3 × 30 s/side', perSide: true },
    ],
  },
  {
    key: 'endurance',
    name: 'Endurance & distance',
    part: 6,
    focus: 'Strength endurance circuit: holding form when tired',
    equipment: 'Rope, dumbbell, box',
    covers: ['plyo', 'singleLeg', 'core'],
    exercises: [
      { name: '4 rounds: goblet squat ×10, alternating jump lunge ×10/side, plank shoulder tap ×10/side, hip drop ×10/side', rx: '4 rounds' },
      { name: '3 rounds: dumbbell walking lunges ×10/side, single-leg box jump ×12/side, mountain climber ×15/side, farmers walk 30 m', rx: '3 rounds' },
    ],
  },
];

export const workoutByKey = (key?: string) => STRAVA_WORKOUTS.find((w) => w.key === key);

const norm = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, '');

/** Recognise a Strava activity name like "Trunk & hips" (users may rename it: match loosely). */
export const workoutFromName = (name: string) => {
  const n = norm(name);
  return STRAVA_WORKOUTS.find((w) => n.includes(norm(w.name))) ?? STRAVA_WORKOUTS.find((w) => n.includes(norm(w.name.split(' ')[0])) && norm(w.name.split(' ')[0]).length > 5);
};

/**
 * Default pairing by phase. Slot A (Mon) leans lower-leg, slot B (Thu) leans hips/posterior.
 * Recovery & base: tissue-prep workouts. Build & heavy: the loaded, plyometric pair.
 */
export const DEFAULT_PAIR = (n: number): [string, string] => {
  if (n <= 4) return ['lower', 'trunk'];
  if (n <= 8) return ['impact', 'power'];
  return ['power', 'impact'];
};
