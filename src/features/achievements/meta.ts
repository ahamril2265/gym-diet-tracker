import {
  Award,
  Beef,
  BicepsFlexed,
  CalendarCheck,
  Camera,
  Dumbbell,
  Flame,
  GlassWater,
  Ruler,
  Scale,
  Trophy,
  Utensils,
  Weight,
  type LucideIcon,
} from 'lucide-react'
import { TIER_NAMES, type AchievementGroup, type AchievementUnit, type Badge } from '../../lib/calc/achievements'

export const GROUPS: { id: AchievementGroup; label: string }[] = [
  { id: 'training', label: 'Training' },
  { id: 'strength', label: 'Strength' },
  { id: 'nutrition', label: 'Nutrition' },
  { id: 'body', label: 'Body' },
]

const ICONS: Record<string, LucideIcon> = {
  'first-workout': Dumbbell,
  workouts: CalendarCheck,
  streak: Flame,
  'perfect-week': Award,
  prs: Trophy,
  volume: Weight,
  'bench-bw': BicepsFlexed,
  'squat-bw': BicepsFlexed,
  'deadlift-bw': BicepsFlexed,
  'food-days': Utensils,
  'protein-days': Beef,
  'water-days': GlassWater,
  'weigh-ins': Scale,
  'first-photo': Camera,
  'first-measurement': Ruler,
}

export const iconFor = (family: string): LucideIcon => ICONS[family] ?? Award

/** Ring, icon and wash per tier; index 0 = one-off badges. */
export const TIER_TONE = [
  'border-flame text-flame bg-flame/10',
  'border-bronze text-bronze bg-bronze/10',
  'border-silver text-silver bg-silver/10',
  'border-accent text-accent bg-accent/10',
  'border-platinum text-platinum bg-platinum/10',
] as const

export const tierName = (b: Badge) => TIER_NAMES[b.tier] ?? ''

/** "First rep" or "Regular · Silver". */
export const badgeName = (b: Badge) => (b.tier ? `${b.title} · ${tierName(b)}` : b.title)

export function formatAmount(unit: AchievementUnit, v: number): string {
  switch (unit) {
    case 'kg':
      return `${(v / 1000).toLocaleString('en-IN', { maximumFractionDigits: v < 10_000 ? 1 : 0 })} t`
    case 'ratio':
      return `${v.toFixed(2)}×`
    case 'days':
      return `${v.toLocaleString('en-IN')} ${v === 1 ? 'day' : 'days'}`
    case 'weeks':
      return `${v.toLocaleString('en-IN')} ${v === 1 ? 'week' : 'weeks'}`
    default:
      return v.toLocaleString('en-IN')
  }
}

/** "34 / 50" style progress toward a badge, never past its goal. */
export function progressLabel(b: Badge): string {
  const shown = Math.min(b.current, b.goal)
  return b.unit === 'kg' || b.unit === 'ratio'
    ? `${formatAmount(b.unit, shown)} of ${formatAmount(b.unit, b.goal)}`
    : `${shown.toLocaleString('en-IN')} / ${formatAmount(b.unit, b.goal)}`
}

export const progressFraction = (b: Badge) => (b.goal > 0 ? Math.min(1, b.current / b.goal) : 0)

export interface FamilyView {
  family: string
  group: AchievementGroup
  title: string
  tiers: Badge[]
  /** Highest earned tier. */
  top?: Badge
  /** Next tier to earn. */
  next?: Badge
}

export function byFamily(badges: Badge[]): FamilyView[] {
  const out = new Map<string, FamilyView>()
  for (const b of badges) {
    const f = out.get(b.family) ?? { family: b.family, group: b.group, title: b.title, tiers: [] }
    f.tiers.push(b)
    if (b.unlockedOn) f.top = b
    else f.next ??= b
    out.set(b.family, f)
  }
  return [...out.values()]
}

/** Earned badges, newest first. */
export const earnedNewestFirst = (badges: Badge[]) =>
  badges.filter((b) => b.unlockedOn).sort((a, b) => b.unlockedOn!.localeCompare(a.unlockedOn!) || b.tier - a.tier)
