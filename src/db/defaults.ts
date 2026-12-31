import { DEFAULT_PLATES } from '../lib/calc/plates'
import { DEFAULT_NUTRIENT_TRACKING } from '../lib/nutrients'
import { DEFAULT_SOUNDS } from '../lib/sounds'
import { DEFAULT_THEME } from '../theme/theme'
import type { Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  onboarded: false,
  targetsOverride: null,
  targetsOrigin: null,
  targetCheck: { enabled: true, lastAt: null },
  activeSplitId: null,
  restCompoundSec: 150,
  restAccessorySec: 90,
  weightUnit: 'kg',
  lengthUnit: 'cm',
  waterGoalMl: 2000,
  geminiApiKey: null,
  aiConsentAt: null,
  adultConfirmedAt: null,
  watchLinked: false,
  reminders: {
    workout: { enabled: false, time: '18:00' },
    weighIn: { enabled: false, time: '07:30' },
    water: { enabled: false, time: '11:00' },
  },
  seedVersions: {},
  nutrientTracking: DEFAULT_NUTRIENT_TRACKING,
  sounds: DEFAULT_SOUNDS,
  theme: DEFAULT_THEME,
  plates: DEFAULT_PLATES,
  plans: { queue: [], repeat: false, change: null, past: [] },
  hiddenTemplates: [],
  cardioGoalMin: 150,
  stepGoal: 8000,
}
