import { CircleAlert, CircleCheck, ChevronLeft, ClipboardPaste, Copy, Replace, Sparkles, SquarePlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, IconButton } from '../../components/Button'
import { Chip } from '../../components/Chip'
import { Select } from '../../components/Select'
import { ScreenSkeleton } from '../../components/Skeleton'
import { importPlan, type ResolvedExercise, type ResolvedPlan } from '../../db/routineImport'
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '../../db/seed/exercises'
import type { Equipment, Muscle } from '../../db/types'
import { useActiveSplit, useExerciseMap } from '../../hooks/useAppData'
import { WEEK_ORDER, WEEKDAY_SHORT } from '../../lib/date'
import { buildImportPrompt, parseRoutineImport, type ImportedExercise, type ImportedPlan } from '../../lib/routineImport'
import { isNativeApp } from '../../native/platform'
import { ExercisePickerSheet } from '../exercises/ExercisePickerSheet'
import { AfterCurrentPlan, RotationCount } from './RotationCount'

/** How an exercise that isn't in the library gets resolved: added as a custom exercise, or swapped. */
type Fix = { kind: 'create'; muscle: Muscle | ''; equipment: Equipment | '' } | { kind: 'swap'; exerciseId: string }

const keyOf = (ri: number, ei: number) => `${ri}:${ei}`

