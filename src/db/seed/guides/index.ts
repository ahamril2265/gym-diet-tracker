import { isBodyRegion, type BodyRegion } from '../../../lib/bodyRegions'
import { coreGuides } from './core'
import { lowerGuides } from './lower'
import type { GuideRow } from './types'
import { upperGuides } from './upper'

/*
 * How to do each built-in exercise, in our own words. Only ever load this with `import()`: it's a lot of text that most
 * sessions never need.
 */

export interface ExerciseGuide {
  main: BodyRegion[]
  also: BodyRegion[]
  cues: string[]
  mistakes: string[]
}

export const GUIDE_ROWS: Record<string, GuideRow> = { ...upperGuides, ...lowerGuides, ...coreGuides }

const words = (s: string) => s.split(' ').filter(isBodyRegion)

export function guideFor(exerciseId: string): ExerciseGuide | null {
  const row = Object.hasOwn(GUIDE_ROWS, exerciseId) ? GUIDE_ROWS[exerciseId] : undefined
  if (!row) return null
  return { main: words(row[0]), also: words(row[1]), cues: row[2].split('|'), mistakes: row[3].split('|') }
}
