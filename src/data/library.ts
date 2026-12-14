import type { Pillar } from '../types';

export interface Alt {
  name: string;
  equipment?: string;
}

/** Sensible swaps when a machine is taken, the gym is different, or something hurts. */
export const ALTERNATIVES: Record<string, Alt[]> = {
  'calf-standing': [
    { name: 'Standing calf raise machine', equipment: 'Calf raise machine' },
    { name: 'Leg press calf raise', equipment: 'Leg press' },
    { name: 'Single-leg dumbbell calf raise', equipment: 'Step + dumbbell' },
  ],
  'calf-seated': [
    { name: 'Seated calf raise machine', equipment: 'Seated calf machine' },
    { name: 'Dumbbell seated calf raise', equipment: 'Bench, dumbbell on knee' },
  ],
  'tib-raise': [
    { name: 'Tib bar raise', equipment: 'Tib bar' },
    { name: 'Banded dorsiflexion', equipment: 'Resistance band' },
    { name: 'Heel walks', equipment: 'None — 2×20 m' },
  ],
  bss: [
    { name: 'Dumbbell Bulgarian split squat', equipment: 'Dumbbells, rear foot on bench' },
    { name: 'Reverse lunge', equipment: 'Dumbbells' },
    { name: 'Single-leg leg press', equipment: 'Leg press' },
    { name: 'Walking lunge', equipment: 'Dumbbells' },
  ],
  'cable-abd': [
    { name: 'Hip abduction machine', equipment: 'Machine' },
    { name: 'Banded lateral walk', equipment: 'Mini band' },
    { name: 'Side-lying hip abduction', equipment: 'Ankle weight' },
  ],
  sled: [
    { name: 'Incline treadmill push-walk', equipment: 'Treadmill, motor off' },
    { name: 'Heavy farmer carry', equipment: 'Dumbbells / trap bar' },
    { name: 'Stair climber intervals', equipment: 'Stair machine' },
  ],
  rdl: [
    { name: 'Trap-bar deadlift', equipment: 'Trap bar' },
    { name: 'Dumbbell Romanian deadlift', equipment: 'Dumbbells' },
    { name: 'Good morning', equipment: 'Barbell' },
  ],
  'hip-thrust': [
    { name: 'Smith machine hip thrust', equipment: 'Smith machine' },
    { name: 'Glute bridge machine', equipment: 'Machine' },
    { name: 'Dumbbell hip thrust', equipment: 'Bench, dumbbell' },
  ],
  'sl-hip-thrust': [
    { name: 'Single-leg glute bridge', equipment: 'Floor' },
    { name: 'B-stance hip thrust', equipment: 'Bench, barbell' },
  ],
  'step-up': [
    { name: 'Lateral step-up', equipment: 'Box, dumbbells' },
    { name: 'Reverse lunge', equipment: 'Dumbbells' },
  ],
  'sl-rdl': [
    { name: 'B-stance RDL', equipment: 'Dumbbells' },
    { name: 'Cable single-leg RDL', equipment: 'Cable' },
  ],
  'calf-lower': [
    { name: 'Eccentric calf lowering on Smith', equipment: 'Smith machine' },
    { name: 'Single-leg calf raise, slow down', equipment: 'Step' },
  ],
  copenhagen: [
    { name: 'Adductor machine', equipment: 'Machine' },
    { name: 'Side plank with top-leg lift', equipment: 'Floor' },
  ],
  pallof: [
    { name: 'Dead bug', equipment: 'Floor' },
    { name: 'Bird dog', equipment: 'Floor' },
    { name: 'Cable chop', equipment: 'Cable' },
  ],
};

export interface SessionTemplate {
  key: string;
  pillar: Pillar;
  title: string;
  subtitle?: string;
  minutes?: number;
  miles?: number;
}

export const ADD_TEMPLATES: SessionTemplate[] = [
  { key: 'run-easy', pillar: 'run', title: 'Easy run', miles: 3 },
  { key: 'run-long', pillar: 'run', title: 'Long run', miles: 6 },
  { key: 'strength-A', pillar: 'strength', title: 'Strength A', subtitle: 'Calves, shins, single-leg', minutes: 45 },
  { key: 'strength-B', pillar: 'strength', title: 'Strength B', subtitle: 'Hips, glutes, posterior chain, core', minutes: 45 },
  { key: 'mobility-1', pillar: 'mobility', title: 'Mobility 1', subtitle: 'Ankles & calves', minutes: 20 },
  { key: 'mobility-2', pillar: 'mobility', title: 'Mobility 2', subtitle: 'Hips', minutes: 20 },
  { key: 'mobility-3', pillar: 'mobility', title: 'Mobility 3', subtitle: 'Full lower body', minutes: 20 },
  { key: 'spin', pillar: 'cross', title: 'Easy spin', subtitle: '30 min', minutes: 30 },
  { key: 'walk', pillar: 'cross', title: 'Walk', subtitle: '20–40 min', minutes: 30 },
  { key: 'rest', pillar: 'rest', title: 'Rest day' },
];
