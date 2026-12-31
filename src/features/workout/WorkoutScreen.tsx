import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Link2, Plus } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button, ButtonLink, IconButton } from '../../components/Button'
import { cx } from '../../components/cx'
import { ScreenSkeleton } from '../../components/Skeleton'
import { Toast } from '../../components/Toast'
import { alternativesFor, variantsOf } from '../../db/seed/alternatives'
import type { Settings, WorkoutSet } from '../../db/types'
import { addExercise, DEFAULT_TARGET, deleteWorkout, finishWorkout, moveExercise, removeExercise, replaceExercise, switchVariant } from '../../db/workouts'
import { useExerciseMap, useSettings } from '../../hooks/useAppData'
import { useWakeLock } from '../../lib/feedback'
import { countUnit } from '../../lib/cardio'
import { formatTarget } from '../../lib/format'
import { ElapsedClock } from './ElapsedClock'
import { afterTick, pairTurn, pairWith, progressOf, sessionBlocks } from '../../lib/calc/superset'
import { restTimer } from '../../lib/restTimer'
import { ExercisePickerSheet } from '../exercises/ExercisePickerSheet'
import { ExerciseCard } from './ExerciseCard'
import { FinishSheet } from './FinishSheet'
import { RestTimerCard } from './RestTimerCard'
import { useWorkoutData, type WorkoutData } from './useWorkoutData'
import { WorkoutSummary } from './WorkoutSummary'

export default function WorkoutScreen() {
  const { id } = useParams()
  const data = useWorkoutData(id)
  const settings = useSettings()
  // Remember whether this screen saw the workout finish, to show "Workout complete" wording.
  const [finishedHere, setFinishedHere] = useState(false)

  if (data === undefined || !settings) {
    return (
      <div className="px-4 pt-[calc(var(--safe-area-inset-top,env(safe-area-inset-top))+20px)]">
        <ScreenSkeleton />
      </div>
    )
  }
  if (data === null) {
    return (
      <div className="flex min-h-dvh flex-col items-start justify-center gap-4 px-6">
        <h1 className="h-display text-[40px]">Workout not found</h1>
        <p className="text-muted">It may have been discarded or deleted.</p>
        <ButtonLink to="/" replace>
          Go to Today
        </ButtonLink>
      </div>
    )
  }
  if (data.workout.endedAt !== null) {
    return <WorkoutSummary data={data} unit={settings.weightUnit} lengthUnit={settings.lengthUnit} justFinished={finishedHere} />
  }
  return <LiveWorkout data={data} settings={settings} onFinished={() => setFinishedHere(true)} />
}

/** Warm-ups rest at most this long. */
const WARMUP_REST_SEC = 60

type Picker = { mode: 'add' } | { mode: 'replace'; exerciseId: string } | null

