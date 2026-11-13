import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { ScreenSkeleton } from '../../components/Skeleton'
import type { Badge } from '../../lib/calc/achievements'
import { fromISODate } from '../../lib/date'
import { formatShortDate } from '../../lib/format'
import { MePage } from '../me/MePage'
import { BadgeIcon } from './BadgeIcon'
import { badgeName, byFamily, earnedNewestFirst, GROUPS, progressFraction, progressLabel, tierName, type FamilyView } from './meta'
import { ShareBadgeButton } from './ShareBadgeButton'
import { useAchievements } from './useAchievements'

export default function AchievementsScreen() {
  const badges = useAchievements()
  const [openFamily, setOpenFamily] = useState<string | null>(null)
  if (!badges) return <ScreenSkeleton />

  const families = byFamily(badges)
  const earned = earnedNewestFirst(badges)
  const open = families.find((f) => f.family === openFamily) ?? null

  return (
    <MePage title="Achievements" eyebrow="Progress" home="/progress">
      <section className="card flex flex-col gap-3 p-5" aria-label="Achievements earned">
        <p className="flex items-baseline gap-2">
          <span className="h-display num text-[44px] leading-none">{earned.length}</span>
          <span className="text-[15px] font-bold text-muted">of {badges.length} earned</span>
        </p>
        <Bar fraction={earned.length / badges.length} />
        <p className="text-[13px] text-muted">
          {earned[0]
            ? `Latest: ${badgeName(earned[0])}, ${formatShortDate(fromISODate(earned[0].unlockedOn!))}`
            : 'Badges unlock from what you log. Your history counts, so keep going.'}
        </p>
      </section>

      {GROUPS.map((g) => (
        <section key={g.id} aria-labelledby={`ach-${g.id}`} className="flex flex-col gap-2">
          <h2 id={`ach-${g.id}`} className="eyebrow px-1">
            {g.label}
          </h2>
          <ul className="grid grid-cols-3 gap-2">
            {families
              .filter((f) => f.group === g.id)
              .map((f) => (
                <li key={f.family}>
                  <FamilyTile f={f} onOpen={() => setOpenFamily(f.family)} />
                </li>
              ))}
          </ul>
        </section>
      ))}

      <BottomSheet
        open={open !== null}
        onClose={() => setOpenFamily(null)}
        title={open?.title ?? ''}
        footer={open?.top ? <ShareBadgeButton key={open.top.id} badge={open.top} block /> : undefined}
      >
        {open && <FamilyDetail f={open} />}
      </BottomSheet>
    </MePage>
  )
}

function FamilyTile({ f, onOpen }: { f: FamilyView; onOpen: () => void }) {
  const shown = f.top ?? f.tiers[0]!
  const status = f.top ? (f.top.tier ? tierName(f.top) : 'Earned') : progressLabel(f.next!)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="card flex h-full w-full flex-col items-center gap-2 px-2 pb-3 pt-4 text-center active:bg-surface-2"
      aria-label={`${f.title}: ${f.top ? `earned ${badgeName(f.top)}` : `not earned yet, ${progressLabel(f.next!)}`}`}
    >
      <BadgeIcon family={f.family} tier={shown.tier} locked={!f.top} />
      <span className="line-clamp-2 text-[13px] font-bold leading-tight">{f.title}</span>
      <span className={f.top ? 'text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted' : 'num text-[11px] font-semibold text-faint'}>
        {status}
      </span>
      {f.next && <Bar fraction={progressFraction(f.next)} thin />}
    </button>
  )
}

function FamilyDetail({ f }: { f: FamilyView }) {
  const lead = f.next ?? f.top!
  return (
    <div className="flex flex-col gap-4 p-5">
      <div className="flex items-center gap-4">
        <BadgeIcon family={f.family} tier={(f.top ?? lead).tier} locked={!f.top} size={72} />
        <div className="min-w-0">
          <p className="text-[15px] font-bold">{f.next ? f.next.description : 'Every level earned'}</p>
          {f.next && <p className="num mt-0.5 text-[13px] text-muted">{progressLabel(f.next)}</p>}
        </div>
      </div>
      <ul className="divide-y divide-divider rounded-btn-sm border border-border">
        {f.tiers.map((b) => (
          <TierRow key={b.id} b={b} />
        ))}
      </ul>
    </div>
  )
}

function TierRow({ b }: { b: Badge }) {
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <BadgeIcon family={b.family} tier={b.tier} locked={!b.unlockedOn} size={36} />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold">{b.tier ? tierName(b) : b.title}</p>
        <p className="text-[12px] text-muted">{b.description}</p>
      </div>
      <span className="num shrink-0 text-right text-[12px] font-semibold text-muted">
        {b.unlockedOn ? formatShortDate(fromISODate(b.unlockedOn)) : progressLabel(b)}
      </span>
    </li>
  )
}

function Bar({ fraction, thin }: { fraction: number; thin?: boolean }) {
  return (
    <span className={`block w-full overflow-hidden rounded-full bg-surface-2 ${thin ? 'h-1' : 'h-2'}`} aria-hidden="true">
      <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(fraction * 100)}%` }} />
    </span>
  )
}
