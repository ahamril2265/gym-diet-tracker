import { ArrowLeftRight, ArrowRight, Check, ChevronRight, CopyPlus, Disc3, Info, NotebookPen, Plus, Trash, TrendingUp } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Button, IconButton } from '../../components/Button'
import { cx } from '../../components/cx'
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '../../db/seed/exercises'
import type { Exercise, LengthUnit, Settings, WeightUnit, WorkoutSet } from '../../db/types'
import { addSet, deleteSet, fillSets, setExerciseNote, updateSet, type PreviousNote } from '../../db/workouts'
import { CARDIO, cardioExtras, countUnit, distanceFromKm, distanceToKm, distanceUnit, isTimedCardio, kindOfExercise } from '../../lib/cardio'
import { fromISODate } from '../../lib/date'
import { loadModeLabel, loadModesFor, loadRuleOf, totalKg, withTotals } from '../../lib/calc/load'
import { plateBarKg } from '../../lib/calc/plates'
import { detectPRs, matchPrevious, type Bests } from '../../lib/calc/strength'
import { loggedSets, type LoggedSet, type Suggestion } from '../../lib/calc/suggest'
import { haptic, unlockAudio } from '../../lib/feedback'
import { formatSet, formatShortDate, formatTarget, formatWeightValue } from '../../lib/format'
import { weightToKg } from '../../lib/units'
import { ExerciseGuideSheet } from '../exercises/ExerciseGuide'
import { LoadSheet } from './LoadSheet'
import { PlateSheet } from './PlateSheet'
import { SetValueInput } from './SetValueInput'

export interface ExerciseCardProps {
  workoutId: string
  exercise: Exercise
  sets: WorkoutSet[]
  previous: WorkoutSet[]
  /** What to lift today; `null` without history, or for cardio and mobility. */
  suggestion: Suggestion | null
  bests: Bests
  target: { sets: number; repMin: number; repMax: number }
  unit: WeightUnit
  lengthUnit: LengthUnit
  plates: Settings['plates']
  /** After a set is ticked: starts the rest, or moves on in a superset. */
  onTicked: (set: WorkoutSet) => void
  note: string
  /** Last note for this exercise from an earlier workout. */
  previousNote: PreviousNote | null
  /** Called when an unsaved note was saved automatically (leaving the exercise or closing notes). */
  onNoteAutoSaved?: () => void
  onNext?: () => void
  /** Puts this exercise after the others left, e.g. when the machine is taken. Missing when it's the last. */
  onLater?: () => void
  /** The same lift on each kind of equipment, this one included (empty = no other version). */
  variants: Exercise[]
  /** Exercise ids already in the session. */
  inSession: string[]
  onVariant: (exerciseId: string) => void | Promise<void>
  onReplace: () => void
  onRemove: () => void
}

const COUNT_HEAD = { reps: 'Reps', seconds: 'Sec', minutes: 'Min' }

