import { ScreenSkeleton } from '../../../components/Skeleton'
import { setGoalMode } from '../../../db/actions'
import { useProfile, useTargets } from '../../../hooks/useAppData'
import { GoalModePicker } from '../GoalModePicker'
import { MePage } from '../MePage'
import { TargetsCard } from '../TargetsCard'

export default function TargetsPage() {
  const profile = useProfile()
  const targets = useTargets()
  if (!profile || !targets) return <ScreenSkeleton />

  return (
    <MePage title="Targets">
      <section aria-labelledby="goal-h" className="flex flex-col gap-3">
        <h2 id="goal-h" className="h-display text-[24px]">
          Goal mode
        </h2>
        <GoalModePicker value={profile.goal} onChange={(g) => void setGoalMode(g)} />
      </section>

      <TargetsCard key={targets.isCustom ? 'custom' : 'calc'} info={targets} />
    </MePage>
  )
}
