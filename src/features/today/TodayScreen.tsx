import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownUp, CircleCheck, Flame, Play } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, ButtonLink } from '../../components/Button'
import { Chip } from '../../components/Chip'
import { cx } from '../../components/cx'
import { HeroCard } from '../../components/HeroCard'
import { MacroBar } from '../../components/MacroBar'
import { Ring } from '../../components/Ring'
import { ScreenSkeleton } from '../../components/Skeleton'
import { db } from '../../db/db'
import { MUSCLE_LABEL } from '../../db/seed/exercises'
import type { Exercise, Macros, Settings, SplitDay } from '../../db/types'
import {
  useActiveSplit,
  useActiveWorkout,
  useExerciseMap,
  useProfile,
  useSettings,
  useTargets,
  type ActiveSplit,
} from '../../hooks/useAppData'
import { sumMacros } from '../../lib/calc/nutrition'
import { rotationLabel, type RotationPlan } from '../../lib/calc/rotation'
import { planForDate } from '../../lib/calc/schedule'
import { estimateSessionMinutes, plannedFor } from '../../lib/calc/workoutTime'
import { formatHeaderDate, toISODate, WEEKDAY_SHORT } from '../../lib/date'
import { countOf } from '../../lib/format'
import { GOAL_LABEL } from '../me/profileDraft'
import { ActivityTiles } from '../cardio/ActivityTiles'
import { TargetSuggestionLink } from '../me/TargetCheckCard'
import { MondayRecapCard } from '../recap/RecapCards'
import { ResumeCard } from '../workout/ResumeCard'
import { LastSessionCard } from './LastSessionCard'
import { QuickTiles } from './QuickTiles'
import { ReminderBanner } from './ReminderBanner'
import { useLastSession, useStreak } from './useTodayData'
import { useStartWorkout } from '../workout/useStartWorkout'
import { PlanNotice } from '../train/PlanNotice'
import { RotationSheet } from '../train/RotationSheet'
import { useRotationPlan } from '../train/useRotationPlan'

function useEatenToday(): Macros | undefined {
  return useLiveQuery(async () => sumMacros((await db.foodLogs.where('date').equals(toISODate()).toArray()).map((l) => l.macros)))
}

/** Split days already trained today (finished workouts). */
function useTrainedToday(): Set<string> | undefined {
  return useLiveQuery(async () => {
    const done = await db.workouts.where('date').equals(toISODate()).filter((w) => w.endedAt !== null).toArray()
    return new Set(done.flatMap((w) => (w.splitDayId ? [w.splitDayId] : [])))
  })
}

