import { CircleAlert, ClipboardPaste, Copy, Sparkles, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../../components/Button'
import { ScreenSkeleton } from '../../../components/Skeleton'
import { applyAiTargets } from '../../../db/actions'
import type { MacroTargets } from '../../../db/types'
import { useProfile, useSettings, useTargets } from '../../../hooks/useAppData'
import { bmrMifflinStJeor, kcalFromMacros, tdee } from '../../../lib/calc/targets'
import { DEFAULT_NUTRIENT_TRACKING, formatNutrient, NUTRIENT_INFO, nutrientTargets, type NutrientKey } from '../../../lib/nutrients'
import { buildTargetsPrompt, parseTargetsImport, type ImportedTargets } from '../../../lib/targetsImport'
import { isNativeApp } from '../../../native/platform'
import { MePage } from '../MePage'

const MACRO_ROWS: { key: keyof MacroTargets; label: string; unit: string }[] = [
  { key: 'kcal', label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
]

const fmt = (v: number) => Math.round(v).toLocaleString('en-IN')

/** Set daily targets from an AI chat: copy a prompt with the profile filled in, paste the reply, compare, apply. */
export default function AiTargetsPage() {
  const navigate = useNavigate()
  const profile = useProfile()
  const settings = useSettings()
  const targets = useTargets()

  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null)
  const [reply, setReply] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [result, setResult] = useState<ImportedTargets | null>(null)
  const [pasteHint, setPasteHint] = useState(false)
  const [saving, setSaving] = useState(false)

  const tracking = settings?.nutrientTracking ?? DEFAULT_NUTRIENT_TRACKING
  const currentNutrients = useMemo(() => (profile ? nutrientTargets(tracking, profile.sex) : null), [tracking, profile])
  const prompt = useMemo(() => {
    if (!profile || !targets || !currentNutrients) return ''
    return buildTargetsPrompt({
      ...profile,
      current: targets.targets,
      maintenanceKcal: tdee(bmrMifflinStJeor(profile), profile.activity),
      tracked: tracking.tracked,
      nutrientTargets: currentNutrients,
    })
  }, [profile, targets, currentNutrients, tracking.tracked])

  if (!profile || !settings || !targets || !currentNutrients) return <ScreenSkeleton />

  const native = isNativeApp()

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied('ok')
    } catch {
      setCopied('failed')
    }
  }

  const check = (text = reply) => {
    const r = parseTargetsImport(text, profile, tracking.tracked)
    if (r.ok) {
      setErrors([])
      setResult(r.value)
    } else {
      setErrors(r.errors)
      setResult(null)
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

  const apply = async () => {
    if (!result) return
    setSaving(true)
    try {
      await applyAiTargets(result)
      navigate('/me/targets', { replace: true })
    } finally {
      setSaving(false)
    }
  }

  const changedNutrients = result ? (Object.keys(result.nutrients) as NutrientKey[]) : []

  return (
    <MePage title="Set targets with AI" eyebrow="Targets" home="/me/targets">
      <section className="card flex flex-col gap-3 p-4" aria-labelledby="at-1">
        <h2 id="at-1" className="h-display flex items-center gap-2 text-[24px]">
          <Sparkles size={20} className="text-accent" aria-hidden="true" /> 1. Ask an AI
        </h2>
        <p className="text-[14px] text-muted">
          The prompt already has your profile and current targets. Paste it into any AI chat (ChatGPT, Gemini, Claude…), fill in the “About me”
          lines (goal, training, diet, health) and send it.
        </p>
        <Button icon={<Copy size={18} aria-hidden="true" />} onClick={() => void copyPrompt()}>
          {copied === 'ok' ? 'Copied! Paste it into your AI chat' : 'Copy AI prompt'}
        </Button>
        {copied === 'failed' && <p className="text-[13px] text-flame">Couldn’t copy automatically. Select the prompt below and copy it.</p>}
        <details className="rounded-btn-sm border border-border bg-surface-2">
          <summary className="min-h-touch cursor-pointer px-3 py-2.5 text-[14px] font-bold">Show the prompt</summary>
          <textarea readOnly value={prompt} className="input h-64 rounded-none border-0 border-t border-border font-mono text-[12px]" aria-label="AI prompt" />
        </details>
        <p className="text-[12px] text-faint">It includes your age, sex, height and weight. The app sends nothing: you copy and paste it yourself.</p>
      </section>

      <section className="card flex flex-col gap-3 p-4" aria-labelledby="at-2">
        <h2 id="at-2" className="h-display text-[24px]">
          2. Paste the reply
        </h2>
        <textarea
          value={reply}
          onChange={(e) => {
            setReply(e.target.value)
            setPasteHint(false)
          }}
          placeholder={native ? 'Long-press here and tap Paste' : 'Paste the AI’s whole reply here'}
          className="input h-36 text-[13px]"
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
              <CircleAlert size={16} aria-hidden="true" /> Can’t use these targets
            </p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px]">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {result && (
        <section className="card flex flex-col gap-3 p-4" aria-labelledby="at-3">
          <h2 id="at-3" className="h-display text-[24px]">
            3. Compare and apply
          </h2>
          {result.reason && <p className="text-[14px] text-muted">“{result.reason}”</p>}

          {result.warnings.length > 0 && (
            <div role="alert" className="flex flex-col gap-1.5 rounded-btn-sm border border-flame/50 bg-flame/10 p-3">
              <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-flame">
                <TriangleAlert size={16} aria-hidden="true" /> Check before applying
              </p>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px]">
                {result.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-faint">
                <th scope="col" className="py-1 text-left font-extrabold">
                  Daily
                </th>
                <th scope="col" className="py-1 text-right font-extrabold">
                  Now
                </th>
                <th scope="col" className="py-1 text-right font-extrabold text-accent">
                  AI
                </th>
              </tr>
            </thead>
            <tbody className="num divide-y divide-divider">
              {MACRO_ROWS.map((row) => {
                const now = targets.targets[row.key]
                const next = result.targets[row.key]
                return (
                  <CompareRow key={row.key} label={row.label} now={`${fmt(now)} ${row.unit}`} next={`${fmt(next)} ${row.unit}`} diff={next - now} unit={row.unit} />
                )
              })}
              {changedNutrients.map((k) => {
                const now = currentNutrients[k]
                const next = result.nutrients[k]!
                return (
                  <CompareRow
                    key={k}
                    label={`${NUTRIENT_INFO[k].label}${NUTRIENT_INFO[k].goal === 'atMost' ? ' (limit)' : ''}`}
                    now={formatNutrient(k, now)}
                    next={formatNutrient(k, next)}
                    diff={next - now}
                    unit={NUTRIENT_INFO[k].unit}
                  />
                )
              })}
            </tbody>
          </table>
          <p className="num text-[12px] text-faint">
            AI macros add up to {fmt(kcalFromMacros(result.targets))} kcal.
          </p>
          {result.notes.map((n) => (
            <p key={n} className="text-[12px] text-faint">
              {n}
            </p>
          ))}

          <Button block disabled={saving} icon={<Sparkles size={18} aria-hidden="true" />} onClick={() => void apply()}>
            Use these targets
          </Button>
          <p className="text-[12px] text-faint">
            You can edit them or go back to calculated targets any time in Targets. These are estimates, not medical advice: follow your doctor if
            you have a health condition.
          </p>
        </section>
      )}
    </MePage>
  )
}

function CompareRow({ label, now, next, diff, unit }: { label: string; now: string; next: string; diff: number; unit: string }) {
  const rounded = Math.round(diff * 10) / 10
  return (
    <tr>
      <th scope="row" className="py-2 text-left font-bold">
        {label}
      </th>
      <td className="py-2 text-right text-muted">{now}</td>
      <td className="py-2 text-right font-extrabold">
        {next}
        {rounded !== 0 && (
          <span className="block text-[11px] font-semibold text-faint">
            {rounded > 0 ? '+' : '−'}
            {Math.abs(rounded).toLocaleString('en-IN')} {unit}
          </span>
        )}
      </td>
    </tr>
  )
}
