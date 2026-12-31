import { ArrowDown, ArrowUp, Check, ChevronLeft, Plus, RotateCcw, Sparkles, Trash } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, ButtonLink, IconButton } from '../../components/Button'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Select } from '../../components/Select'
import { ScreenSkeleton } from '../../components/Skeleton'
import { db } from '../../db/db'
import { SPLIT_TEMPLATES, type SplitTemplate } from '../../db/seed/splitTemplates'
import { hideTemplate, restoreTemplates, saveSplit } from '../../db/splits'
import type { Exercise, Split, SplitDay } from '../../db/types'
import { startingTarget } from '../../db/workouts'
import { useActiveSplit, useExerciseMap, useSettings, type ActiveSplit } from '../../hooks/useAppData'
import { uid } from '../../lib/id'
import { WEEK_ORDER, WEEKDAY_SHORT } from '../../lib/date'
import { ExercisePickerSheet } from '../exercises/ExercisePickerSheet'
import { DeletePlan } from './DeletePlan'
import { ExercisePlanList } from './ExercisePlanList'
import { LinedUpActions, NextPlans, PlanLength } from './PlanLength'
import { PlanSheet } from './PlanSheet'
import { usePlanLine } from './usePlanLine'

const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

/** A plan lined up after the current one, for `?plan=`: `undefined` while loading, `null` if it isn't in line. */
function useLinedUpPlan(id: string | null): ActiveSplit | null | undefined {
  return useLiveQuery(async () => {
    if (!id || !(await db.settings.get('app'))?.plans.queue.includes(id)) return null
    const split = await db.splits.get(id)
    return split ? { split, days: await db.splitDays.where('splitId').equals(id).sortBy('order') } : null
  }, [id])
}

/** Edits the current plan, or with `?plan=` one lined up after it. */
export default function SplitEditorScreen() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const active = useActiveSplit()
  const linedUp = useLinedUpPlan(params.get('plan'))
  const exercises = useExerciseMap()

  if (active === undefined || linedUp === undefined || !exercises) return <ScreenSkeleton />
  const plan = linedUp ?? active

  return (
    <div className="flex flex-col gap-5">
      <header className="-mx-2 flex items-center gap-1">
        <IconButton label="Back" variant="ghost" onClick={() => navigate(-1)}>
          <ChevronLeft size={24} aria-hidden="true" />
        </IconButton>
        <div className="min-w-0">
          <p className="eyebrow">{linedUp ? `After ${active?.split.name ?? 'this plan'}` : 'Training plan'}</p>
          <h1 className="h-display text-[34px]">{plan ? 'Edit plan' : 'Set up plan'}</h1>
        </div>
      </header>
      {plan ? <Editor key={plan.split.id} plan={plan} linedUp={linedUp !== null} exercises={exercises} /> : <TemplatePicker />}
    </div>
  )
}

/** Debounced autosave; flushes pending changes when the screen closes. */
function useAutoSave<T>(value: T, save: (v: T) => Promise<void>, delay = 500) {
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const saved = useRef(value)
  const latest = useRef(value)
  latest.current = value

  useEffect(() => {
    if (value === saved.current) return
    setStatus('saving')
    const t = window.setTimeout(() => {
      saved.current = value
      void save(value).then(() => setStatus('saved'))
    }, delay)
    return () => window.clearTimeout(t)
  }, [value, save, delay])

  useEffect(
    () => () => {
      if (latest.current !== saved.current) void save(latest.current)
    },
    [save],
  )
  return status
}

const persist = ({ split, days }: { split: Split; days: SplitDay[] }) => saveSplit(split, days)

