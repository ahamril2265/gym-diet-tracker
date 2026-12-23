import type { Muscle } from '../db/types'

/** Areas of the body map, finer than the muscle groups used for weekly sets. */
export const REGION_LABEL = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  'rear-delts': 'Rear shoulders',
  traps: 'Traps',
  lats: 'Lats',
  'mid-back': 'Mid back',
  'lower-back': 'Lower back',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  abs: 'Abs',
  obliques: 'Side abs',
  'hip-flexors': 'Hip flexors',
  quads: 'Quads',
  adductors: 'Inner thighs',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
} as const

export type BodyRegion = keyof typeof REGION_LABEL

export const isBodyRegion = (s: string): s is BodyRegion => Object.hasOwn(REGION_LABEL, s)

/** What to light up for a custom exercise, from its muscle alone. */
export const MUSCLE_REGIONS: Record<Muscle, BodyRegion[]> = {
  chest: ['chest'],
  back: ['lats', 'mid-back'],
  shoulders: ['shoulders', 'rear-delts'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  forearms: ['forearms'],
  traps: ['traps'],
  quads: ['quads'],
  hamstrings: ['hamstrings'],
  glutes: ['glutes'],
  calves: ['calves'],
  abs: ['abs', 'obliques'],
  cardio: [],
  mobility: [],
}

/** YouTube's results for an exercise, without the "(seconds)" our names carry. */
export function videoSearchUrl(name: string): string {
  const plain = name.replace(/\s*\([^)]*\)/g, '').trim()
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`how to do ${plain} exercise`)}`
}
