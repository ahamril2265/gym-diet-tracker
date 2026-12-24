import { uid } from '../../lib/id'
import type { Split, SplitDay, SplitExercise } from '../types'

/** `superset` pairs it with the next exercise. */
type Ex = [exerciseId: string, sets: number, repMin: number, repMax: number, superset?: 'superset']

interface TemplateDay {
  key: string
  name: string
  exercises: Ex[]
}

export interface SplitTemplate {
  id: string
  name: string
  blurb: string
  days: TemplateDay[]
  /** Rotations suggested when it's used as a rotation; missing = no limit. */
  rotations?: number
  /** Indexed by `Date#getDay()` (0 = Sunday); value is a day `key` or `null` for rest. */
  schedule: (string | null)[]
}

type ArmDayKey = 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'cond'

// Declared before SPLIT_TEMPLATES: armBlock() reads it while the list is built.
const ARM_DAY_NAMES: Record<ArmDayKey, string> = {
  upper: 'Upper',
  lower: 'Lower',
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  cond: 'Conditioning & Mobility',
}

export const SPLIT_TEMPLATES: SplitTemplate[] = [
  {
    id: 'ppl',
    name: 'Push / Pull / Legs',
    blurb: '6 days · each muscle twice a week',
    days: [
      {
        key: 'push',
        name: 'Push',
        exercises: [
          ['bench-press', 4, 6, 8],
          ['overhead-press', 3, 8, 10],
          ['incline-db-press', 3, 8, 12],
          ['cable-lateral-raise', 3, 12, 15],
          ['tricep-pushdown', 3, 10, 12],
          ['overhead-tricep-extension', 3, 10, 12],
        ],
      },
      {
        key: 'pull',
        name: 'Pull',
        exercises: [
          ['deadlift', 3, 5, 5],
          ['pull-up', 3, 6, 10],
          ['barbell-row', 3, 8, 10],
          ['face-pull', 3, 12, 15],
          ['db-curl', 3, 10, 12],
          ['hammer-curl', 3, 10, 12],
        ],
      },
      {
        key: 'legs',
        name: 'Legs',
        exercises: [
          ['back-squat', 4, 6, 8],
          ['romanian-deadlift', 3, 8, 10],
          ['leg-press', 3, 10, 12],
          ['lying-leg-curl', 3, 10, 12],
          ['standing-calf-raise', 4, 12, 15],
          ['hanging-leg-raise', 3, 10, 15],
        ],
      },
    ],
    // Sun rest, Mon push … Sat legs
    schedule: [null, 'push', 'pull', 'legs', 'push', 'pull', 'legs'],
  },
  {
    id: 'upper-lower',
    name: 'Upper / Lower',
    blurb: '4 days · balanced strength and size',
    days: [
      {
        key: 'upper',
        name: 'Upper',
        exercises: [
          ['bench-press', 4, 6, 8],
          ['barbell-row', 4, 6, 8],
          ['overhead-press', 3, 8, 10],
          ['lat-pulldown', 3, 10, 12],
          ['db-curl', 3, 10, 12],
          ['tricep-pushdown', 3, 10, 12],
        ],
      },
      {
        key: 'lower',
        name: 'Lower',
        exercises: [
          ['back-squat', 4, 6, 8],
          ['romanian-deadlift', 3, 8, 10],
          ['leg-press', 3, 10, 12],
          ['lying-leg-curl', 3, 10, 12],
          ['standing-calf-raise', 4, 12, 15],
          ['cable-crunch', 3, 12, 15],
        ],
      },
    ],
    schedule: [null, 'upper', 'lower', null, 'upper', 'lower', null],
  },
  {
    id: 'full-body',
    name: 'Full Body',
    blurb: '3 days · great for beginners',
    days: [
      {
        key: 'a',
        name: 'Full Body A',
        exercises: [
          ['back-squat', 3, 6, 8],
          ['bench-press', 3, 6, 8],
          ['barbell-row', 3, 8, 10],
          ['lateral-raise', 3, 12, 15],
          ['db-curl', 2, 10, 12],
          ['plank', 3, 30, 60],
        ],
      },
      {
        key: 'b',
        name: 'Full Body B',
        exercises: [
          ['deadlift', 3, 5, 5],
          ['overhead-press', 3, 8, 10],
          ['lat-pulldown', 3, 10, 12],
          ['leg-press', 3, 10, 12],
          ['tricep-pushdown', 2, 10, 12],
          ['standing-calf-raise', 3, 12, 15],
        ],
      },
      {
        key: 'c',
        name: 'Full Body C',
        exercises: [
          ['front-squat', 3, 6, 8],
          ['incline-db-press', 3, 8, 12],
          ['seated-cable-row', 3, 10, 12],
          ['romanian-deadlift', 3, 8, 10],
          ['face-pull', 3, 12, 15],
          ['hanging-leg-raise', 3, 10, 15],
        ],
      },
    ],
    schedule: [null, 'a', null, 'b', null, 'c', null],
  },
  {
    id: 'bro',
    name: 'Bro Split',
    blurb: '5 days · one muscle group per day',
    days: [
      {
        key: 'chest',
        name: 'Chest',
        exercises: [
          ['bench-press', 4, 6, 8],
          ['incline-db-press', 3, 8, 12],
          ['machine-chest-press', 3, 10, 12],
          ['cable-fly', 3, 12, 15],
          ['dips', 3, 8, 12],
        ],
      },
      {
        key: 'back',
        name: 'Back',
        exercises: [
          ['deadlift', 3, 5, 5],
          ['pull-up', 3, 6, 10],
          ['barbell-row', 3, 8, 10],
          ['lat-pulldown', 3, 10, 12],
          ['seated-cable-row', 3, 10, 12],
        ],
      },
      {
        key: 'shoulders',
        name: 'Shoulders',
        exercises: [
          ['overhead-press', 4, 6, 8],
          ['db-shoulder-press', 3, 8, 12],
          ['lateral-raise', 4, 12, 15],
          ['rear-delt-fly', 3, 12, 15],
          ['db-shrug', 3, 10, 12],
        ],
      },
      {
        key: 'legs',
        name: 'Legs',
        exercises: [
          ['back-squat', 4, 6, 8],
          ['leg-press', 3, 10, 12],
          ['romanian-deadlift', 3, 8, 10],
          ['leg-extension', 3, 12, 15],
          ['lying-leg-curl', 3, 10, 12],
          ['standing-calf-raise', 4, 12, 15],
        ],
      },
      {
        key: 'arms',
        name: 'Arms',
        exercises: [
          ['close-grip-bench', 3, 6, 8],
          ['barbell-curl', 3, 8, 10],
          ['skull-crusher', 3, 10, 12],
          ['incline-db-curl', 3, 10, 12],
          ['tricep-pushdown', 3, 10, 12],
          ['hammer-curl', 3, 10, 12],
        ],
      },
    ],
    schedule: [null, 'chest', 'back', 'shoulders', 'legs', 'arms', null],
  },
  // ARM's 6-month cut: run A → B → C, then A → B → C again with heavier weights. One block per month.
  armBlock('a', 'ARM Block A · Foundation', '6 days · months 1 & 4 · technique, 2–3 reps in reserve', {
    upper: [
      ['bench-press', 3, 6, 8],
      ['lat-pulldown', 3, 8, 10],
      ['db-shoulder-press', 3, 8, 10],
      ['seated-cable-row', 3, 10, 12],
      ['db-curl', 2, 10, 12],
      ['tricep-pushdown', 2, 10, 12],
      ['rower-sprint', 6, 20, 30],
    ],
    lower: [
      ['back-squat', 3, 6, 8],
      ['romanian-deadlift', 3, 8, 10],
      ['leg-press', 3, 10, 12],
      ['lying-leg-curl', 3, 10, 12],
      ['standing-calf-raise', 3, 12, 15],
      ['stairmaster', 1, 8, 10],
    ],
    push: [
      ['incline-db-press', 3, 8, 10],
      ['machine-chest-press', 3, 10, 12],
      ['cable-fly', 3, 12, 15],
      ['lateral-raise', 3, 12, 15],
      ['overhead-tricep-extension', 3, 10, 12],
      ['db-thruster', 4, 10, 12],
    ],
    pull: [
      ['deadlift', 3, 4, 6],
      ['chest-supported-row', 3, 8, 10],
      ['lat-pulldown', 3, 10, 12],
      ['face-pull', 3, 12, 15],
      ['hammer-curl', 3, 10, 12],
      ['incline-walk', 1, 10, 12],
    ],
    legs: [
      ['hack-squat', 3, 8, 10],
      ['bulgarian-split-squat', 3, 8, 10],
      ['hip-thrust', 3, 8, 12],
      ['seated-leg-curl', 3, 10, 12],
      ['cable-crunch', 3, 12, 15],
      ['db-swing', 5, 15, 15],
    ],
    cond: conditioning(['rower-steady', 1, 20, 25]),
  }),
  armBlock('b', 'ARM Block B · Strength', '6 days · months 2 & 5 · heavier, 1–2 reps in reserve', {
    upper: [
      ['bench-press', 4, 5, 7],
      ['barbell-row', 3, 6, 8],
      ['overhead-press', 3, 6, 8],
      ['lat-pulldown', 3, 8, 10],
      ['incline-db-curl', 2, 10, 12],
      ['skull-crusher', 2, 10, 12],
      ['rower-sprint', 8, 20, 20],
    ],
    lower: [
      ['back-squat', 4, 5, 7],
      ['romanian-deadlift', 3, 6, 8],
      ['walking-lunge', 3, 10, 12],
      ['leg-extension', 2, 12, 15],
      ['seated-calf-raise', 3, 12, 15],
      ['stairmaster', 1, 10, 12],
    ],
    push: [
      ['incline-bench-press', 3, 6, 8],
      ['db-bench-press', 3, 8, 10],
      ['pec-deck', 3, 12, 15],
      ['cable-lateral-raise', 3, 12, 15],
      ['tricep-pushdown', 3, 10, 12],
      ['mountain-climber', 6, 20, 30],
    ],
    pull: [
      ['deadlift', 3, 3, 5],
      ['t-bar-row', 3, 8, 10],
      ['lat-pulldown', 3, 8, 10],
      ['rear-delt-fly', 3, 12, 15],
      ['barbell-curl', 3, 8, 10],
      ['incline-walk', 1, 12, 12],
    ],
    legs: [
      ['leg-press', 4, 8, 10],
      ['reverse-lunge', 3, 8, 10],
      ['hip-thrust', 3, 6, 10],
      ['lying-leg-curl', 3, 10, 12],
      ['pallof-press', 3, 10, 12],
      ['db-swing', 6, 15, 15],
    ],
    cond: conditioning(['rower-steady', 1, 25, 30]),
  }),
  armBlock('c', 'ARM Block C · Sweat', '6 days · months 3 & 6 · higher reps, short rests, supersets', {
    upper: [
      ['db-bench-press', 3, 10, 12, 'superset'],
      ['db-row', 3, 10, 12],
      ['arnold-press', 3, 10, 12, 'superset'],
      ['seated-cable-row', 3, 12, 15],
      ['cable-curl', 3, 12, 15, 'superset'],
      ['tricep-pushdown', 3, 12, 15],
      ['rower-sprint', 8, 30, 30],
    ],
    lower: [
      ['smith-squat', 3, 10, 12, 'superset'],
      ['db-romanian-deadlift', 3, 10, 12],
      ['leg-press', 3, 12, 15, 'superset'],
      ['seated-leg-curl', 3, 12, 15],
      ['standing-calf-raise', 3, 15, 20],
      ['stairmaster', 1, 12, 15],
    ],
    push: [
      ['smith-incline-press', 3, 10, 12],
      ['machine-chest-press', 3, 12, 15],
      ['cable-fly', 3, 15, 20, 'superset'],
      ['cable-lateral-raise', 3, 15, 20],
      ['overhead-tricep-extension', 3, 12, 15],
      ['db-thruster', 5, 10, 10],
    ],
    pull: [
      ['deadlift', 3, 5, 5],
      ['lat-pulldown', 3, 10, 12],
      ['chest-supported-row', 3, 10, 12],
      ['face-pull', 3, 15, 20, 'superset'],
      ['hammer-curl', 3, 12, 15],
      ['mountain-climber', 6, 30, 30],
    ],
    legs: [
      ['hack-squat', 3, 10, 12],
      ['walking-lunge', 3, 12, 14],
      ['back-extension', 3, 12, 15],
      ['leg-extension', 3, 15, 15, 'superset'],
      ['lying-leg-curl', 3, 12, 15],
      ['dead-bug', 3, 10, 12],
      ['db-swing', 6, 20, 20],
    ],
    cond: conditioning(['stairmaster', 1, 20, 25]),
  }),
]

