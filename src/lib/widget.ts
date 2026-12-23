import type { ISODate, Macros, MacroTargets, Split, SplitDay } from '../db/types'
import { PALETTES, type ThemeId } from '../theme/palettes'
import type { ThemePref } from '../theme/theme'
import type { RotationPlan } from './calc/rotation'
import { planForDate } from './calc/schedule'
import { addDays, fromISODate, WEEKDAY_SHORT } from './date'

/*
 * What the Android home screen widget shows. The app isn't running at midnight, so this holds today's numbers and
 * what each later weekday would show; HomeWidget.java picks by date.
 */

export interface WidgetText {
  /** Small line above, e.g. "Up next". */
  label: string
  title: string
}

export interface WidgetColors {
  bg: string
  fg: string
  muted: string
  accent: string
  protein: string
  track: string
}

export interface WidgetData {
  date: ISODate
  eaten: { kcal: number; protein: number }
  target: { kcal: number; protein: number }
  today: WidgetText
  /** For days after `date`, by weekday (0 = Sunday). */
  later: WidgetText[]
  /** A workout in progress, shown instead of the plan. */
  active: { id: string; title: string } | null
  /** While the phone is in light and in dark mode; the same unless the theme matches the phone. */
  light: WidgetColors
  dark: WidgetColors
}

export interface WidgetInput {
  today: ISODate
  targets: MacroTargets
  eaten: Macros
  split: { split: Split; days: SplitDay[] } | null
  /** For rotation plans. */
  rotation: RotationPlan | null
  /** Routines finished today. */
  trained: Set<string>
  active: { id: string; name: string } | null
  theme: ThemePref
}

export function buildWidgetData(i: WidgetInput): WidgetData {
  // The next seven days cover every weekday once.
  const later: WidgetText[] = []
  for (let n = 1; n <= 7; n++) {
    const date = addDays(i.today, n)
    later[fromISODate(date).getDay()] = planText(i, date)
  }
  const { id, dark, matchPhone } = i.theme
  return {
    date: i.today,
    eaten: { kcal: Math.round(i.eaten.kcal), protein: Math.round(i.eaten.protein) },
    target: { kcal: i.targets.kcal, protein: i.targets.protein },
    today: planText(i, i.today),
    later,
    active: i.active && { id: i.active.id, title: i.active.name },
    light: colorsOf(matchPhone ? 'daylight' : id),
    dark: colorsOf(matchPhone ? dark : id),
  }
}

function planText({ today, split, rotation, trained }: WidgetInput, date: ISODate): WidgetText {
  if (!split) return { label: 'Training', title: 'No routines yet' }
  if (split.split.mode === 'rotation') {
    if (!rotation?.next) return { label: 'Training', title: 'No routines yet' }
    return { label: rotation.doneToday && date === today ? 'Done today. Next time' : 'Up next', title: rotation.next.name }
  }
  const d = fromISODate(date)
  const { day, next } = planForDate(split.split, split.days, d)
  if (day) return { label: date === today && trained.has(day.id) ? 'Done today' : 'Today', title: day.name }
  if (!next) return { label: 'Training', title: 'Nothing planned' }
  return { label: 'Rest day', title: `${next.day.name} ${next.inDays === 1 ? 'tomorrow' : `on ${WEEKDAY_SHORT[(d.getDay() + next.inDays) % 7]}`}` }
}

function colorsOf(id: ThemeId): WidgetColors {
  const p = PALETTES[id] ?? PALETTES.ember
  return { bg: p.bg, fg: p.fg, muted: p.muted, accent: p.accent, protein: p.protein, track: p.border }
}
