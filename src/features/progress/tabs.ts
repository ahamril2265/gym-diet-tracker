export type ProgressView = 'strength' | 'cardio' | 'body' | 'nutrition'

/** The sections of Progress, left to right. */
export const PROGRESS_TABS: { view: ProgressView; label: string; to: string }[] = [
  { view: 'strength', label: 'Strength', to: '/progress' },
  { view: 'cardio', label: 'Cardio', to: '/progress/cardio' },
  { view: 'body', label: 'Body', to: '/progress/body' },
  { view: 'nutrition', label: 'Nutrition', to: '/progress?view=nutrition' },
]
