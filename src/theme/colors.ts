import { colorVars } from './palettes'

/**
 * Colours for charts and inline styles. They're CSS variables, so they follow the theme by themselves. A canvas can't
 * read those: use `activePalette()` (theme.ts) there.
 */
export const colors = colorVars()

/** Training calendar, fewer to more sets. */
export const heatRamp = [colors['heat-1'], colors['heat-2'], colors['heat-3'], colors['heat-4']] as const
