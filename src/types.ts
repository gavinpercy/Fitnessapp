export type Pillar = 'run' | 'strength' | 'mobility' | 'cross' | 'test' | 'rest';

export type RunKind = 'easy' | 'long' | 'strides' | 'hills' | 'steady' | 'z2check' | 'recovery';

export type Phase = 'recovery' | 'base' | 'build' | 'heavy';

/** One exercise, drill or mobility move. */
export interface Item {
  id: string;
  /** Stable template key, used to find "the same exercise" in other weeks. */
  key: string;
  name: string;
  equipment?: string;
  /** Number of working sets (strength) — used to build log rows. */
  sets?: number;
  /** Reps / time / distance per set, e.g. "12", "10/leg", "20 m", "30 s/side". */
  reps?: string;
  /** Free text dose for mobility & drills, e.g. "2×45 s per side". */
  dose?: string;
  /** e.g. "heavy", "loaded", "moderate" */
  load?: string;
  note?: string;
  leftFirst?: boolean;
  extraLeftSet?: boolean;
  /** Hops block items sit at the start of strength sessions. */
  block?: 'hops' | 'main';
  tracksWeight?: boolean;
  /** Added automatically to cover what this week's Strava workouts miss. */
  auto?: boolean;
}

export interface RunTarget {
  miles: number;
  kind: RunKind;
  /** Short workout tag, e.g. "+ 6 hill strides" */
  workout?: string;
  hr: string;
}

export interface Session {
  id: string;
  key: string;
  pillar: Pillar;
  title: string;
  subtitle?: string;
  minutes?: number;
  run?: RunTarget;
  items: Item[];
  optional?: boolean;
  note?: string;
  /** Checkpoint timepoint linked to a test session. */
  checkpoint?: CheckpointTime;
  edited?: boolean;
  /** Strength session done as a Strava "Strength for Running" workout. */
  strava?: { workout: string };
}

export interface Day {
  sessions: Session[];
}

export interface Week {
  id: string;
  /** 0 and -1 are recovery weeks; 1–12 the block. */
  num: number;
  label: string;
  short: string;
  phase: Phase;
  lighter: boolean;
  focus: string;
  rir?: string;
  days: Day[]; // Mon..Sun
}

export interface Program {
  weeks: Week[];
  preRun: Item[];
}

export interface SetLog {
  w?: string;
  r?: string;
  done?: boolean;
}

export type PainSite = 'shin' | 'hip' | 'glute';

export interface PainMark {
  /** 0–10 */
  lvl: number;
  side?: 'L' | 'R' | 'B';
  /** Mile the pain started, on runs. */
  mile?: number;
}

/** 10-second morning check. */
export interface DailyCheck {
  pain: Partial<Record<PainSite, number>>;
  legs?: 'fresh' | 'normal' | 'heavy';
  at?: string;
}

export interface RunLog {
  miles?: string;
  minutes?: string;
  avgHr?: string;
  cadence?: string;
  /** Kept in step with pain.shin for older charts. */
  shin?: number;
  pain?: Partial<Record<PainSite, PainMark>>;
  rpe?: number;
  /** Elevation gain in feet (from Strava). */
  elev?: string;
  /** Worked out from Strava's second-by-second data. */
  an?: RunAnalysis;
}

export interface HalfStats {
  /** min per mile */
  pace?: number;
  hr?: number;
  cad?: number;
}

/** How a run held together, from heart-rate, cadence and speed streams. */
export interface RunAnalysis {
  /** Seconds spent in heart-rate zones 1–5. */
  zones?: number[];
  /** % of moving time at or under the easy ceiling (145 bpm). */
  easyPct?: number;
  /** First vs second half of moving time (after a 10 min warm-up on longer runs). */
  h1?: HalfStats;
  h2?: HalfStats;
  /** Pace-to-heart-rate decoupling, %: how much efficiency slipped in the second half. */
  decoupling?: number;
}

export interface SessionLog {
  done?: boolean;
  skipped?: boolean;
  at?: string;
  run?: RunLog;
  sets?: Record<string, SetLog[]>;
  checks?: Record<string, boolean>;
  notes?: string;
  /** Set when the session was filled in from a Strava activity. */
  strava?: { id: number; name: string; at: string; mins?: number; hr?: number };
}

export interface CheckIn {
  feel?: number; // 1-5
  shinMax?: number; // 0-10
  /** Worst outer hip / glute med pain, 0–10. */
  hipMax?: number;
  legs?: 'fresh' | 'normal' | 'heavy' | 'sore';
  sleep?: string;
  notes?: string;
  savedAt?: string;
}

export type CheckpointTime = 'start' | 'w4' | 'w8' | 'w12';

export type CheckpointKey =
  | 'ktwL'
  | 'ktwR'
  | 'calfL'
  | 'calfR'
  | 'bridgeL'
  | 'bridgeR'
  | 'z2pace';

export interface Settings {
  /** Monday of recovery week 1 (ISO yyyy-mm-dd). */
  startDate: string;
  units: 'lb' | 'kg';
  easyPace: number; // min per mile, for time estimates
  /** Strava sync server URL; overrides the one built into the app. */
  stravaUrl?: string;
  /** 'strava': strength days are Strava Strength for Running workouts + top-ups. 'plan': the PDF's Strength A/B. */
  strengthMode?: 'strava' | 'plan';
}

export interface StravaState {
  /** Random pairing key shared with the sync server. Acts as a password: never exported. */
  key?: string;
  connected?: boolean;
  athlete?: string;
  lastSync?: string;
  /** Strava activity id → session id it was logged to, or "-" when it didn't fit the plan. */
  imported: Record<string, string>;
  dismissed?: boolean;
  /** Last successful cloud backup from this device. */
  lastBackup?: string;
  /** Auto-backup is allowed once this device has checked it won't overwrite a fuller backup. */
  backupReady?: boolean;
}