function Editor({ plan, linedUp, exercises }: { plan: ActiveSplit; linedUp: boolean; exercises: Map<string, Exercise> }) {
  // Edited here and saved as you go. The rotation count isn't: it's read from `plan`, which stays up to date.
  const [split, setSplit] = useState<Split>(plan.split)
  const [days, setDays] = useState<SplitDay[]>(plan.days)
  const line = usePlanLine()
  const [pickerFor, setPickerFor] = useState<string | null>(null)
  const value = useMemo(() => ({ split, days }), [split, days])
  const status = useAutoSave(value, persist)

  const updateDay = (id: string, patch: Partial<SplitDay>) =>
    setDays((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)))

  const removeDay = (day: SplitDay) => {
    if (!window.confirm(`Delete ${day.name}? Past workouts are kept.`)) return
    setDays((ds) => ds.filter((d) => d.id !== day.id))
    setSplit((s) => ({ ...s, schedule: s.schedule.map((id) => (id === day.id ? null : id)) }))
  }

  const addDay = () => {
    const letter = String.fromCharCode(65 + (days.length % 26))
    setDays((ds) => [...ds, { id: uid(), splitId: split.id, name: `Day ${letter}`, order: ds.length, exercises: [] }])
  }

  const moveDay = (i: number, by: -1 | 1) =>
    setDays((ds) => {
      const next = [...ds]
      ;[next[i], next[i + by]] = [next[i + by]!, next[i]!]
      return next
    })

  const rotation = split.mode === 'rotation'
  const current = { ...plan.split, name: split.name, mode: split.mode }
  const pickerDay = days.find((d) => d.id === pickerFor)

  return (
    <>
      <p role="status" className="-mt-3 flex h-5 items-center gap-1 text-[13px] font-bold text-faint">
        {status === 'saving' && 'Saving…'}
        {status === 'saved' && (
          <>
            <Check size={14} aria-hidden="true" /> Saved
          </>
        )}
      </p>

      <Field label="Split name">
        {(p) => (
          <input
            {...p}
            className="input"
            maxLength={40}
            value={split.name}
            onChange={(e) => setSplit((s) => ({ ...s, name: e.target.value }))}
          />
        )}
      </Field>

      {linedUp && <LinedUpActions split={current} />}

      {!linedUp && (
        <section className="card flex flex-col gap-3 p-4" aria-labelledby="mode-h">
          <h2 id="mode-h" className="h-display text-[24px]">
            Plan by
          </h2>
          <Segmented
            legend="Plan by"
            hideLegend
            options={[
              { value: 'week', label: 'Weekdays' },
              { value: 'rotation', label: 'Rotation' },
            ]}
            value={rotation ? 'rotation' : 'week'}
            onChange={(mode) => setSplit((s) => ({ ...s, mode }))}
          />
          <p className="text-[13px] text-muted">
            {rotation
              ? 'Do your days in order whenever you train. Miss a day and the same day waits for you. To do another one first, tap Change on Today.'
              : 'Each weekday has a set day or rest. Switching to Rotation keeps this week for later.'}
          </p>
        </section>
      )}

      {rotation && <PlanLength split={current} />}

      {!linedUp && line && <NextPlans current={current} line={line} />}

      {rotation ? (
        <section className="card flex flex-col gap-1 p-4" aria-labelledby="order-h">
          <h2 id="order-h" className="h-display text-[24px]">
            Order
          </h2>
          <ol className="flex flex-col divide-y divide-divider">
            {days.map((d, i) => (
              <li key={d.id} className="flex min-h-[52px] items-center gap-3">
                <span className="num w-6 text-center text-[15px] font-extrabold text-faint">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{d.name || 'Untitled'}</span>
                <IconButton label={`Move ${d.name} earlier`} variant="ghost" disabled={i === 0} onClick={() => moveDay(i, -1)}>
                  <ArrowUp size={18} aria-hidden="true" />
                </IconButton>
                <IconButton label={`Move ${d.name} later`} variant="ghost" disabled={i === days.length - 1} onClick={() => moveDay(i, 1)}>
                  <ArrowDown size={18} aria-hidden="true" />
                </IconButton>
              </li>
            ))}
          </ol>
          <p className="text-[13px] text-muted">After the last day it starts again from the top.</p>
        </section>
      ) : (
        <WeekSchedule
          schedule={split.schedule}
          days={days}
          onChange={(dow, id) => setSplit((s) => ({ ...s, schedule: s.schedule.map((v, i) => (i === dow ? id : v)) }))}
        />
      )}

      <section aria-labelledby="days-h" className="flex flex-col gap-4">
        <h2 id="days-h" className="h-display text-[24px]">
          Days
        </h2>
        {days.map((day) => (
          <article key={day.id} className="card flex flex-col gap-3 p-4" aria-label={day.name}>
            <div className="flex items-end gap-2">
              <Field label="Day name" className="min-w-0 flex-1">
                {(p) => (
                  <input
                    {...p}
                    className="input"
                    maxLength={24}
                    value={day.name}
                    onChange={(e) => updateDay(day.id, { name: e.target.value })}
                  />
                )}
              </Field>
              <IconButton label={`Delete ${day.name}`} variant="danger" onClick={() => removeDay(day)} className="mb-0.5">
                <Trash size={18} aria-hidden="true" />
              </IconButton>
            </div>

            <ExercisePlanList items={day.exercises} exercises={exercises} onChange={(list) => updateDay(day.id, { exercises: list })} />
            <Button variant="surface" size="sm" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setPickerFor(day.id)}>
              Add exercises
            </Button>
          </article>
        ))}
        <Button variant="surface" block icon={<Plus size={18} aria-hidden="true" />} onClick={addDay}>
          Add day
        </Button>
      </section>

      {!linedUp && <OtherPlans active={plan} />}

      {!linedUp && line && <DeletePlan name={split.name} next={line.queue[0]?.split.name ?? null} />}

      <ExercisePickerSheet
        open={pickerDay !== undefined}
        title={`Add to ${pickerDay?.name ?? ''}`}
        onClose={() => setPickerFor(null)}
        disabledIds={new Set(pickerDay?.exercises.map((e) => e.exerciseId))}
        multiple
        onPickMany={(ids) => {
          if (pickerDay) {
            updateDay(pickerDay.id, { exercises: [...pickerDay.exercises, ...ids.map((exerciseId) => ({ exerciseId, ...startingTarget(exercises.get(exerciseId)) }))] })
          }
          setPickerFor(null)
        }}
      />
    </>
  )
}

