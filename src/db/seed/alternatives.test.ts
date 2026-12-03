import { describe, expect, it } from 'vitest'
import type { Exercise } from '../types'
import { ALTERNATIVE_GROUPS, alternativesFor } from './alternatives'
import { SEED_EXERCISES } from './exercises'

const seedMap = () => new Map(SEED_EXERCISES.map((e) => [e.id, { ...e }]))
const ids = (list: Exercise[]) => list.map((e) => e.id)

describe('alternative groups', () => {
  it('only name exercises that exist', () => {
    const known = new Set(SEED_EXERCISES.map((e) => e.id))
    const unknown = ALTERNATIVE_GROUPS.flatMap((g) => g.ids.filter((id) => !known.has(id)).map((id) => `${g.name}: ${id}`))
    expect(unknown).toEqual([])
  })

  it('give every built-in exercise at least one alternative', () => {
    const all = seedMap()
    const lonely = SEED_EXERCISES.filter((e) => alternativesFor(e.id, all).length === 0).map((e) => e.id)
    expect(lonely).toEqual([])
  })
})

describe('alternativesFor', () => {
  it('links every exercise in a group, never itself', () => {
    const alts = ids(alternativesFor('lateral-raise', seedMap()))
    expect(alts).toEqual(['cable-lateral-raise'])
    expect(ids(alternativesFor('lat-pulldown', seedMap())).sort()).toEqual(['chin-up', 'pull-up', 'straight-arm-pulldown'])
  })

  it('includes a custom exercise’s own picks and the reverse link, skipping missing ids', () => {
    const all = seedMap()
    const landmine: Exercise = {
      id: 'custom-landmine',
      name: 'Landmine Press',
      muscle: 'shoulders',
      equipment: 'barbell',
      isCompound: true,
      custom: true,
      alternatives: ['overhead-press', 'custom-deleted', 'custom-landmine'],
    }
    all.set(landmine.id, landmine)
    expect(ids(alternativesFor('custom-landmine', all))).toEqual(['overhead-press'])
    // The link shows on the other exercise too.
    expect(ids(alternativesFor('overhead-press', all))).toContain('custom-landmine')
  })

  it('orders by same equipment, then same muscle, then name', () => {
    // Bench press (barbell chest): no barbell alternatives in its group, so same-muscle ones come first by name.
    expect(ids(alternativesFor('bench-press', seedMap()))).toEqual(['db-bench-press', 'machine-chest-press', 'push-up'])
    // Overhead press (barbell shoulders): custom barbell shoulder exercise first, then the rest by name.
    const all = seedMap()
    all.set('custom-z', { id: 'custom-z', name: 'Z Press', muscle: 'shoulders', equipment: 'barbell', isCompound: true, custom: true, alternatives: ['overhead-press'] })
    expect(ids(alternativesFor('overhead-press', all))).toEqual(['custom-z', 'arnold-press', 'db-shoulder-press', 'machine-shoulder-press'])
  })

  it('handles an unknown exercise', () => {
    expect(alternativesFor('nope', seedMap())).toEqual([])
  })
})
