import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { BadgeIcon } from './BadgeIcon'
import { earnedNewestFirst } from './meta'
import { useAchievements } from './useAchievements'

/** Progress tab: earned count and the latest badges, opening the Achievements page. */
export function AchievementsCard() {
  const badges = useAchievements()
  if (!badges) return null
  const earned = earnedNewestFirst(badges)

  return (
    <Link to="/progress/achievements" className="card flex items-center gap-3 p-4 active:bg-surface-2">
      <div className="min-w-0 flex-1">
        <p className="h-display text-[22px]">Achievements</p>
        <p className="num text-[13px] font-semibold text-muted">
          {earned.length} of {badges.length} earned
        </p>
      </div>
      {earned.length > 0 && (
        <span className="flex -space-x-2">
          {earned.slice(0, 3).map((b) => (
            <span key={b.id} className="rounded-full bg-surface">
              <BadgeIcon family={b.family} tier={b.tier} size={36} />
            </span>
          ))}
        </span>
      )}
      <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden="true" />
    </Link>
  )
}