export default function TodayScreen() {
  const profile = useProfile()
  const settings = useSettings()
  const targets = useTargets()
  const split = useActiveSplit()
  const workout = useActiveWorkout()
  const exercises = useExerciseMap()
  const eaten = useEatenToday()
  const streak = useStreak()
  const last = useLastSession()
  const trainedToday = useTrainedToday()
  const rotation = useRotationPlan(split)

  if (
    !profile ||
    !settings ||
    !targets ||
    split === undefined ||
    workout === undefined ||
    !exercises ||
    !eaten ||
    streak === undefined ||
    last === undefined ||
    !trainedToday ||
    rotation === undefined
  ) {
    return <ScreenSkeleton />
  }

  const now = new Date()
  const t = targets.targets
  const left = t.kcal - eaten.kcal
  const over = left < 0

  return (
    <div className="flex flex-col gap-4">
      <header>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow">{formatHeaderDate(now)}</p>
            <h1 className="h-display mt-1 break-words text-[40px]">Let's go, {profile.name}</h1>
          </div>
          <Chip tone="flame" className="mt-0.5 h-9 shrink-0 gap-1 px-3 text-[15px]" icon={<Flame size={18} aria-hidden="true" />}>
            <span className="num">{streak}</span>
            <span className="sr-only">day streak</span>
          </Chip>
        </div>
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          <Chip tone="accent">{GOAL_LABEL[profile.goal]} mode</Chip>
          {split && <Chip>{split.split.name}</Chip>}
        </div>
      </header>

      <ReminderBanner />

      <MondayRecapCard now={now} />

      <TargetSuggestionLink />

      <section className="card flex items-center gap-5 p-5" aria-label="Calories today">
        <Ring
          progress={t.kcal > 0 ? eaten.kcal / t.kcal : 0}
          colorClass={over ? 'stroke-flame' : 'stroke-accent'}
          label={`${Math.round(eaten.kcal)} of ${t.kcal} kilocalories eaten`}
        >
          <span className="h-display num text-[34px] leading-none">{Math.abs(Math.round(left)).toLocaleString('en-IN')}</span>
          <span className="mt-1 text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted">
            {over ? 'kcal over' : 'kcal left'}
          </span>
        </Ring>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <MacroBar macro="protein" eaten={eaten.protein} target={t.protein} />
          <MacroBar macro="carbs" eaten={eaten.carbs} target={t.carbs} />
          <MacroBar macro="fat" eaten={eaten.fat} target={t.fat} />
        </div>
      </section>

      {!workout && <PlanNotice />}

      {workout ? (
        <ResumeCard workout={workout} />
      ) : (
        <SessionCard active={split} rotation={rotation} exercises={exercises} settings={settings} now={now} trainedToday={trainedToday} />
      )}

      <QuickTiles unit={settings.weightUnit} waterGoal={settings.waterGoalMl} />

      <ActivityTiles settings={settings} />

      {last && <LastSessionCard last={last} unit={settings.weightUnit} />}
    </div>
  )
}

/** Second button on the hero card. */
const OUTLINE =
  'flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-btn border-2 border-on-accent/40 px-4 text-[15px] font-bold transition-transform duration-200 ease-liquid active:scale-[0.97] active:bg-on-accent/10'

function SessionCard({
  active,
  rotation,
  exercises,
  settings,
  now,
  trainedToday,
}: {
  active: ActiveSplit | null
  /** Set for rotation plans. */
  rotation: RotationPlan | null
  exercises: Map<string, Exercise>
  settings: Settings
  now: Date
  trainedToday: Set<string>
}) {
  const { start, starting } = useStartWorkout()
  const [changing, setChanging] = useState(false)

  if (!active || active.days.length === 0) {
    return (
      <HeroCard>
        <p className="text-[12px] font-extrabold uppercase tracking-[0.12em]">Training</p>
        <h2 className="h-display mt-1 text-[40px]">{active ? 'No routines yet' : 'No plan yet'}</h2>
        <p className="mt-1 text-[14px] font-semibold">
          {active
            ? `${active.split.name || 'Your plan'} is empty. Add a routine, or choose another plan.`
            : 'Start from a template, import a plan designed with AI, or build your own.'}
        </p>
        <ButtonLink to={active ? '/train/routine/new' : '/train/split'} variant="dark" block className="mt-4">
          {active ? 'Create routine' : 'Use a template'}
        </ButtonLink>
        <div className="mt-2 flex gap-2">
          <Link to="/train/import" className={cx(OUTLINE, 'flex-1')}>
            Import plan
          </Link>
          <Link to={active ? '/train/split' : '/train/routine/new'} className={cx(OUTLINE, 'flex-1')}>
            {active ? 'Edit plan' : 'Create routine'}
          </Link>
        </div>
      </HeroCard>
    )
  }

  if (active.split.mode === 'rotation') {
    if (!rotation?.next) return null
    const { next, doneToday } = rotation
    return (
      <>
        <PlannedSession
          day={next}
          eyebrow={[doneToday ? 'Next time' : 'Up next', rotationLabel(active.split)].filter(Boolean).join(' · ')}
          doneNote={doneToday ? `${doneToday.name} done today — recover well.` : null}
          startLabel={doneToday ? 'Start anyway' : 'Start workout'}
          exercises={exercises}
          settings={settings}
          onStart={() => void start(next.id)}
          starting={starting}
          onChange={rotation.routines.length > 1 ? () => setChanging(true) : undefined}
        />
        <RotationSheet
          open={changing}
          onClose={() => setChanging(false)}
          split={active.split}
          rotation={rotation}
          exercises={exercises}
          starting={starting}
          onStart={(id) => void start(id)}
        />
      </>
    )
  }

  const plan = planForDate(active.split, active.days, now)

  if (!plan.day) {
    const nextLabel = plan.next
      ? `${plan.next.day.name} ${plan.next.inDays === 1 ? 'tomorrow' : `on ${WEEKDAY_SHORT[(now.getDay() + plan.next.inDays) % 7]}`}`
      : null
    return (
      <HeroCard>
        <p className="text-[12px] font-extrabold uppercase tracking-[0.12em]">Today's session</p>
        <h2 className="h-display mt-1 text-[44px]">Rest day</h2>
        <p className="mt-1 text-[14px] font-semibold">Recover, eat your protein, sleep well.</p>
        {nextLabel && <p className="mt-3 text-[14px] font-extrabold">Next up: {nextLabel}</p>}
      </HeroCard>
    )
  }

  const day = plan.day
  const done = trainedToday.has(day.id)
  return (
    <PlannedSession
      day={day}
      eyebrow="Today's session"
      doneNote={done ? 'Done for today — recover well.' : null}
      startLabel={done ? 'Train again' : 'Start workout'}
      exercises={exercises}
      settings={settings}
      onStart={() => void start(day.id)}
      starting={starting}
    />
  )
}

