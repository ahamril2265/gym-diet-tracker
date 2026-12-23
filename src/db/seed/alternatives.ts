import type { Exercise } from '../types'
import { SEED_EXERCISES } from './exercises'

/*
 * Built-in alternatives: groups of exercises that can stand in for each other (same movement pattern or
 * muscle). An exercise's built-in alternatives are every other id in any group it belongs to. Kept in code,
 * not the database, so they apply to existing installs without a migration.
 */
export const ALTERNATIVE_GROUPS: { name: string; ids: string[] }[] = [
  { name: 'Flat press', ids: ['bench-press', 'db-bench-press', 'smith-bench-press', 'machine-chest-press', 'db-floor-press', 'band-chest-press', 'push-up'] },
  { name: 'Incline press', ids: ['incline-bench-press', 'incline-db-press', 'smith-incline-press', 'incline-machine-press', 'decline-push-up'] },
  { name: 'Decline press', ids: ['decline-bench-press', 'decline-db-press', 'dips', 'high-cable-fly'] },
  { name: 'Push-up', ids: ['push-up', 'incline-push-up', 'decline-push-up', 'diamond-push-up'] },
  { name: 'Chest fly', ids: ['cable-fly', 'pec-deck', 'db-fly', 'incline-db-fly', 'low-cable-fly', 'high-cable-fly'] },
  { name: 'Vertical pull', ids: ['lat-pulldown', 'pull-up', 'chin-up', 'machine-pulldown', 'close-grip-pulldown', 'band-pulldown', 'band-assisted-pull-up'] },
  { name: 'Lat isolation', ids: ['straight-arm-pulldown', 'lat-pulldown', 'machine-pullover', 'db-pullover'] },
  { name: 'Row', ids: ['barbell-row', 'db-row', 't-bar-row', 'chest-supported-row', 'seated-cable-row', 'pendlay-row', 'smith-row', 'machine-row', 'chest-supported-db-row', 'one-arm-cable-row', 'kb-row', 'band-row', 'inverted-row'] },
  { name: 'Deadlift', ids: ['deadlift', 'trap-bar-deadlift', 'sumo-deadlift', 'rack-pull'] },
  { name: 'Hinge', ids: ['deadlift', 'romanian-deadlift', 'db-romanian-deadlift', 'good-morning', 'stiff-leg-deadlift', 'smith-romanian-deadlift', 'kb-romanian-deadlift', 'single-leg-rdl', 'cable-pull-through'] },
  { name: 'Overhead press', ids: ['overhead-press', 'db-shoulder-press', 'arnold-press', 'machine-shoulder-press', 'smith-shoulder-press', 'push-press', 'landmine-press', 'kb-press', 'band-shoulder-press', 'pike-push-up'] },
  { name: 'Lateral raise', ids: ['lateral-raise', 'cable-lateral-raise', 'machine-lateral-raise', 'band-lateral-raise', 'upright-row'] },
  { name: 'Front delts', ids: ['db-front-raise', 'landmine-press'] },
  { name: 'Rear delts', ids: ['rear-delt-fly', 'face-pull', 'band-pull-apart', 'reverse-pec-deck', 'cable-rear-delt-fly', 'band-face-pull'] },
  { name: 'Biceps', ids: ['barbell-curl', 'db-curl', 'incline-db-curl', 'preacher-curl', 'cable-curl', 'hammer-curl', 'ez-bar-curl', 'machine-curl', 'concentration-curl', 'spider-curl', 'rope-hammer-curl', 'band-curl'] },
  { name: 'Triceps compound', ids: ['close-grip-bench', 'dips', 'machine-dip', 'bench-dip', 'diamond-push-up'] },
  { name: 'Triceps isolation', ids: ['tricep-pushdown', 'overhead-tricep-extension', 'skull-crusher', 'rope-pushdown', 'band-pushdown', 'db-skull-crusher', 'db-overhead-extension', 'db-kickback'] },
  { name: 'Squat', ids: ['back-squat', 'front-squat', 'smith-squat', 'hack-squat', 'goblet-squat', 'leg-press', 'box-squat', 'pendulum-squat', 'belt-squat', 'kb-goblet-squat', 'bodyweight-squat'] },
  { name: 'Single leg', ids: ['bulgarian-split-squat', 'walking-lunge', 'reverse-lunge', 'smith-split-squat', 'barbell-lunge', 'db-step-up', 'single-leg-press'] },
  { name: 'Quad isolation', ids: ['leg-extension', 'goblet-squat', 'sissy-squat', 'wall-sit'] },
  { name: 'Leg curl', ids: ['lying-leg-curl', 'seated-leg-curl', 'standing-leg-curl', 'band-leg-curl', 'nordic-curl'] },
  { name: 'Glute bridge', ids: ['hip-thrust', 'glute-bridge', 'smith-hip-thrust', 'machine-hip-thrust', 'db-hip-thrust', 'single-leg-glute-bridge', 'cable-pull-through'] },
  { name: 'Glute isolation', ids: ['cable-kickback', 'hip-abduction', 'glute-bridge', 'machine-kickback', 'cable-hip-abduction', 'band-lateral-walk'] },
  { name: 'Adductors', ids: ['hip-adduction', 'sumo-deadlift'] },
  { name: 'Calves', ids: ['standing-calf-raise', 'seated-calf-raise', 'smith-calf-raise', 'db-calf-raise', 'leg-press-calf-raise', 'single-leg-calf-raise'] },
  { name: 'Core stability', ids: ['plank', 'dead-bug', 'pallof-press', 'ab-wheel', 'side-plank', 'suitcase-carry', 'turkish-get-up'] },
  { name: 'Core flexion', ids: ['hanging-leg-raise', 'cable-crunch', 'ab-wheel', 'crunch', 'machine-crunch', 'bicycle-crunch', 'reverse-crunch', 'lying-leg-raise', 'hanging-knee-raise'] },
  { name: 'Rotation', ids: ['russian-twist', 'pallof-press', 'cable-woodchop', 'bicycle-crunch'] },
  { name: 'Traps', ids: ['db-shrug', 'barbell-shrug', 'smith-shrug', 'farmers-carry', 'upright-row'] },
  { name: 'Forearms', ids: ['wrist-curl', 'farmers-carry', 'reverse-curl', 'reverse-wrist-curl', 'barbell-wrist-curl'] },
  { name: 'Kettlebell power', ids: ['kb-clean', 'kb-clean-press', 'kb-swing', 'turkish-get-up'] },
  { name: 'Kettlebell press', ids: ['kb-press', 'kb-clean-press'] },
  { name: 'Steady cardio', ids: ['rower-steady', 'stairmaster', 'incline-walk', 'treadmill-run', 'bike-steady', 'elliptical'] },
  { name: 'Interval cardio', ids: ['rower-sprint', 'mountain-climber', 'db-thruster', 'db-swing', 'kb-swing', 'bike-sprint', 'jump-rope', 'burpee'] },
  { name: 'Back extension', ids: ['back-extension', 'good-morning', 'db-romanian-deadlift'] },
  { name: 'Hip mobility', ids: ['worlds-greatest-stretch', 'hip-90-90', 'couch-stretch', 'deep-squat-hold'] },
  { name: 'Spine mobility', ids: ['thoracic-rotation', 'cat-cow'] },
  { name: 'Shoulder mobility', ids: ['dead-hang', 'band-pull-apart'] },
]

