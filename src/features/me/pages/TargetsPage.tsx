import { Sparkles } from 'lucide-react'
import { ButtonLink } from '../../../components/Button'
import { ScreenSkeleton } from '../../../components/Skeleton'
import { setGoalMode } from '../../../db/actions'
import { useProfile, useSettings, useTargets } from '../../../hooks/useAppData'
import { GoalModePicker } from '../GoalModePicker'
import { MePage } from '../MePage'
import { GOAL_LABEL } from '../profileDraft'
import { TargetCheckCard } from '../TargetCheckCard'
import { TargetsCard } from '../TargetsCard'

export default function TargetsPage() {
  const profile = useProfile()
  const settings = useSettings()
  const targets = useTargets()
  if (!profile || !settings || !targets) return <ScreenSkeleton />

  const origin = settings.targetsOrigin ?? null

  return (
    <MePage title="Targets">
      <section aria-labelledby="goal-h" className="flex flex-col gap-3">
        <h2 id="goal-h" className="h-display text-[24px]">
          Goal mode
        </h2>
        <GoalModePicker
          value={profile.goal}
          onChange={(g) => {
            // A new goal recalculates targets, which would silently throw away custom (or AI) ones.
            if (
              targets.isCustom &&
              !window.confirm(
                `Switch to ${GOAL_LABEL[g]}? Your ${origin ? (origin.by === 'ai' ? 'AI-set' : 'learned') : 'custom'} targets will be replaced with calculated ones for ${GOAL_LABEL[g]}.`,
              )
            ) {
              return
            }
            void setGoalMode(g)
          }}
        />
      </section>

      <TargetsCard key={`${targets.isCustom ? 'custom' : 'calc'}-${origin?.at ?? 0}`} info={targets} origin={origin} />

      <TargetCheckCard settings={settings} />

      <section className="card flex flex-col gap-3 p-4" aria-labelledby="ai-targets-h">
        <h2 id="ai-targets-h" className="h-display text-[22px]">
          Let an AI set them
        </h2>
        <p className="text-[13px] text-muted">
          Get calories, macros and nutrient targets from any AI chat, based on your profile and your own goals, then apply them here.
        </p>
        <ButtonLink to="/me/targets/ai" variant="surface" icon={<Sparkles size={18} aria-hidden="true" />}>
          Set targets with AI
        </ButtonLink>
      </section>
    </MePage>
  )
}
