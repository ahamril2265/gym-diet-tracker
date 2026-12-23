import { describe, expect, it } from 'vitest'
import { EXTRA_EXERCISE_IDS, NON_MUSCLE_GROUPS, SEED_EXERCISES } from './exercises'
import { pairsOf } from '../../lib/calc/superset'
import { instantiateTemplate, SPLIT_TEMPLATES } from './splitTemplates'

const seedIds = new Set(SEED_EXERCISES.map((e) => e.id))
const allExercises = SPLIT_TEMPLATES.flatMap((t) => t.days.flatMap((d) => d.exercises.map((e) => ({ template: t.id, day: d.key, e }))))

describe('split templates', () => {
  it('only use exercises from the seed list', () => {
    const missing = allExercises.filter(({ e }) => !seedIds.has(e[0])).map(({ template, day, e }) => `${template}/${day}: ${e[0]}`)
    expect(missing).toEqual([])
  })

  it('never need an exercise that can be left out for a custom one of the same name', () => {
    expect(allExercises.filter(({ e }) => EXTRA_EXERCISE_IDS.has(e[0]))).toEqual([])
  })

  it('have sets > 0 and repMin <= repMax', () => {
    const bad = allExercises.filter(({ e: [, sets, repMin, repMax] }) => !(sets > 0 && repMin <= repMax))
    expect(bad).toEqual([])
  })

  it('have a 7-day schedule pointing only at their own day keys', () => {
    for (const t of SPLIT_TEMPLATES) {
      expect(t.schedule, t.id).toHaveLength(7)
      const keys = new Set(t.days.map((d) => d.key))
      for (const key of t.schedule) if (key !== null) expect(keys.has(key), `${t.id}: ${key}`).toBe(true)
    }
  })

  it('pair up supersets in ARM Block C only', () => {
    const pairs = (id: string) => instantiateTemplate(SPLIT_TEMPLATES.find((t) => t.id === id)!).days.map((d) => pairsOf(d.exercises).map((p) => p.join(' + ')))
    expect(pairs('arm-block-c')).toEqual([
      ['db-bench-press + db-row', 'arnold-press + seated-cable-row', 'cable-curl + tricep-pushdown'],
      ['smith-squat + db-romanian-deadlift', 'leg-press + seated-leg-curl'],
      ['cable-fly + cable-lateral-raise'],
      ['face-pull + hammer-curl'],
      ['leg-extension + lying-leg-curl'],
      [],
    ])
    for (const t of SPLIT_TEMPLATES.filter((x) => x.id !== 'arm-block-c')) expect(pairs(t.id).flat(), t.id).toEqual([])
  })

  it('include the three ARM blocks after the existing templates', () => {
    expect(SPLIT_TEMPLATES.map((t) => t.id)).toEqual(['ppl', 'upper-lower', 'full-body', 'bro', 'arm-block-a', 'arm-block-b', 'arm-block-c'])
    const b = SPLIT_TEMPLATES.find((t) => t.id === 'arm-block-b')!
    expect(b.days.map((d) => d.name)).toEqual(['Upper B', 'Lower B', 'Push B', 'Pull B', 'Legs B', 'Conditioning & Mobility B'])
    expect(b.schedule).toEqual([null, 'upper', 'lower', 'push', 'pull', 'legs', 'cond'])
  })
})

describe('seed exercises', () => {
  it('have unique ids and names', () => {
    expect(seedIds.size).toBe(SEED_EXERCISES.length)
    expect(new Set(SEED_EXERCISES.map((e) => e.name.toLowerCase())).size).toBe(SEED_EXERCISES.length) // names too
  })

  it('mark cardio and mobility as non-muscle groups', () => {
    expect(NON_MUSCLE_GROUPS.has('cardio')).toBe(true)
    expect(NON_MUSCLE_GROUPS.has('chest')).toBe(false)
  })
})