/*
 * The same lift on other equipment, one exercise per kind, for the quick buttons on the workout card ("I used
 * dumbbells instead"). Each keeps its own history, so records never mix equipment.
 */
export const VARIANT_GROUPS: string[][] = [
  ['bench-press', 'db-bench-press', 'smith-bench-press', 'machine-chest-press'],
  ['incline-bench-press', 'incline-db-press', 'smith-incline-press', 'incline-machine-press'],
  ['decline-bench-press', 'decline-db-press'],
  ['cable-fly', 'db-fly', 'pec-deck'],
  ['barbell-row', 'db-row', 'smith-row', 'chest-supported-row', 'seated-cable-row', 'kb-row'],
  ['lat-pulldown', 'machine-pulldown'],
  ['romanian-deadlift', 'db-romanian-deadlift', 'smith-romanian-deadlift', 'kb-romanian-deadlift'],
  ['overhead-press', 'db-shoulder-press', 'smith-shoulder-press', 'machine-shoulder-press'],
  ['lateral-raise', 'cable-lateral-raise', 'machine-lateral-raise'],
  ['rear-delt-fly', 'cable-rear-delt-fly', 'reverse-pec-deck'],
  ['barbell-curl', 'ez-bar-curl', 'db-curl', 'cable-curl', 'machine-curl'],
  ['skull-crusher', 'db-skull-crusher'],
  ['overhead-tricep-extension', 'db-overhead-extension'],
  ['dips', 'machine-dip'],
  ['back-squat', 'goblet-squat', 'smith-squat', 'kb-goblet-squat'],
  ['bulgarian-split-squat', 'smith-split-squat'],
  ['walking-lunge', 'barbell-lunge'],
  ['hip-thrust', 'db-hip-thrust', 'smith-hip-thrust', 'machine-hip-thrust'],
  ['cable-kickback', 'machine-kickback'],
  ['hip-abduction', 'cable-hip-abduction'],
  ['standing-calf-raise', 'db-calf-raise', 'smith-calf-raise'],
  ['barbell-shrug', 'db-shrug', 'smith-shrug'],
  ['wrist-curl', 'barbell-wrist-curl'],
  ['cable-crunch', 'machine-crunch'],
  ['db-swing', 'kb-swing'],
]