function WeekSchedule({
  schedule,
  days,
  onChange,
}: {
  schedule: (string | null)[]
  days: SplitDay[]
  onChange: (dow: number, dayId: string | null) => void
}) {
  return (
    <section className="card flex flex-col gap-2 p-4" aria-labelledby="week-h">
      <h2 id="week-h" className="h-display text-[24px]">
        Week
      </h2>
      {WEEK_ORDER.map((dow) => (
        <label key={dow} className="flex items-center gap-3">
          <span className="w-12 shrink-0 text-[14px] font-extrabold uppercase text-muted" aria-hidden="true">
            {WEEKDAY_SHORT[dow]}
          </span>
          <span className="sr-only">{WEEKDAY_LONG[dow]}</span>
          <div className="min-w-0 flex-1">
            <Select value={schedule[dow] ?? ''} onChange={(e) => onChange(dow, e.target.value || null)}>
              <option value="">Rest</option>
              {days.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
        </label>
      ))}
    </section>
  )
}

/** Edit plan: another plan instead of this one, or after it. */
function OtherPlans({ active }: { active: ActiveSplit }) {
  const ref = useRef<HTMLElement>(null)
  const { hash } = useLocation()
  const listed = useSettings() !== undefined
  // "Choose next plan" links straight here, once the list has its full height.
  useEffect(() => {
    if (listed && hash === '#other-plans') ref.current?.scrollIntoView({ block: 'start' })
  }, [hash, listed])
  return (
    <>
      <section ref={ref} aria-labelledby="tpl-h" className="card flex scroll-mt-4 flex-col gap-3 p-4">
        <h2 id="tpl-h" className="h-display text-[24px]">
          Other plans
        </h2>
        <p className="text-[13px] text-muted">Use one instead of this plan, or after it. Your workout history is kept.</p>
        <TemplateButtons active={active} />
      </section>
      <ImportLink />
    </>
  )
}

function TemplateButtons({ active }: { active: ActiveSplit | null }) {
  const [choice, setChoice] = useState<SplitTemplate | 'blank' | null>(null)
  const settings = useSettings()
  if (!settings) return null
  const shown = SPLIT_TEMPLATES.filter((t) => !settings.hiddenTemplates.includes(t.id))
  const deleted = SPLIT_TEMPLATES.length - shown.length

  const remove = (t: SplitTemplate) => {
    if (window.confirm(`Delete “${t.name}” from this list? You can restore it later.`)) void hideTemplate(t.id)
  }

  return (
    <div className="flex flex-col gap-2">
      {shown.map((t) => (
        <div key={t.id} className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setChoice(t)}
            className="flex min-h-[56px] min-w-0 flex-1 items-center justify-between gap-3 rounded-btn border border-border bg-surface-2 px-4 py-2 text-left active:bg-border"
          >
            <span>
              <span className="block text-[15px] font-extrabold">{t.name}</span>
              <span className="block text-[13px] font-semibold text-muted">{t.blurb}</span>
            </span>
            <Plus size={18} aria-hidden="true" className="shrink-0 text-faint" />
          </button>
          <IconButton label={`Delete ${t.name}`} variant="danger" onClick={() => remove(t)}>
            <Trash size={18} aria-hidden="true" />
          </IconButton>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setChoice('blank')}
        className="flex min-h-[56px] items-center justify-between gap-3 rounded-btn border border-dashed border-border px-4 py-2 text-left active:bg-surface-2"
      >
        <span>
          <span className="block text-[15px] font-extrabold">Blank split</span>
          <span className="block text-[13px] font-semibold text-muted">Build every day yourself</span>
        </span>
        <Plus size={18} aria-hidden="true" className="shrink-0 text-faint" />
      </button>
      {deleted > 0 && (
        <Button variant="ghost" size="sm" block icon={<RotateCcw size={16} aria-hidden="true" />} onClick={() => void restoreTemplates()}>
          Restore {deleted} deleted {deleted === 1 ? 'plan' : 'plans'}
        </Button>
      )}
      <PlanSheet choice={choice} active={active} onClose={() => setChoice(null)} />
    </div>
  )
}

function TemplatePicker() {
  return (
    <section className="flex flex-col gap-3" aria-label="Choose a starting point">
      <p className="text-[15px] text-muted">Start from a template, then tweak days, exercises, sets and reps.</p>
      <TemplateButtons active={null} />
      <ImportLink />
    </section>
  )
}

function ImportLink() {
  return (
    <ButtonLink to="/train/import" variant="surface" block icon={<Sparkles size={18} aria-hidden="true" />}>
      Import a routine designed with AI
    </ButtonLink>
  )
}