/** Import a training plan designed with an AI chat: copy the prompt, paste the reply, check, import. */
export default function RoutineImportScreen() {
  const navigate = useNavigate()
  const exerciseMap = useExerciseMap()
  const active = useActiveSplit()
  const library = useMemo(() => (exerciseMap ? [...exerciseMap.values()] : null), [exerciseMap])
  const prompt = useMemo(() => (library ? buildImportPrompt(library) : ''), [library])

  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null)
  const [reply, setReply] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [plan, setPlan] = useState<ImportedPlan | null>(null)
  const [rotations, setRotations] = useState<number | null>(null)
  const [fixes, setFixes] = useState<Record<string, Fix>>({})
  const [swapFor, setSwapFor] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [pasteHint, setPasteHint] = useState(false)

  if (!library || !exerciseMap || active === undefined) return <ScreenSkeleton />

  const native = isNativeApp()

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied('ok')
    } catch {
      setCopied('failed')
    }
  }

  const pasteReply = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text) {
        setReply(text)
        check(text)
      } else setPasteHint(true)
    } catch {
      setPasteHint(true)
    }
  }

  const check = (text = reply) => {
    const r = parseRoutineImport(text, library)
    if (!r.ok) {
      setErrors(r.errors)
      setPlan(null)
      return
    }
    setErrors([])
    setPlan(r.plan)
    setRotations(r.plan.rotations)
    const initial: Record<string, Fix> = {}
    r.plan.routines.forEach((rt, ri) =>
      rt.exercises.forEach((e, ei) => {
        if (!e.match) initial[keyOf(ri, ei)] = { kind: 'create', muscle: e.suggested.muscle ?? '', equipment: e.suggested.equipment ?? '' }
      }),
    )
    setFixes(initial)
  }

  const unresolved = Object.values(fixes).filter((f) => f.kind === 'create' && (!f.muscle || !f.equipment)).length

  const resolved = (): ResolvedPlan | null => {
    if (!plan || unresolved) return null
    return {
      name: plan.name,
      mode: plan.mode,
      rotations: plan.mode === 'rotation' ? rotations : null,
      routines: plan.routines.map((r, ri) => ({
        name: r.name,
        weekdays: r.weekdays,
        exercises: r.exercises.map((e, ei): ResolvedExercise => {
          const reps = { sets: e.sets, repMin: e.repMin, repMax: e.repMax }
          if (e.match) return { ...reps, exerciseId: e.match.id }
          const fix = fixes[keyOf(ri, ei)]!
          if (fix.kind === 'swap') return { ...reps, exerciseId: fix.exerciseId }
          return { ...reps, create: { name: e.name, muscle: fix.muscle as Muscle, equipment: fix.equipment as Equipment, isCompound: e.suggested.isCompound } }
        }),
      })),
    }
  }

  const save = async (how: 'replace' | 'add' | 'next', currentRotations?: number) => {
    const p = resolved()
    if (!p) return
    if (how === 'replace' && active && !window.confirm(`Replace “${active.split.name}” with “${p.name}”? Your workout history is kept.`)) return
    setSaving(true)
    try {
      await importPlan(p, how, currentRotations)
      navigate('/train', { replace: true })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="-mx-2 flex items-center gap-1">
        <IconButton label="Back" variant="ghost" onClick={() => navigate(-1)}>
          <ChevronLeft size={24} aria-hidden="true" />
        </IconButton>
        <div className="min-w-0">
          <p className="eyebrow">Train</p>
          <h1 className="h-display text-[34px]">Import routine</h1>
        </div>
      </header>

      <section className="card flex flex-col gap-3 p-4" aria-labelledby="imp-1">
        <h2 id="imp-1" className="h-display flex items-center gap-2 text-[24px]">
          <Sparkles size={20} className="text-accent" aria-hidden="true" /> 1. Ask an AI
        </h2>
        <p className="text-[14px] text-muted">
          Copy this prompt into any AI chat (ChatGPT, Gemini, Claude…), fill in the “About me” part, and send it. It includes your exercise
          library and the exact format this app reads.
        </p>
        <Button icon={<Copy size={18} aria-hidden="true" />} onClick={() => void copyPrompt()}>
          {copied === 'ok' ? 'Copied! Paste it into your AI chat' : 'Copy AI prompt'}
        </Button>
        {copied === 'failed' && <p className="text-[13px] text-flame">Couldn’t copy automatically. Select the prompt below and copy it.</p>}
        <details className="rounded-btn-sm border border-border bg-surface-2">
          <summary className="min-h-touch cursor-pointer px-3 py-2.5 text-[14px] font-bold">Show the prompt</summary>
          <textarea readOnly value={prompt} className="input h-64 rounded-none border-0 border-t border-border font-mono text-[12px]" aria-label="AI prompt" />
        </details>
      </section>

      <section className="card flex flex-col gap-3 p-4" aria-labelledby="imp-2">
        <h2 id="imp-2" className="h-display text-[24px]">
          2. Paste the reply
        </h2>
        <p className="text-[14px] text-muted">Copy the AI’s whole answer (the explanation is fine, the app finds the plan in it) and paste it here.</p>
        <textarea
          value={reply}
          onChange={(e) => {
            setReply(e.target.value)
            setPasteHint(false)
          }}
          placeholder={native ? 'Long-press here and tap Paste' : 'Paste the AI’s reply here'}
          className="input h-40 text-[13px]"
          aria-label="AI reply"
        />
        {pasteHint && <p className="text-[13px] text-muted">Long-press the box above and tap Paste.</p>}
        {/* The Android WebView can't read the clipboard, so there the box's own long-press Paste is the way in. */}
        <div className={native ? 'grid' : 'grid grid-cols-2 gap-2'}>
          {!native && (
            <Button variant="surface" icon={<ClipboardPaste size={18} aria-hidden="true" />} onClick={() => void pasteReply()}>
              Paste
            </Button>
          )}
          <Button disabled={!reply.trim()} onClick={() => check()}>
            Check
          </Button>
        </div>
        {errors.length > 0 && (
          <div role="alert" className="flex flex-col gap-1.5 rounded-btn-sm border border-danger/50 bg-danger/10 p-3">
            <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-danger">
              <CircleAlert size={16} aria-hidden="true" /> Can’t import this yet
            </p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px]">
              {errors.slice(0, 12).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            <p className="text-[12px] text-muted">Tip: send these messages to the AI and ask it to fix the JSON.</p>
          </div>
        )}
      </section>

      {plan && (
        <section className="flex flex-col gap-3" aria-labelledby="imp-3">
          <div>
            <h2 id="imp-3" className="h-display text-[24px]">
              3. Check and import
            </h2>
            <p className="text-[14px] font-bold text-muted">
              {plan.name} · {plan.mode === 'rotation' ? 'rotation' : 'by weekday'} · {plan.routines.length} routines
            </p>
          </div>

          {plan.warnings.map((w) => (
            <p key={w} className="text-[13px] text-muted">
              {w}
            </p>
          ))}

          {plan.routines.map((r, ri) => (
            <article key={ri} className="card flex flex-col gap-2 p-4" aria-label={r.name}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="h-display text-[22px]">
                  {plan.mode === 'rotation' ? `${ri + 1}. ` : ''}
                  {r.name}
                </h3>
                {plan.mode === 'week' &&
                  WEEK_ORDER.filter((d) => r.weekdays.includes(d)).map((d) => (
                    <Chip key={d} className="h-6 px-2 text-[10px]">
                      {WEEKDAY_SHORT[d]}
                    </Chip>
                  ))}
              </div>
              <ul className="flex flex-col divide-y divide-divider">
                {r.exercises.map((e, ei) => (
                  <ExerciseRow
                    key={ei}
                    e={e}
                    fix={fixes[keyOf(ri, ei)]}
                    swapName={(id) => exerciseMap.get(id)?.name ?? '?'}
                    onFix={(f) => setFixes((all) => ({ ...all, [keyOf(ri, ei)]: f }))}
                    onSwap={() => setSwapFor(keyOf(ri, ei))}
                  />
                ))}
              </ul>
            </article>
          ))}

          {unresolved > 0 && (
            <p className="text-[13px] font-semibold text-flame">
              Choose a muscle and equipment for {unresolved} new {unresolved === 1 ? 'exercise' : 'exercises'}, or swap {unresolved === 1 ? 'it' : 'them'} for one from
              your library.
            </p>
          )}

          {plan.mode === 'rotation' && (
            <div className="card p-4">
              <RotationCount value={rotations} onChange={setRotations} />
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Button block disabled={saving || unresolved > 0} icon={<Replace size={18} aria-hidden="true" />} onClick={() => void save('replace')}>
              {active ? 'Replace my plan' : 'Use this plan'}
            </Button>
            {active && plan.mode === 'rotation' && (
              <AfterCurrentPlan active={active} disabled={saving || unresolved > 0} onLineUp={(first) => void save('next', first)} />
            )}
            {active && (
              <Button variant="surface" block disabled={saving || unresolved > 0} icon={<SquarePlus size={18} aria-hidden="true" />} onClick={() => void save('add')}>
                Add to my routines
              </Button>
            )}
            <p className="text-[12px] text-faint">
              Replace works like picking a template; your workout history is kept. After my current plan starts it by itself once that one is
              done. Add puts these routines after yours and keeps your plan type
              {active?.split.mode === 'rotation' ? '' : ' (weekdays given here replace whatever is on those days)'}.
            </p>
          </div>
        </section>
      )}

      <ExercisePickerSheet
        open={swapFor !== null}
        title="Swap for"
        onClose={() => setSwapFor(null)}
        onPick={(exerciseId) => {
          if (swapFor) setFixes((all) => ({ ...all, [swapFor]: { kind: 'swap', exerciseId } }))
          setSwapFor(null)
        }}
      />
    </div>
  )
}

function ExerciseRow({
  e,
  fix,
  swapName,
  onFix,
  onSwap,
}: {
  e: ImportedExercise
  fix: Fix | undefined
  swapName: (id: string) => string
  onFix: (f: Fix) => void
  onSwap: () => void
}) {
  const reps = e.repMin === e.repMax ? `${e.repMin}` : `${e.repMin}–${e.repMax}`
  const plan = `${e.sets} × ${reps}`
  if (e.match) {
    return (
      <li className="flex items-center gap-2 py-2">
        <CircleCheck size={16} className="shrink-0 text-accent" aria-label="In your library" />
        <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{e.match.name}</span>
        <span className="num shrink-0 text-[13px] font-semibold text-muted">{plan}</span>
      </li>
    )
  }
  return (
    <li className="flex flex-col gap-2 py-2">
      <div className="flex items-center gap-2">
        <CircleAlert size={16} className="shrink-0 text-flame" aria-label="Not in your library" />
        <span className="min-w-0 flex-1 truncate text-[14px] font-bold">
          {fix?.kind === 'swap' ? (
            <>
              {swapName(fix.exerciseId)} <span className="font-semibold text-faint">(instead of {e.name})</span>
            </>
          ) : (
            e.name
          )}
        </span>
        <span className="num shrink-0 text-[13px] font-semibold text-muted">{plan}</span>
      </div>
      {fix?.kind === 'swap' ? (
        <Button size="sm" variant="ghost" className="self-start" onClick={() => onFix({ kind: 'create', muscle: e.suggested.muscle ?? '', equipment: e.suggested.equipment ?? '' })}>
          Add “{e.name}” as new instead
        </Button>
      ) : (
        <>
          <p className="text-[12px] text-muted">Not in your library: it will be added as a custom exercise.</p>
          <div className="grid grid-cols-2 gap-2">
            <Select
              aria-label={`Muscle for ${e.name}`}
              value={fix?.kind === 'create' ? fix.muscle : ''}
              onChange={(ev) => onFix({ kind: 'create', muscle: ev.target.value as Muscle, equipment: fix?.kind === 'create' ? fix.equipment : '' })}
            >
              <option value="">Muscle…</option>
              {(Object.keys(MUSCLE_LABEL) as Muscle[]).map((m) => (
                <option key={m} value={m}>
                  {MUSCLE_LABEL[m]}
                </option>
              ))}
            </Select>
            <Select
              aria-label={`Equipment for ${e.name}`}
              value={fix?.kind === 'create' ? fix.equipment : ''}
              onChange={(ev) => onFix({ kind: 'create', muscle: fix?.kind === 'create' ? fix.muscle : '', equipment: ev.target.value as Equipment })}
            >
              <option value="">Equipment…</option>
              {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((q) => (
                <option key={q} value={q}>
                  {EQUIPMENT_LABEL[q]}
                </option>
              ))}
            </Select>
          </div>
          <Button size="sm" variant="ghost" className="self-start" onClick={onSwap}>
            Swap for a library exercise
          </Button>
        </>
      )}
    </li>
  )
}
