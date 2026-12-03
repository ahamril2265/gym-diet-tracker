import { uid } from '../lib/id'
import { db } from './db'
import type { Exercise } from './types'

export type ExerciseInput = Pick<Exercise, 'name' | 'muscle' | 'equipment' | 'isCompound' | 'alternatives'>

/** Unique ids, never the exercise itself. */
const cleanAlternatives = (ids: string[] | undefined, self: string) => [...new Set(ids ?? [])].filter((id) => id !== self)

export async function addCustomExercise(input: ExerciseInput): Promise<string> {
  const id = `custom-${uid()}`
  await db.exercises.add({ ...input, name: input.name.trim(), id, custom: true, alternatives: cleanAlternatives(input.alternatives, id) })
  return id
}

export async function updateCustomExercise(id: string, patch: Partial<ExerciseInput>): Promise<void> {
  const ex = await db.exercises.get(id)
  if (!ex?.custom) return
  await db.exercises.update(id, {
    ...patch,
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
    ...(patch.alternatives !== undefined ? { alternatives: cleanAlternatives(patch.alternatives, id) } : {}),
  })
}

/**
 * Deletes a custom exercise, removes it from split days and from other exercises' alternatives. Refuses
 * (returns false) when it has logged sets, so workout history never points at a missing exercise.
 */
export async function deleteCustomExercise(id: string): Promise<boolean> {
  return db.transaction('rw', db.exercises, db.sets, db.splitDays, async () => {
    const ex = await db.exercises.get(id)
    if (!ex?.custom) return false
    if ((await db.sets.where('exerciseId').equals(id).count()) > 0) return false
    const days = await db.splitDays.toArray()
    for (const d of days) {
      if (d.exercises.some((e) => e.exerciseId === id)) {
        await db.splitDays.update(d.id, { exercises: d.exercises.filter((e) => e.exerciseId !== id) })
      }
    }
    const linking = await db.exercises.filter((e) => e.alternatives?.includes(id) ?? false).toArray()
    for (const e of linking) await db.exercises.update(e.id, { alternatives: e.alternatives!.filter((a) => a !== id) })
    await db.exercises.delete(id)
    return true
  })
}
