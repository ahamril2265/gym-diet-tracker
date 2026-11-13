import { PartyPopper } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { Badge } from '../../lib/calc/achievements'
import { BadgeIcon } from './BadgeIcon'
import { badgeName } from './meta'
import { takeNewlyUnlocked } from './seen'
import { ShareBadgeButton } from './ShareBadgeButton'
import { useAchievements } from './useAchievements'

/** Workout summary, right after finishing: badges this session earned. Shows nothing when there are none. */
export function NewAchievements() {
  const badges = useAchievements()
  const [fresh, setFresh] = useState<Badge[] | null>(null)

  useEffect(() => {
    if (badges && fresh === null) setFresh(takeNewlyUnlocked(badges))
  }, [badges, fresh])

  if (!fresh?.length) return null

  return (
    <section aria-labelledby="new-ach-h" className="card border-accent/60 p-4">
      <h2 id="new-ach-h" className="h-display flex items-center gap-2 text-[24px]">
        <PartyPopper size={20} className="text-accent" aria-hidden="true" /> {fresh.length === 1 ? 'New achievement!' : 'New achievements!'}
      </h2>
      <ul className="mt-2 divide-y divide-divider">
        {fresh.map((b) => (
          <li key={b.id} className="flex items-center gap-3 py-2.5">
            <BadgeIcon family={b.family} tier={b.tier} size={44} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold">{badgeName(b)}</p>
              <p className="text-[13px] text-muted">{b.description}</p>
            </div>
            <ShareBadgeButton badge={b} size="sm" />
          </li>
        ))}
      </ul>
      <Link to="/progress/achievements" className="mt-2 inline-flex min-h-touch items-center text-[14px] font-extrabold text-accent">
        See all achievements
      </Link>
    </section>
  )
}