/** An ARM block: six days (Sun rest, Mon upper … Sat conditioning), named "Upper A", "Lower A"… for block `a`. */
function armBlock(block: 'a' | 'b' | 'c', name: string, blurb: string, days: Record<ArmDayKey, Ex[]>): SplitTemplate {
  const keys = Object.keys(ARM_DAY_NAMES) as ArmDayKey[]
  return {
    id: `arm-block-${block}`,
    name,
    blurb,
    // Six routines a week: about a month.
    rotations: 4,
    days: keys.map((key) => ({ key, name: `${ARM_DAY_NAMES[key]} ${block.toUpperCase()}`, exercises: days[key] })),
    schedule: [null, 'upper', 'lower', 'push', 'pull', 'legs', 'cond'],
  }
}

/** The conditioning & mobility day shared by every block; only its steady cardio piece changes. */
function conditioning(steadyCardio: Ex): Ex[] {
  return [
    ['cat-cow', 1, 10, 10],
    ['worlds-greatest-stretch', 2, 5, 5],
    ['hip-90-90', 2, 6, 8],
    ['thoracic-rotation', 2, 8, 10],
    ['couch-stretch', 2, 30, 45],
    ['deep-squat-hold', 3, 30, 45],
    steadyCardio,
    ['dead-hang', 3, 20, 30],
    ['plank', 3, 30, 45],
  ]
}

/** Turns a template into fresh `Split` + `SplitDay` rows with new ids. */
export function instantiateTemplate(template: SplitTemplate, now = Date.now()): { split: Split; days: SplitDay[] } {
  const splitId = uid()
  const idByKey = new Map<string, string>()
  const days: SplitDay[] = template.days.map((d, order) => {
    const id = uid()
    idByKey.set(d.key, id)
    const exercises: SplitExercise[] = d.exercises.map(([exerciseId, sets, repMin, repMax, superset]) => ({
      exerciseId,
      sets,
      repMin,
      repMax,
      ...(superset ? { withNext: true } : {}),
    }))
    return { id, splitId, name: d.name, order, exercises }
  })
  const split: Split = {
    id: splitId,
    name: template.name,
    schedule: template.schedule.map((key) => (key ? (idByKey.get(key) ?? null) : null)),
    createdAt: now,
  }
  return { split, days }
}