/** Every equipment version of an exercise, itself included; empty when there's only one. */
export function variantsOf(exerciseId: string, allExercises: Map<string, Exercise>): Exercise[] {
  const list = (VARIANT_GROUPS.find((g) => g.includes(exerciseId)) ?? []).flatMap((id) => allExercises.get(id) ?? [])
  return list.length > 1 ? list : []
}

/** Built-in alternative ids per exercise, from the groups. Unknown ids are skipped so a typo never breaks anything. */
const BUILT_IN: ReadonlyMap<string, ReadonlySet<string>> = (() => {
  const known = new Set(SEED_EXERCISES.map((e) => e.id))
  const out = new Map<string, Set<string>>()
  for (const g of ALTERNATIVE_GROUPS) {
    const ids = g.ids.filter((id) => known.has(id))
    for (const id of ids) {
      const set = out.get(id) ?? new Set<string>()
      for (const other of ids) if (other !== id) set.add(other)
      out.set(id, set)
    }
  }
  return out
})()

/**
 * Exercises that can stand in for `exerciseId`: its built-in group mates, the ids in its own `alternatives`, and
 * every exercise whose `alternatives` lists it (so a link made from a custom exercise shows on both). Never itself
 * or a missing id. Sorted: same equipment first, then same muscle, then by name.
 */
export function alternativesFor(exerciseId: string, allExercises: Map<string, Exercise>): Exercise[] {
  const self = allExercises.get(exerciseId)
  const ids = new Set<string>(BUILT_IN.get(exerciseId) ?? [])
  for (const id of self?.alternatives ?? []) ids.add(id)
  for (const e of allExercises.values()) if (e.alternatives?.includes(exerciseId)) ids.add(e.id)
  ids.delete(exerciseId)
  const list = [...ids].flatMap((id) => {
    const e = allExercises.get(id)
    return e ? [e] : []
  })
  const rank = (e: Exercise) => (self ? (e.equipment === self.equipment ? 0 : 2) + (e.muscle === self.muscle ? 0 : 1) : 0)
  return list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}