function PlannedSession({
  day,
  eyebrow,
  doneNote,
  startLabel,
  exercises,
  settings,
  onStart,
  starting,
  onChange,
}: {
  day: SplitDay
  eyebrow: string
  /** Shown instead of the session details once you've trained today. */
  doneNote: string | null
  startLabel: string
  exercises: Map<string, Exercise>
  settings: Settings
  onStart: () => void
  starting: boolean
  /** Opens the choice of another routine (rotation plans). */
  onChange?: () => void
}) {
  const dayExercises = day.exercises.flatMap((e) => {
    const ex = exercises.get(e.exerciseId)
    return ex ? [{ ...e, ex }] : []
  })
  const muscles = [...new Set(dayExercises.map((e) => MUSCLE_LABEL[e.ex.muscle]))]
  const minutes = estimateSessionMinutes(
    dayExercises.map((e) => plannedFor(e, e.ex)),
    { compoundSec: settings.restCompoundSec, accessorySec: settings.restAccessorySec },
  )

  return (
    <HeroCard labelledBy="session-h">
      <p className="text-[12px] font-extrabold uppercase tracking-[0.12em]">{eyebrow}</p>
      <h2 id="session-h" className="h-display mt-1 text-[44px]">
        {day.name} day
      </h2>
      {doneNote ? (
        <p className="mt-1 flex items-center gap-1.5 text-[15px] font-extrabold">
          <CircleCheck size={18} aria-hidden="true" /> {doneNote}
        </p>
      ) : (
        <>
          <p className="mt-1 text-[14px] font-bold">{muscles.join(' · ')}</p>
          <p className="num mt-0.5 text-[14px] font-semibold">
            {countOf(dayExercises.length, 'exercise')} · ~{minutes} min
          </p>
        </>
      )}
      <div className="mt-4 flex gap-2">
        <Button
          variant="dark"
          className="min-w-0 flex-1 px-3"
          disabled={starting}
          onClick={onStart}
          icon={<Play size={18} fill="currentColor" className="shrink-0" aria-hidden="true" />}
        >
          <span className="truncate">{startLabel}</span>
        </Button>
        {onChange && (
          <button
            type="button"
            onClick={onChange}
            aria-label="Change routine"
            className={cx(OUTLINE, 'shrink-0')}
          >
            <ArrowDownUp size={18} aria-hidden="true" />
            Change
          </button>
        )}
      </div>
    </HeroCard>
  )
}
