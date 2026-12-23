import { describe, expect, it } from 'vitest'
import { isBodyRegion, MUSCLE_REGIONS, videoSearchUrl } from '../../../lib/bodyRegions'
import { NON_MUSCLE_GROUPS, SEED_EXERCISES } from '../exercises'
import { GUIDE_ROWS, guideFor } from './index'

describe('exercise guides', () => {
  it('cover every built-in exercise and nothing else', () => {
    expect(Object.keys(GUIDE_ROWS).sort()).toEqual(SEED_EXERCISES.map((e) => e.id).sort())
  })

  it('name only areas the body map has, each once', () => {
    for (const [id, [main, also]] of Object.entries(GUIDE_ROWS)) {
      const all = `${main} ${also}`.trim().split(' ')
      expect(all.filter((r) => !isBodyRegion(r)), id).toEqual([])
      expect(new Set(all).size, id).toBe(all.length)
      expect(main, id).not.toBe('')
    }
  })

  it('have 3–4 cues and 2 mistakes, short enough to read between sets', () => {
    for (const id of Object.keys(GUIDE_ROWS)) {
      const g = guideFor(id)!
      expect([3, 4], id).toContain(g.cues.length)
      expect(g.mistakes, id).toHaveLength(2)
      for (const t of [...g.cues, ...g.mistakes]) {
        expect(t.length, `${id}: ${t}`).toBeGreaterThan(5)
        expect(t.length, `${id}: ${t}`).toBeLessThanOrEqual(110)
        expect(t, id).toMatch(/^[A-Z].*[^.\s]$/)
      }
    }
  })

  it('light up the muscle the exercise is filed under', () => {
    const off = SEED_EXERCISES.filter((e) => !NON_MUSCLE_GROUPS.has(e.muscle)).filter((e) => {
      const g = guideFor(e.id)!
      return ![...g.main, ...g.also].some((r) => MUSCLE_REGIONS[e.muscle].includes(r))
    })
    // Filed by where people look for them: the adductor machine with the glutes, the clean with the back.
    expect(off.map((e) => e.id).sort()).toEqual(['hip-adduction', 'kb-clean'])
  })

  it('have nothing for custom exercises', () => {
    expect(guideFor('my-own')).toBeNull()
    expect(guideFor('toString')).toBeNull()
  })
})

it('searches YouTube by the plain exercise name', () => {
  expect(videoSearchUrl('Plank (seconds)')).toBe('https://www.youtube.com/results?search_query=how%20to%20do%20Plank%20exercise')
  expect(videoSearchUrl("World's Greatest Stretch (per side)")).toContain("World's%20Greatest%20Stretch%20exercise")
})