function LiveWorkout({ data, settings, onFinished }: { data: WorkoutData; settings: Settings; onFinished: () => void }) {
  const navigate = useNavigate()
  const { workout, sets, exercises, previous, bests } = data
  const [chosen, setChosen] = useState<string | null>(null)
  const [picker, setPicker] = useState<Picker>(null)
  const [finishOpen, setFinishOpen] = useState(false)
  // The whole library, for an exercise's alternatives (the workout data only holds this session's exercises).
  const library = useExerciseMap()
  const [toast, setToast] = useState<string | null>(null)
  const dismissToast = useCallback(() => setToast(null), [])
  const noteAutoSaved = useCallback(() => setToast('Note saved'), [])
  useWakeLock(true)

  const setsByExercise = useMemo(() => {
    const m = new Map<string, WorkoutSet[]>()
    for (const exId of workout.exerciseOrder) m.set(exId, [])
    for (const s of sets) m.get(s.exerciseId)?.push(s)
    for (const list of m.values()) list.sort((a, b) => a.order - b.order)
    return m
  }, [workout.exerciseOrder, sets])

  const isComplete = (exId: string) => {
    const list = setsByExercise.get(exId) ?? []
    return list.length > 0 && list.every((s) => s.done)
  }
  const order = workout.exerciseOrder
  const pairFor = (exId: string) => pairWith(workout.pairs, exId)
  const progress = (exId: string) => progressOf(setsByExercise.get(exId) ?? [])
  /** The first exercise with sets left; in a superset, whichever of the two is up. */
  const upNow = () => {
    const id = order.find((x) => !isComplete(x))
    const pair = id ? pairFor(id) : undefined
    const turn = pair && !(setsByExercise.get(id!) ?? []).some((s) => s.isWarmup && !s.done) ? pairTurn(progress(pair[0]), progress(pair[1])) : null
    return (turn !== null ? pair?.[turn] : id) ?? order[0] ?? null
  }
  const current = chosen && order.includes(chosen) ? chosen : upNow()
  const upNext = order.filter((id) => id !== current && !isComplete(id))
  const completed = order.filter((id) => id !== current && isComplete(id))
  const nextAfterCurrent = upNext[0]

  // The current one's superset partner goes wherever it goes.
  const currentPartner = current ? pairFor(current)?.find((id) => id !== current) : undefined
  const movable = upNext.filter((id) => id !== currentPartner)

  /** Puts the current exercise (and its superset partner) after the others left, and goes on with the first of those. */
  const doLater = async () => {
    if (!current) return
    await moveExercise(workout.id, current, [current, ...upNext], 'end')
    setChosen(null)
    setToast(`${currentPartner && upNext.includes(currentPartner) ? 'Superset' : (exercises.get(current)?.name ?? 'Exercise')} moved to the end`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const jumpTo = (exId: string) => {
    setChosen(exId)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const restSecOf = (exId: string) => (exercises.get(exId)?.isCompound ? settings.restCompoundSec : settings.restAccessorySec)

  /** Rest after a ticked set, or straight on to the other exercise of a superset. */
  const onTicked = (s: WorkoutSet) => {
    const pair = pairFor(s.exerciseId)
    if (s.isWarmup || !pair) {
      const sec = restSecOf(s.exerciseId)
      restTimer.start(workout.id, s.isWarmup ? Math.min(WARMUP_REST_SEC, sec) : sec)
      return
    }
    // The database may not have reached this screen yet, so count the set just ticked here.
    const count = (exId: string) => progressOf((setsByExercise.get(exId) ?? []).map((x) => (x.id === s.id ? { ...x, done: true } : x)))
    const { next, rest } = afterTick([count(pair[0]), count(pair[1])], pair[0] === s.exerciseId ? 0 : 1)
    if (rest) restTimer.start(workout.id, Math.max(restSecOf(pair[0]), restSecOf(pair[1])))
    else restTimer.stop()
    const to = next === null ? s.exerciseId : pair[next]
    setChosen(to)
    setToast(to === s.exerciseId ? null : `${rest ? 'After your rest' : 'No rest, now'}: ${exercises.get(to)?.name ?? 'the other exercise'}`)
  }

  const currentEx = current ? exercises.get(current) : undefined
  const currentPair = current ? pairFor(current) : undefined
  const tickedCount = sets.filter((s) => s.done).length

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe sticky top-0 z-30 border-b border-divider bg-bg">
        <div className="flex h-[56px] items-center gap-2 px-2">
          <IconButton label="Back to Today (workout keeps running)" variant="ghost" onClick={() => navigate('/')}>
            <ChevronLeft size={24} aria-hidden="true" />
          </IconButton>
          <div className="min-w-0 flex-1">
            <h1 className="h-display truncate text-[24px] leading-none">{workout.name}</h1>
            <p className="num text-[13px] font-bold text-muted">
              <span className="sr-only">Elapsed </span>
              <ElapsedClock startedAt={workout.startedAt} />
            </p>
          </div>
          <Button size="sm" onClick={() => setFinishOpen(true)} className="mr-2">
            Finish
          </Button>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-4 pb-10 pt-4">
        <RestTimerCard workoutId={workout.id} />

        {currentPair && (
          <section aria-label="Superset" className="-mb-1 flex flex-col gap-2">
            <p className="flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-[0.12em] text-accent">
              <Link2 size={16} aria-hidden="true" /> Superset · one set of each, then rest
            </p>
            <div className="grid grid-cols-2 gap-2">
              {currentPair.map((exId) => {
                const list = setsByExercise.get(exId) ?? []
                return (
                  <button
                    key={exId}
                    type="button"
                    aria-pressed={exId === current}
                    onClick={() => setChosen(exId)}
                    className={cx(
                      'min-h-[52px] min-w-0 rounded-btn border px-3 py-1.5 text-left',
                      exId === current ? 'border-accent bg-accent/10' : 'border-border bg-surface active:bg-surface-2',
                    )}
                  >
                    <span className="block truncate text-[14px] font-bold">{exercises.get(exId)?.name ?? 'Exercise'}</span>
                    <span className="num block text-[12px] font-semibold text-muted">
                      {list.filter((s) => s.done).length}/{list.length} sets
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {current && currentEx ? (
          <ExerciseCard
            key={current}
            workoutId={workout.id}
            exercise={currentEx}
            sets={setsByExercise.get(current) ?? []}
            previous={previous[current] ?? []}
            suggestion={data.suggestions[current] ?? null}
            bests={bests[current] ?? { e1rm: 0, kgByReps: {}, count: 0 }}
            target={workout.targets[current] ?? DEFAULT_TARGET}
            unit={settings.weightUnit}
            lengthUnit={settings.lengthUnit}
            plates={settings.plates}
            onTicked={onTicked}
            note={workout.exerciseNotes[current] ?? ''}
            previousNote={data.previousNotes[current] ?? null}
            onNoteAutoSaved={noteAutoSaved}
            onNext={nextAfterCurrent ? () => jumpTo(nextAfterCurrent) : undefined}
            onLater={movable.length ? () => void doLater() : undefined}
            variants={library ? variantsOf(current, library) : []}
            inSession={order}
            onVariant={async (exId) => {
              if (await switchVariant(workout.id, current, exId)) setChosen(exId)
            }}
            onReplace={() => setPicker({ mode: 'replace', exerciseId: current })}
            onRemove={() => void removeExercise(workout.id, current)}
          />
        ) : (
          <div className="rounded-card border border-dashed border-border p-6 text-center">
            <p className="h-display text-[24px]">No exercises yet</p>
            <p className="mt-1 text-[14px] text-muted">Add exercises from the library to start logging.</p>
          </div>
        )}

        <ExerciseQueue
          title="Up next"
          ids={upNext}
          data={data}
          setsByExercise={setsByExercise}
          onJump={jumpTo}
          movable={movable}
          onMove={(exId, by) => void moveExercise(workout.id, exId, movable, by)}
        />
        <ExerciseQueue title="Done" ids={completed} data={data} setsByExercise={setsByExercise} onJump={jumpTo} />

        <Button variant="surface" block icon={<Plus size={18} aria-hidden="true" />} onClick={() => setPicker({ mode: 'add' })}>
          Add exercise
        </Button>
        <p className="num text-center text-[13px] text-faint">
          {tickedCount} of {sets.length} sets ticked
        </p>
      </main>

      <ExercisePickerSheet
        open={picker?.mode === 'replace'}
        title={picker?.mode === 'replace' ? `Swap ${exercises.get(picker.exerciseId)?.name ?? ''}` : ''}
        disabledIds={new Set(order)}
        suggested={picker?.mode === 'replace' && library ? alternativesFor(picker.exerciseId, library) : undefined}
        onClose={() => setPicker(null)}
        onPick={(exId) => {
          const p = picker
          setPicker(null)
          if (p?.mode !== 'replace') return
          void replaceExercise(workout.id, p.exerciseId, exId).then((ok) => {
            if (ok) setChosen(exId)
            else window.alert(`${library?.get(exId)?.name ?? 'That exercise'} is already in this workout.`)
          })
        }}
      />
      <ExercisePickerSheet
        open={picker?.mode === 'add'}
        multiple
        title="Add exercises"
        disabledIds={new Set(order)}
        onClose={() => setPicker(null)}
        onPickMany={async (ids) => {
          setPicker(null)
          for (const exId of ids) await addExercise(workout.id, exId)
          if (ids[0]) jumpTo(ids[0])
        }}
      />

      <Toast message={toast} onDismiss={dismissToast} durationMs={2500} />

      <FinishSheet
        open={finishOpen}
        sets={sets}
        onClose={() => setFinishOpen(false)}
        onFinish={async () => {
          setFinishOpen(false)
          restTimer.stop()
          onFinished()
          await finishWorkout(workout.id)
          window.scrollTo(0, 0)
        }}
        onDiscard={async () => {
          setFinishOpen(false)
          restTimer.stop()
          await deleteWorkout(workout.id)
          navigate('/', { replace: true })
        }}
      />
    </div>
  )
}

function ExerciseQueue({
  title,
  ids,
  data,
  setsByExercise,
  onJump,
  movable = [],
  onMove,
}: {
  title: string
  ids: string[]
  data: WorkoutData
  setsByExercise: Map<string, WorkoutSet[]>
  onJump: (id: string) => void
  /** The exercises that can change places, in order. */
  movable?: string[]
  onMove?: (id: string, by: -1 | 1) => void
}) {
  if (ids.length === 0) return null
  const blocks = onMove ? sessionBlocks(movable, data.workout.pairs) : []
  const headingId = `list-${title.replace(/\s+/g, '-').toLowerCase()}`
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-2 text-[12px] font-extrabold uppercase tracking-[0.12em] text-muted">
        {title}
      </h2>
      <ul className="card divide-y divide-divider overflow-hidden">
        {ids.map((id) => {
          const ex = data.exercises.get(id)
          const list = setsByExercise.get(id) ?? []
          const done = list.filter((s) => s.done).length
          const target = data.workout.targets[id] ?? DEFAULT_TARGET
          const partner = pairWith(data.workout.pairs, id)?.find((x) => x !== id)
          const at = blocks.findIndex((b) => b.includes(id))
          // A superset moves as one, from its first exercise.
          const moves = blocks.length > 1 && blocks[at]?.[0] === id
          return (
            <li key={id} className="flex items-center">
              <button
                type="button"
                onClick={() => onJump(id)}
                className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left active:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{ex?.name ?? 'Exercise'}</span>
                  <span className="num block text-[13px] font-semibold text-muted">
                    {done}/{list.length} sets · {formatTarget(target, countUnit(ex))}
                  </span>
                  {partner && <span className="block truncate text-[12px] font-bold text-accent">Superset with {data.exercises.get(partner)?.name}</span>}
                </span>
                {!moves && (
                  <>
                    <span
                      className={cx(
                        'num shrink-0 rounded-full px-2 py-0.5 text-[12px] font-extrabold',
                        done === list.length && list.length > 0 ? 'bg-accent text-on-accent' : 'bg-surface-2 text-muted',
                      )}
                      aria-hidden="true"
                    >
                      {done}/{list.length}
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden="true" />
                  </>
                )}
              </button>
              {moves && (
                <span className="flex shrink-0 pr-1">
                  <IconButton label={`Move ${ex?.name ?? 'exercise'} up`} variant="ghost" disabled={at === 0} onClick={() => onMove?.(id, -1)}>
                    <ArrowUp size={18} aria-hidden="true" />
                  </IconButton>
                  <IconButton label={`Move ${ex?.name ?? 'exercise'} down`} variant="ghost" disabled={at === blocks.length - 1} onClick={() => onMove?.(id, 1)}>
                    <ArrowDown size={18} aria-hidden="true" />
                  </IconButton>
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
