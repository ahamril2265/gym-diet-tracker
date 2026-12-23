import type { Exercise } from '../types'
import { SEED_EXERCISES } from './exercises'

/*
 * Built-in alternatives: groups of exercises that can stand in for each other (same movement pattern or
 * muscle). An exercise's built-in alternatives are every other id in any group it belongs to. Kept in code,
 * not the database, so they apply to existing installs without a migration.
 */
export const ALTERNATIVE_GROUPS: { name: string; ids: string[] }[] = [
  { name: 'Flat press', ids: ['bench-press', 'db-bench-press', 'machine-chest-press', 'push-up'] },
  { name: 'Incline press', ids: ['incline-bench-press', 'incline-db-press', 'smith-incline-press'] },
  { name: 'Chest fly', ids: ['cable-fly', 'pec-deck'] },
  { name: 'Vertical pull', ids: ['lat-pulldown', 'pull-up', 'chin-up'] },
  { name: 'Lat isolation', ids: ['straight-arm-pulldown', 'lat-pulldown'] },
  { name: 'Row', ids: ['barbell-row', 'db-row', 't-bar-row', 'chest-supported-row', 'seated-cable-row'] },
  { name: 'Hinge', ids: ['deadlift', 'romanian-deadlift', 'db-romanian-deadlift', 'good-morning'] },
  { name: 'Back extension', ids: ['back-extension', 'good-morning', 'db-romanian-deadlift'] },
  { name: 'Overhead press', ids: ['overhead-press', 'db-shoulder-press', 'arnold-press', 'machine-shoulder-press'] },
  { name: 'Lateral raise', ids: ['lateral-raise', 'cable-lateral-raise'] },
  { name: 'Rear delts', ids: ['rear-delt-fly', 'face-pull', 'band-pull-apart'] },
  { name: 'Biceps', ids: ['barbell-curl', 'db-curl', 'incline-db-curl', 'preacher-curl', 'cable-curl', 'hammer-curl'] },
  { name: 'Triceps compound', ids: ['close-grip-bench', 'dips'] },
  { name: 'Triceps isolation', ids: ['tricep-pushdown', 'overhead-tricep-extension', 'skull-crusher'] },
  { name: 'Squat', ids: ['back-squat', 'front-squat', 'smith-squat', 'hack-squat', 'goblet-squat', 'leg-press'] },
  { name: 'Single leg', ids: ['bulgarian-split-squat', 'walking-lunge', 'reverse-lunge'] },
  { name: 'Quad isolation', ids: ['leg-extension', 'goblet-squat'] },
  { name: 'Leg curl', ids: ['lying-leg-curl', 'seated-leg-curl'] },
  { name: 'Glute bridge', ids: ['hip-thrust', 'glute-bridge'] },
  { name: 'Glute isolation', ids: ['cable-kickback', 'hip-abduction', 'glute-bridge'] },
  { name: 'Calves', ids: ['standing-calf-raise', 'seated-calf-raise'] },
  { name: 'Core stability', ids: ['plank', 'dead-bug', 'pallof-press', 'ab-wheel'] },
  { name: 'Core flexion', ids: ['hanging-leg-raise', 'cable-crunch', 'ab-wheel'] },
  { name: 'Rotation', ids: ['russian-twist', 'pallof-press'] },
  { name: 'Traps and grip', ids: ['db-shrug', 'farmers-carry'] },
  { name: 'Forearms', ids: ['wrist-curl', 'farmers-carry'] },
  { name: 'Steady cardio', ids: ['rower-steady', 'stairmaster', 'incline-walk'] },
  { name: 'Interval cardio', ids: ['rower-sprint', 'mountain-climber', 'db-thruster', 'db-swing'] },
  { name: 'Hip mobility', ids: ['worlds-greatest-stretch', 'hip-90-90', 'couch-stretch', 'deep-squat-hold'] },
  { name: 'Spine mobility', ids: ['thoracic-rotation', 'cat-cow'] },
  { name: 'Shoulder mobility', ids: ['dead-hang', 'band-pull-apart'] },
]

/*
 * The same lift on other equipment, one exercise per kind, for the quick buttons on the workout card ("I used
 * dumbbells instead"). Each keeps its own history, so records never mix equipment.
 */
export const VARIANT_GROUPS: string[][] = [
  ['bench-press', 'db-bench-press', 'machine-chest-press'],
  ['incline-bench-press', 'incline-db-press', 'smith-incline-press'],
  ['cable-fly', 'pec-deck'],
  ['barbell-row', 'db-row', 'chest-supported-row', 'seated-cable-row'],
  ['romanian-deadlift', 'db-romanian-deadlift'],
  ['overhead-press', 'db-shoulder-press', 'machine-shoulder-press'],
  ['lateral-raise', 'cable-lateral-raise'],
  ['barbell-curl', 'db-curl', 'cable-curl'],
  ['back-squat', 'goblet-squat', 'smith-squat'],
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