export function ExerciseCard(props: ExerciseCardProps) {
  const { workoutId, exercise, sets, previous, suggestion, bests, target, unit, lengthUnit, plates, onTicked, note, previousNote, onNoteAutoSaved, onNext, onLater, variants, inSession, onVariant, onReplace, onRemove } = props
  const [optionsFor, setOptionsFor] = useState<WorkoutSet | null>(null)
  // Open when there's a note from today or from last time, so last time's note is seen.
  const [notesOpen, setNotesOpen] = useState(note !== '' || previousNote !== null)
  const [loadOpen, setLoadOpen] = useState(false)
  const [platesOpen, setPlatesOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const flushNote = useRef<(() => Promise<void>) | null>(null)
  const [needsReps, setNeedsReps] = useState<string | null>(null)
  const repsRefs = useRef(new Map<string, HTMLInputElement>())

  const prevBySet = useMemo(() => matchPrevious(sets, previous), [sets, previous])
  const rule = loadRuleOf(exercise)
  const prs = useMemo(() => detectPRs(bests, withTotals(sets, new Map([[exercise.id, exercise]]))), [bests, sets, exercise])
  // The set being worked on, to show what its number adds up to.
  const example = sets.find((s) => !s.done && s.kg !== null) ?? [...sets].reverse().find((s) => s.kg !== null)
  const typedUnit = rule.mode === 'each' ? `${unit} each` : rule.mode === 'side' ? `${unit}/side` : unit
  const allDone = sets.length > 0 && sets.every((s) => s.done)

  // Cardio is a time, without a weight; in minutes it can have a distance and an incline too.
  const counts = countUnit(exercise)
  const timed = isTimedCardio(exercise)
  const asks = timed && counts === 'minutes' ? CARDIO[kindOfExercise(exercise.name)] : { distance: false, incline: false }
  const wide = asks.distance || asks.incline
  const lastTime = wide ? previous.filter((s) => !s.isWarmup) : []

  let working = 0
  const labels = new Map(sets.map((s) => [s.id, s.isWarmup ? 'W' : String(++working)]))

  async function toggle(s: WorkoutSet) {
    unlockAudio()
    if (s.done) {
      await updateSet(s.id, { done: false, completedAt: undefined })
      return
    }
    if (s.reps === null) {
      setNeedsReps(s.id)
      repsRefs.current.get(s.id)?.focus()
      return
    }
    setNeedsReps(null)
    await updateSet(s.id, { done: true, kg: timed ? 0 : (s.kg ?? 0), completedAt: Date.now() })
    haptic()
    onTicked(s)
  }

  const nameId = `ex-${exercise.id}`

  return (
    <section aria-labelledby={nameId} className="card p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="h-display text-[28px]">
            <button type="button" onClick={() => setGuideOpen(true)} className="min-h-[44px] text-left uppercase active:text-accent">
              <span id={nameId}>{exercise.name}</span>
              <Info size={20} className="mb-1 ml-2 inline text-accent" aria-hidden="true" />
              <span className="sr-only">: how to do it</span>
            </button>
          </h2>
          <p className="text-[13px] font-bold text-muted">
            {MUSCLE_LABEL[exercise.muscle]} · {EQUIPMENT_LABEL[exercise.equipment]} ·{' '}
            <span className="num">{formatTarget(target, counts)}</span>
          </p>
        </div>
        <IconButton
          label={`Swap ${exercise.name} for an alternative`}
          variant="ghost"
          onClick={() => {
            if (!sets.some((s) => s.done) || window.confirm(`Swap ${exercise.name}? Its ticked sets will be removed.`)) onReplace()
          }}
        >
          <ArrowLeftRight size={18} aria-hidden="true" />
        </IconButton>
        <IconButton
          label={`Remove ${exercise.name}`}
          variant="ghost"
          onClick={() => {
            if (!sets.some((s) => s.done) || window.confirm(`Remove ${exercise.name} and its ticked sets?`)) onRemove()
          }}
        >
          <Trash size={18} aria-hidden="true" />
        </IconButton>
      </div>

      {variants.length > 1 && (
        <div role="group" aria-label="Equipment used" className="mt-3 flex flex-wrap gap-2">
          {variants.map((v) => {
            const on = v.id === exercise.id
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={on}
                aria-label={`${EQUIPMENT_LABEL[v.equipment]}: ${v.name}`}
                disabled={!on && inSession.includes(v.id)}
                onClick={async () => {
                  if (on) return
                  await flushNote.current?.()
                  await onVariant(v.id)
                }}
                className={cx(
                  'h-11 rounded-full border px-3.5 text-[13px] font-bold disabled:opacity-40',
                  on ? 'border-accent bg-accent text-on-accent' : 'border-border bg-surface-2 text-fg active:bg-border',
                )}
              >
                {EQUIPMENT_LABEL[v.equipment]}
              </button>
            )
          })}
        </div>
      )}

      {loadModesFor(exercise).length > 1 && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setLoadOpen(true)}
            className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-btn-sm border border-border px-3 py-1.5 text-left active:bg-surface-2"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-bold">
                <span className="sr-only">Weight counted as: </span>
                {loadModeLabel(rule.mode, exercise)}
                {rule.barKg > 0 &&
                  (rule.mode === 'side' || rule.mode === 'plates') &&
                  ` + ${formatWeightValue(rule.barKg, unit)} ${unit} ${exercise.equipment === 'machine' ? 'machine' : 'bar'}`}
              </span>
              {rule.mode !== 'total' && example && (
                <span className="num block text-[12px] font-semibold text-muted">
                  {formatWeightValue(example.kg!, unit)} typed = {formatWeightValue(totalKg(example.kg!, rule), unit)} {unit} total
                </span>
              )}
            </span>
            <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden="true" />
          </button>
          {plateBarKg(exercise, rule) !== null && (
            <button
              type="button"
              onClick={() => setPlatesOpen(true)}
              className="flex w-[60px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-btn-sm border border-border text-[12px] font-bold active:bg-surface-2"
            >
              <Disc3 size={18} className="text-muted" aria-hidden="true" />
              Plates
            </button>
          )}
        </div>
      )}
      <ExerciseGuideSheet exercise={exercise} open={guideOpen} onClose={() => setGuideOpen(false)} />
      <PlateSheet
        open={platesOpen}
        onClose={() => setPlatesOpen(false)}
        workoutId={workoutId}
        exercise={exercise}
        unit={unit}
        plates={plates}
        typedKg={example?.kg ?? null}
        canApply={sets.some((s) => !s.isWarmup && !s.done)}
      />
      <LoadSheet open={loadOpen} onClose={() => setLoadOpen(false)} workoutId={workoutId} exercise={exercise} unit={unit} hasPast={previous.length > 0} />

      {suggestion && <SuggestionPanel workoutId={workoutId} exerciseId={exercise.id} sets={sets} previous={previous} suggestion={suggestion} />}

      {lastTime.length > 0 && (
        <p className="num mt-3 text-[14px] font-semibold text-muted">
          Last time: {lastTime.map((s) => [formatSet(null, s.reps, unit, counts), cardioExtras(s, lengthUnit)].filter(Boolean).join(' · ')).join(', ')}
        </p>
      )}

      <table className="mt-3 w-full table-fixed border-separate border-spacing-y-1">
        <colgroup>
          <col className="w-10" />
          {!wide && <col />}
          {!timed && <col className="w-[74px]" />}
          <col className={wide ? undefined : timed ? 'w-[74px]' : 'w-[58px]'} />
          {asks.distance && <col />}
          {asks.incline && <col />}
          <col className="w-12" />
        </colgroup>
        <thead>
          <tr className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-faint">
            <th scope="col">Set</th>
            {!wide && (
              <th scope="col" className="pl-2 text-left">
                Previous
              </th>
            )}
            {!timed && <th scope="col">{typedUnit}</th>}
            <th scope="col">{COUNT_HEAD[counts]}</th>
            {asks.distance && <th scope="col">{distanceUnit(lengthUnit)}</th>}
            {asks.incline && <th scope="col">Incline %</th>}
            <th scope="col">
              <span className="sr-only">Done</span>
              <Check size={14} className="mx-auto" aria-hidden="true" />
            </th>
          </tr>
        </thead>
        <tbody>
          {sets.map((s) => {
            const label = labels.get(s.id)!
            const prev = prevBySet.get(s.id)
            const pr = prs.get(s.id)
            const name = s.isWarmup ? 'Warm-up set' : `Set ${label}`
            const cell = cx('py-0.5', s.done && 'bg-accent/10')
            return (
              <tr key={s.id}>
                <td className={cx(cell, 'rounded-l-btn-sm')}>
                  <button
                    type="button"
                    aria-label={`${name} options`}
                    onClick={() => setOptionsFor(s)}
                    className={cx(
                      'num flex h-11 w-full items-center justify-center rounded-btn-sm text-[15px] font-extrabold active:bg-surface-2',
                      s.isWarmup ? 'text-flame' : 'text-fg',
                    )}
                  >
                    {label}
                  </button>
                </td>
                {!wide && (
                  <td className={cx(cell, 'pl-2')}>
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="num truncate text-[14px] font-semibold text-muted">
                        {prev ? formatSet(timed ? null : prev.kg, prev.reps, unit, counts) : '—'}
                      </span>
                      {pr && (
                        <span
                          className="rounded-full bg-flame px-1.5 py-px text-[10px] font-extrabold uppercase tracking-[0.06em] text-on-accent"
                          title={pr.includes('e1rm') ? 'Best estimated 1RM ever' : 'Heaviest for these reps'}
                        >
                          PR<span className="sr-only">: personal record</span>
                        </span>
                      )}
                    </span>
                  </td>
                )}
                {!timed && (
                  <td className={cx(cell, 'px-0.5')}>
                    <SetValueInput
                      label={`${name} weight (${typedUnit})`}
                      value={s.kg}
                      decimals
                      done={s.done}
                      placeholder="0"
                      format={(kg) => formatWeightValue(kg, unit)}
                      onValue={(v) => void updateSet(s.id, { kg: v === null ? null : weightToKg(v, unit) })}
                    />
                  </td>
                )}
                <td className={cx(cell, 'px-0.5')}>
                  <SetValueInput
                    ref={(el) => {
                      if (el) repsRefs.current.set(s.id, el)
                      else repsRefs.current.delete(s.id)
                    }}
                    label={`${name} ${counts}`}
                    value={s.reps}
                    decimals={false}
                    done={s.done}
                    placeholder={String(target.repMin)}
                    format={String}
                    onValue={(v) => {
                      if (v !== null) setNeedsReps(null)
                      void updateSet(s.id, { reps: v })
                    }}
                  />
                </td>
                {asks.distance && (
                  <td className={cx(cell, 'px-0.5')}>
                    <SetValueInput
                      label={`${name} distance (${distanceUnit(lengthUnit)})`}
                      value={s.km ?? null}
                      decimals
                      done={s.done}
                      placeholder="–"
                      format={(km) => String(distanceFromKm(km, lengthUnit))}
                      onValue={(v) => void updateSet(s.id, { km: v ? distanceToKm(v, lengthUnit) : undefined })}
                    />
                  </td>
                )}
                {asks.incline && (
                  <td className={cx(cell, 'px-0.5')}>
                    <SetValueInput
                      label={`${name} incline (%)`}
                      value={s.incline ?? null}
                      decimals
                      done={s.done}
                      placeholder="–"
                      format={String}
                      onValue={(v) => void updateSet(s.id, { incline: v || undefined })}
                    />
                  </td>
                )}
                <td className={cx(cell, 'rounded-r-btn-sm pl-1')}>
                  <button
                    type="button"
                    aria-label={`${name} done`}
                    aria-pressed={s.done}
                    onClick={() => void toggle(s)}
                    className={cx(
                      'flex h-11 w-11 items-center justify-center rounded-btn-sm border transition-[background-color,border-color,transform] duration-200 ease-liquid active:scale-90',
                      s.done ? 'border-accent bg-accent text-on-accent' : 'border-border bg-surface-2 text-faint active:bg-border',
                    )}
                  >
                    <Check size={20} strokeWidth={3} className={cx('transition-transform duration-300 ease-spring', !s.done && 'scale-75')} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {needsReps && (
        <p role="alert" className="mt-1 text-[13px] font-semibold text-danger">
          Enter {counts === 'reps' ? 'reps' : `the ${counts}`} before ticking the set.
        </p>
      )}

      {notesOpen && <ExerciseNotes workoutId={workoutId} exerciseId={exercise.id} note={note} previous={previousNote} onAutoSaved={onNoteAutoSaved} flushRef={flushNote} />}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Button variant="surface" size="sm" className="px-3" icon={<Plus size={16} aria-hidden="true" />} onClick={() => void addSet(workoutId, exercise.id)}>
          Add set
        </Button>
        <Button
          variant={notesOpen ? 'surface' : 'ghost'}
          size="sm"
          className="px-3"
          aria-expanded={notesOpen}
          aria-label={previousNote && !notesOpen ? 'Notes (you left a note last time)' : undefined}
          icon={<NotebookPen size={16} aria-hidden="true" />}
          onClick={() => setNotesOpen((o) => !o)}
        >
          Notes
          {previousNote && !notesOpen && <span className="ml-0.5 h-2 w-2 rounded-full bg-accent" aria-hidden="true" />}
        </Button>
        {!allDone && onLater && (
          <Button variant="ghost" size="sm" className="ml-auto px-2" aria-label={`Do ${exercise.name} later`} onClick={onLater}>
            Do later
          </Button>
        )}
        {allDone && onNext && (
          <Button size="sm" className="ml-auto" onClick={onNext}>
            Next
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        )}
      </div>

      <BottomSheet open={optionsFor !== null} onClose={() => setOptionsFor(null)} title={optionsFor ? `Set ${labels.get(optionsFor.id) ?? ''}` : ''}>
        {optionsFor && (
          <div className="flex flex-col gap-3 p-4">
            <Button
              variant="surface"
              block
              onClick={() => {
                void updateSet(optionsFor.id, { isWarmup: !optionsFor.isWarmup })
                setOptionsFor(null)
              }}
            >
              {optionsFor.isWarmup ? 'Mark as working set' : 'Mark as warm-up'}
            </Button>
            <Button
              variant="danger"
              block
              icon={<Trash size={18} aria-hidden="true" />}
              onClick={() => {
                void deleteSet(optionsFor.id)
                setOptionsFor(null)
              }}
            >
              Delete set
            </Button>
          </div>
        )}
      </BottomSheet>
    </section>
  )
}

/** Today's suggestion with its reason, and a button to switch between it and last time's numbers. */
function SuggestionPanel({
  workoutId,
  exerciseId,
  sets,
  previous,
  suggestion,
}: {
  workoutId: string
  exerciseId: string
  sets: WorkoutSet[]
  previous: WorkoutSet[]
  suggestion: Suggestion
}) {
  const working = sets.filter((s) => !s.isWarmup)
  if (working.every((s) => s.done)) return null
  const last = loggedSets(previous)
  const filledWith = (numbers: LoggedSet[]) =>
    working.every((s, i) => {
      const n = numbers[i] ?? numbers[numbers.length - 1]
      return s.done || (n !== undefined && s.reps === n.reps && s.kg !== null && Math.abs(s.kg - n.kg) < 0.01)
    })
  const using = filledWith(suggestion.sets)
  return (
    <div className="mt-3 rounded-btn-sm border border-accent/40 bg-accent/10 p-3">
      <p className="flex items-center gap-2 text-[15px] font-bold">
        <TrendingUp size={18} className="shrink-0 text-accent" aria-hidden="true" />
        <span>
          <span className="sr-only">Suggested today: </span>
          {suggestion.title}
        </span>
      </p>
      <p className="mt-1 text-[13px] font-medium text-muted">{suggestion.reason}</p>
      {!(using && filledWith(last)) && (
        <Button variant="surface" size="sm" className="mt-2" onClick={() => void fillSets(workoutId, exerciseId, using ? last : suggestion.sets)}>
          {using ? 'Use last time’s numbers' : 'Use suggestion'}
        </Button>
      )}
    </div>
  )
}

const savedTime = (at: number) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

/**
 * This session's note for the exercise, with last time's note above it. Saved with the Save button; as a safety net
 * an unsaved note is also saved when you leave the exercise, close notes or the app goes to the background
 * (`onAutoSaved` tells the screen so it can say so).
 */
function ExerciseNotes({
  workoutId,
  exerciseId,
  note,
  previous,
  onAutoSaved,
  flushRef,
}: {
  workoutId: string
  exerciseId: string
  note: string
  previous: PreviousNote | null
  onAutoSaved?: () => void
  /** Lets the card save an unsaved note before it moves to another version of the exercise. */
  flushRef: MutableRefObject<(() => Promise<void>) | null>
}) {
  const [text, setText] = useState(note)
  const [saved, setSaved] = useState(note)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const dirty = text.trim() !== saved.trim()

  const latest = useRef({ text, saved })
  latest.current = { text, saved }

  const save = async () => {
    setSaving(true)
    try {
      await setExerciseNote(workoutId, exerciseId, text.trim())
      setSaved(text.trim())
      setText(text.trim())
      setSavedAt(Date.now())
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    flushRef.current = async () => {
      const { text: t, saved: s } = latest.current
      if (t.trim() === s.trim()) return
      latest.current = { text: t, saved: t }
      await setExerciseNote(workoutId, exerciseId, t.trim())
    }
    return () => {
      flushRef.current = null
    }
  }, [workoutId, exerciseId, flushRef])

  // Safety net: never lose a note that wasn't saved with the button.
  useEffect(() => {
    const flush = () => {
      const { text: t, saved: s } = latest.current
      if (t.trim() === s.trim()) return false
      void setExerciseNote(workoutId, exerciseId, t.trim())
      latest.current = { text: t, saved: t }
      return true
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden' && flush()) setSaved(latest.current.text)
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      if (flush()) onAutoSaved?.()
    }
  }, [workoutId, exerciseId, onAutoSaved])

  return (
    <div className="mt-3 flex flex-col gap-2">
      {previous && (
        <div className="rounded-btn-sm border border-border bg-surface-2 p-3">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted">
            Last time · {formatShortDate(fromISODate(previous.date))} · {previous.workoutName}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-[14px]">{previous.note}</p>
          {text.trim() !== previous.note && (
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2 mt-1"
              icon={<CopyPlus size={16} aria-hidden="true" />}
              onClick={() => setText((t) => (t.trim() ? `${t.trim()}\n${previous.note}` : previous.note))}
            >
              Use again
            </Button>
          )}
        </div>
      )}
      <label className="block">
        <span className="sr-only">Notes for this exercise today</span>
        <textarea
          className="input h-20 resize-none py-2 text-[15px] font-medium"
          placeholder={previous ? 'Today’s note…' : 'Seat height, grip, how it felt…'}
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="flex items-center justify-between gap-3">
        <p role="status" className={cx('flex items-center gap-1 text-[13px] font-bold', dirty ? 'text-flame' : 'text-faint')}>
          {dirty ? (
            'Not saved yet'
          ) : savedAt ? (
            <>
              <Check size={14} aria-hidden="true" /> Saved {savedTime(savedAt)}
            </>
          ) : saved ? (
            <>
              <Check size={14} aria-hidden="true" /> Saved
            </>
          ) : null}
        </p>
        <Button size="sm" variant={dirty ? 'accent' : 'surface'} disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save note'}
        </Button>
      </div>
    </div>
  )
}
