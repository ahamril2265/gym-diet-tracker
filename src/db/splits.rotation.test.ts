import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { initDb } from './init'
import { applyTemplate, createBlankSplit, moveRoutine, saveRoutine, setPlanMode } from './splits'
import { SPLIT_TEMPLATES } from './seed/splitTemplates'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
})

const activeSplit = async () => db.splits.get((await db.settings.get('app'))!.activeSplitId!)
const names = async (splitId: string) => (await db.splitDays.where('splitId').equals(splitId).sortBy('order')).map((d) => d.name)

describe('rotation plans', () => {
  it('switches mode without losing the weekday schedule', async () => {
    await applyTemplate(SPLIT_TEMPLATES[0]!)
    const before = await activeSplit()
    await setPlanMode('rotation')
    expect(await activeSplit()).toMatchObject({ mode: 'rotation', schedule: before!.schedule })
    await setPlanMode('week')
    expect((await activeSplit())!.mode).toBe('week')
  })

  it('moves routines up and down, staying within the list', async () => {
    await createBlankSplit()
    await saveRoutine({ name: 'Pull', exercises: [], weekdays: [] })
    await saveRoutine({ name: 'Legs', exercises: [], weekdays: [] })
    const split = (await activeSplit())!
    const legs = (await db.splitDays.where('splitId').equals(split.id).toArray()).find((d) => d.name === 'Legs')!
    await moveRoutine(legs.id, -1)
    expect(await names(split.id)).toEqual(['Day A', 'Legs', 'Pull'])
    await moveRoutine(legs.id, -1)
    await moveRoutine(legs.id, -1) // already first: no change
    expect(await names(split.id)).toEqual(['Legs', 'Day A', 'Pull'])
  })

  it('a new template keeps the chosen plan mode', async () => {
    await applyTemplate(SPLIT_TEMPLATES[0]!)
    await setPlanMode('rotation')
    await applyTemplate(SPLIT_TEMPLATES[1]!)
    expect((await activeSplit())!.mode).toBe('rotation')
  })
})
