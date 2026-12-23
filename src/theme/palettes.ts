/*
 * Every theme's colours, the one source of truth for the whole app: tailwind.config.ts turns them into CSS variables,
 * and the shared pictures (drawn on a canvas) read them directly. palettes.test.ts checks that text stays readable in
 * all of them. No imports here, because the Tailwind config loads this file on its own.
 */

export const THEME_IDS = ['ember', 'midnight', 'forest', 'sakura', 'black', 'daylight'] as const
export type ThemeId = (typeof THEME_IDS)[number]

/** Golden flame with crimson tips and warm charred blacks. */
const ember = {
  bg: '#0F0B09',
  surface: '#1A1310',
  'surface-2': '#251B16',
  border: '#3A2A21',
  divider: '#2C201A',
  tabbar: '#130E0B',
  fg: '#FBF2E6',
  muted: '#BCA898',
  faint: '#A38F80',
  disabled: '#5F4F45',
  // Primary colour, and the text on it
  accent: '#FFB627',
  'on-accent': '#140C06',
  // Streaks, PRs, "over target", warnings: a red in every theme
  flame: '#FF5A36',
  // The decorative flame border only, never text
  'flame-deep': '#D8301F',
  ember: '#FF7A1F',
  // Macros: protein red, carbs gold, fat ash, in every theme
  protein: '#FF5A36',
  carbs: '#FFB627',
  fat: '#EADCC9',
  water: '#7CC4FF',
  danger: '#FF6B8A',
  // Achievement tiers (gold is `accent`)
  bronze: '#D9915A',
  silver: '#CFD5DE',
  platinum: '#9FE3FF',
  // Training calendar, fewer to more sets: one hue in even steps away from the background
  'heat-1': '#5C4418',
  'heat-2': '#8F6A1E',
  'heat-3': '#C99425',
  'heat-4': '#FFB627',
}

export type ColorName = keyof typeof ember
export type Palette = Record<ColorName, string>

export const COLOR_NAMES = Object.keys(ember) as ColorName[]

export const PALETTES: Record<ThemeId, Palette> = {
  ember,
  midnight: {
    bg: '#070B14',
    surface: '#0F1626',
    'surface-2': '#18223A',
    border: '#2A385C',
    divider: '#1C2742',
    tabbar: '#0A101D',
    fg: '#EEF3FF',
    muted: '#A5B3D1',
    faint: '#8A99BA',
    disabled: '#4B587A',
    accent: '#5CA8FF',
    'on-accent': '#04101F',
    flame: '#FF6B4A',
    'flame-deep': '#1D3F9E',
    ember: '#2F6BE0',
    protein: '#FF6B4A',
    carbs: '#FFC04D',
    fat: '#DCE4F5',
    water: '#5FD6E8',
    danger: '#FF7390',
    bronze: '#D9915A',
    silver: '#CFD5DE',
    platinum: '#9FE3FF',
    'heat-1': '#17335C',
    'heat-2': '#235290',
    'heat-3': '#3A7CC9',
    'heat-4': '#5CA8FF',
  },
  forest: {
    bg: '#08100B',
    surface: '#101B14',
    'surface-2': '#1A281E',
    border: '#2B4031',
    divider: '#1F3025',
    tabbar: '#0B150F',
    fg: '#EEF8F0',
    muted: '#A6BDAC',
    faint: '#8AA391',
    disabled: '#4C6153',
    accent: '#5FD68A',
    'on-accent': '#05170B',
    flame: '#FF6E4A',
    'flame-deep': '#17663A',
    ember: '#2FA560',
    protein: '#FF6E4A',
    carbs: '#FFC247',
    fat: '#E3EBD9',
    water: '#6FC3FF',
    danger: '#FF7088',
    bronze: '#D9915A',
    silver: '#CFD5DE',
    platinum: '#9FE3FF',
    'heat-1': '#1B4A2D',
    'heat-2': '#2A7245',
    'heat-3': '#42A366',
    'heat-4': '#5FD68A',
  },
  sakura: {
    bg: '#130A10',
    surface: '#1E121A',
    'surface-2': '#2B1B26',
    border: '#45303E',
    divider: '#332230',
    tabbar: '#180D15',
    fg: '#FFF0F6',
    muted: '#CBAABB',
    faint: '#B091A2',
    disabled: '#67505D',
    accent: '#FF9AC4',
    'on-accent': '#230714',
    flame: '#FF6B45',
    'flame-deep': '#A8245C',
    ember: '#E0508C',
    protein: '#FF6B45',
    carbs: '#FFC04D',
    fat: '#F1DFE6',
    water: '#82C7FF',
    danger: '#FF6161',
    bronze: '#D9915A',
    silver: '#CFD5DE',
    platinum: '#9FE3FF',
    'heat-1': '#5A2440',
    'heat-2': '#8E3B65',
    'heat-3': '#C9608F',
    'heat-4': '#FF9AC4',
  },
  /** Ember on true black: an OLED screen switches those pixels off. */
  black: {
    ...ember,
    bg: '#000000',
    surface: '#0B0A09',
    'surface-2': '#1A1714',
    border: '#352E29',
    divider: '#231F1B',
    tabbar: '#000000',
  },
  /** The light one: text colours are darker versions of Ember's, so they read on white. */
  daylight: {
    bg: '#FAF6F0',
    surface: '#FFFFFF',
    'surface-2': '#F3ECE2',
    border: '#DDD0C0',
    divider: '#EAE0D3',
    tabbar: '#FFFFFF',
    fg: '#221710',
    muted: '#5F5046',
    faint: '#6E5E52',
    disabled: '#B5A698',
    accent: '#9E4A00',
    'on-accent': '#FFFFFF',
    flame: '#BC2F15',
    'flame-deep': '#D8301F',
    ember: '#FFA62B',
    protein: '#BC2F15',
    carbs: '#8A5A00',
    fat: '#5C6B80',
    water: '#1663A8',
    danger: '#B81B42',
    bronze: '#87501E',
    silver: '#56626F',
    platinum: '#0E6B7E',
    'heat-1': '#F3CE9B',
    'heat-2': '#E09B4C',
    'heat-3': '#C26D1B',
    'heat-4': '#9E4A00',
  },
}

export const isLightTheme = (id: ThemeId) => id === 'daylight'

/** `#RRGGBB` → `R G B`, so Tailwind can add an opacity (`bg-accent/10`). */
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ')

/** CSS rules: Ember by default, others under `data-theme`, which also works on part of a page (the theme previews). */
export function themeCss(): Record<string, Record<string, string>> {
  const vars = (id: ThemeId) => ({
    'color-scheme': isLightTheme(id) ? 'light' : 'dark',
    ...Object.fromEntries(COLOR_NAMES.map((n) => [`--c-${n}`, channels(PALETTES[id][n])])),
  })
  return Object.fromEntries(THEME_IDS.map((id) => [id === 'ember' ? `:root, [data-theme='ember']` : `[data-theme='${id}']`, vars(id)]))
}

/** Each colour as `rgb(var(--c-name)…)`, following the current theme. */
export const colorVars = (alpha = '') => Object.fromEntries(COLOR_NAMES.map((n) => [n, `rgb(var(--c-${n})${alpha})`])) as Record<ColorName, string>
