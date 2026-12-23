import { describe, expect, it } from 'vitest'
import type { Exercise } from '../types'
import { ALTERNATIVE_GROUPS, alternativesFor, VARIANT_GROUPS } from './alternatives'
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

describe('equipment versions', () => {
  it('are known exercises, each in one group, with one exercise per kind of equipment', () => {
    const all = seedMap()
    const used = VARIANT_GROUPS.flat()
    expect(used.filter((id) => !all.has(id))).toEqual([])
    expect(new Set(used).size).toBe(used.length)
    for (const g of VARIANT_GROUPS) expect(new Set(g.map((id) => all.get(id)!.equipment)).size, g[0]).toBe(g.length)
  })
})

describe('alternativesFor', () => {
  it('links every exercise in a group, never itself', () => {
    const alts = ids(alternativesFor('thoracic-rotation', seedMap()))
    expect(alts).toEqual(['cat-cow'])
    const lat = ids(alternativesFor('lat-pulldown', seedMap()))
    expect(lat).toEqual(expect.arrayContaining(['chin-up', 'pull-up', 'straight-arm-pulldown', 'machine-pulldown'])) // from both of its groups
    expect(lat).not.toContain('lat-pulldown')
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
    expect(ids(alternativesFor('bench-press', seedMap()))).toEqual(['band-chest-press', 'db-bench-press', 'db-floor-press', 'machine-chest-press', 'push-up', 'smith-bench-press'])
    // Overhead press (barbell shoulders): barbell ones first by name, a custom one among them, then the rest.
    const all = seedMap()
    all.set('custom-z', { id: 'custom-z', name: 'Z Press', muscle: 'shoulders', equipment: 'barbell', isCompound: true, custom: true, alternatives: ['overhead-press'] })
    expect(ids(alternativesFor('overhead-press', all))).toEqual([
      'landmine-press',
      'push-press',
      'custom-z',
      'arnold-press',
      'band-shoulder-press',
      'db-shoulder-press',
      'machine-shoulder-press',
      'kb-press',
      'pike-push-up',
      'smith-shoulder-press',
    ])
  })

  it('handles an unknown exercise', () => {
    expect(alternativesFor('nope', seedMap())).toEqual([])
  })
})
