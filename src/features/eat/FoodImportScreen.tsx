import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, CircleAlert, ClipboardPaste, Copy, Download, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button, IconButton } from '../../components/Button'
import { Chip } from '../../components/Chip'
import { Segmented } from '../../components/Segmented'
import { Select } from '../../components/Select'
import { ScreenSkeleton } from '../../components/Skeleton'
import { Switch } from '../../components/Switch'
import { db } from '../../db/db'
import { importFoods, type FoodImportChoice } from '../../db/foodImport'
import type { Meal } from '../../db/types'
import { useSettings } from '../../hooks/useAppData'
import { parseMeal, useSelectedDate } from '../../hooks/useFoodData'
import { MEAL_LABEL, MEALS, mealForTime, scaleMacros } from '../../lib/calc/nutrition'
import { toISODate } from '../../lib/date'
import { buildFoodImportPrompt, parseFoodImport, type ImportedFood } from '../../lib/foodImport'
import { DEFAULT_NUTRIENT_TRACKING, formatNutrient, NUTRIENT_INFO, type NutrientKey } from '../../lib/nutrients'
import { isNativeApp } from '../../native/platform'

type Choice = Omit<FoodImportChoice, 'food'>

const r1 = (n: number) => Math.round(n * 10) / 10

/** Import food nutrition from an AI chat: copy the prompt, paste the reply, check each food, save and log. */
export default function FoodImportScreen() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [date] = useSelectedDate()
  const screenMeal = parseMeal(params.get('meal')) ?? mealForTime()
  const settings = useSettings()
  const library = useLiveQuery(() => db.foods.toArray())
  const tracked = (settings?.nutrientTracking ?? DEFAULT_NUTRIENT_TRACKING).tracked
  const prompt = useMemo(() => buildFoodImportPrompt(tracked), [tracked])

  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null)
  const [reply, setReply] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [foods, setFoods] = useState<ImportedFood[] | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [choices, setChoices] = useState<Choice[]>([])
  const [pasteHint, setPasteHint] = useState(false)
  const [saving, setSaving] = useState(false)

  if (!settings || !library) return <ScreenSkeleton />

  const native = isNativeApp()
  const back = () => navigate(`/eat/add?meal=${screenMeal}&d=${date}`)

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied('ok')
    } catch {
      setCopied('failed')
    }
  }

  const check = (text = reply) => {
    const r = parseFoodImport(text, library, tracked)
    if (!r.ok) {
      setErrors(r.errors)
      setFoods(null)
      return
    }
    setErrors([])
    setFoods(r.foods)
    setWarnings(r.warnings)
    setChoices(r.foods.map((f) => ({ save: f.match ? 'existing' : 'ai', logTo: f.eaten ? (f.eaten.meal ?? screenMeal) : null })))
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

  const setChoice = (i: number, patch: Partial<Choice>) => setChoices((all) => all.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const toSave = choices.filter((c) => c.save === 'ai').length
  const toLog = choices.filter((c) => c.logTo).length

  const save = async () => {
    if (!foods) return
    setSaving(true)
    try {
      const { saved, logged } = await importFoods(
        foods.map((food, i) => ({ food, ...choices[i]! })),
        date,
      )
      const message = [saved ? `Saved ${saved} ${saved === 1 ? 'food' : 'foods'}` : '', logged ? `logged ${logged}` : ''].filter(Boolean).join(', ')
      const toast = message ? message[0]!.toUpperCase() + message.slice(1) : 'Nothing to import'
      navigate(date === toISODate() ? '/eat' : `/eat?d=${date}`, { replace: true, state: { toast } })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b border-divider bg-bg">
        <div className="flex h-14 items-center gap-2 px-2">
          <IconButton label="Back to add food" variant="ghost" onClick={back}>
            <ChevronLeft size={24} aria-hidden="true" />
          </IconButton>
          <h1 className="h-display min-w-0 flex-1 truncate text-[24px]">Import with AI</h1>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-4 pb-10 pt-4">
        <section className="card flex flex-col gap-3 p-4" aria-labelledby="fi-1">
          <h2 id="fi-1" className="h-display flex items-center gap-2 text-[24px]">
            <Sparkles size={20} className="text-accent" aria-hidden="true" /> 1. Ask an AI
          </h2>
          <p className="text-[14px] text-muted">
            Copy this prompt into any AI chat (ChatGPT, Gemini, Claude…), describe your food in the “My food” part, and send it. It asks for
            calories and macros{tracked.length ? ` plus ${tracked.map((k) => NUTRIENT_INFO[k].label.toLowerCase()).join(', ')}` : ''}, per 100 g.
          </p>
          <Button icon={<Copy size={18} aria-hidden="true" />} onClick={() => void copyPrompt()}>
            {copied === 'ok' ? 'Copied! Paste it into your AI chat' : 'Copy AI prompt'}
          </Button>
          {copied === 'failed' && <p className="text-[13px] text-flame">Couldn’t copy automatically. Select the prompt below and copy it.</p>}
          <details className="rounded-btn-sm border border-border bg-surface-2">
            <summary className="min-h-touch cursor-pointer px-3 py-2.5 text-[14px] font-bold">Show the prompt</summary>
            <textarea readOnly value={prompt} className="input h-64 rounded-none border-0 border-t border-border font-mono text-[12px]" aria-label="AI prompt" />
          </details>
          <p className="text-[12px] text-faint">Change which nutrients are asked for in Me → Nutrients.</p>
        </section>

        <section className="card flex flex-col gap-3 p-4" aria-labelledby="fi-2">
          <h2 id="fi-2" className="h-display text-[24px]">
            2. Paste the reply
          </h2>
          <p className="text-[14px] text-muted">Copy the AI’s whole answer (the explanation is fine, the app finds the data in it) and paste it here.</p>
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

        {foods && (
          <section className="flex flex-col gap-3" aria-labelledby="fi-3">
            <div>
              <h2 id="fi-3" className="h-display text-[24px]">
                3. Check and import
              </h2>
              <p className="text-[14px] font-bold text-muted">
                {foods.length} {foods.length === 1 ? 'food' : 'foods'} · AI estimates, check them before saving
              </p>
            </div>
            {warnings.map((w) => (
              <p key={w} className="text-[13px] text-muted">
                {w}
              </p>
            ))}
            {foods.map((f, i) => (
              <FoodCard key={i} food={f} choice={choices[i]!} onChange={(patch) => setChoice(i, patch)} tracked={tracked} defaultMeal={screenMeal} />
            ))}
            <Button block disabled={saving || (toSave === 0 && toLog === 0)} icon={<Download size={18} aria-hidden="true" />} onClick={() => void save()}>
              {toSave === 0 && toLog === 0
                ? 'Nothing selected'
                : [toSave ? `Save ${toSave} ${toSave === 1 ? 'food' : 'foods'}` : '', toLog ? `log ${toLog}` : ''].filter(Boolean).join(' & ').replace(/^l/, 'L')}
            </Button>
            <p className="text-[12px] text-faint">
              Saved foods are marked “AI” and can be edited like any food. Logged entries keep the values they were logged with.
            </p>
          </section>
        )}
      </main>
    </div>
  )
}

function FoodCard({
  food,
  choice,
  onChange,
  tracked,
  defaultMeal,
}: {
  food: ImportedFood
  choice: Choice
  onChange: (patch: Partial<Choice>) => void
  tracked: NutrientKey[]
  /** Used when logging is switched back on and the reply named no meal. */
  defaultMeal: Meal
}) {
  const p = food.per100g
  const extras = tracked.filter((k) => food.nutrients?.[k] !== undefined)
  // What would be logged, from whichever food is used.
  const used = choice.save === 'existing' && food.match ? food.match.per100g : p
  const portion = food.eaten ? scaleMacros(used, food.eaten.grams) : null

  return (
    <article className="card flex flex-col gap-3 p-4" aria-label={food.name}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[17px] font-extrabold leading-tight">{food.name}</h3>
        <Chip tone="accent" className="h-6 px-2 text-[10px]">
          AI
        </Chip>
        {food.confidence && <Chip className="h-6 px-2 text-[10px]">{food.confidence} confidence</Chip>}
      </div>
      <div className="num flex flex-col gap-0.5 text-[13px] font-semibold text-muted">
        <p>
          per 100 g: {p.kcal} kcal · P {r1(p.protein)} · C {r1(p.carbs)} · F {r1(p.fat)}
        </p>
        {extras.length > 0 && <p>{extras.map((k) => `${NUTRIENT_INFO[k].label} ${formatNutrient(k, food.nutrients![k]!)}`).join(' · ')}</p>}
        {food.servings.length > 0 && <p className="text-faint">Servings: {food.servings.map((s) => `${s.label} ${s.grams} g`).join(', ')}</p>}
      </div>
      {food.notes.map((n) => (
        <p key={n} className={n.startsWith('Calories') ? 'text-[13px] font-semibold text-flame' : 'text-[12px] text-faint'}>
          {n}
        </p>
      ))}

      {food.match ? (
        <div className="flex flex-col gap-2 rounded-btn-sm border border-border bg-surface-2 p-3">
          <p className="text-[13px] font-semibold">
            You already have <strong>{food.match.name}</strong>{' '}
            <span className="num text-muted">
              ({Math.round(food.match.per100g.kcal)} kcal · P {r1(food.match.per100g.protein)} per 100 g)
            </span>
          </p>
          {choice.save !== 'ai' && extras.some((k) => food.match!.nutrients?.[k] === undefined) && (
            <p className="text-[12px] text-faint">Logged with your food’s numbers; nutrients it doesn’t have come from the AI.</p>
          )}
          <Segmented
            legend={`What to do with ${food.name}`}
            hideLegend
            options={[
              { value: 'existing', label: 'Use mine' },
              { value: 'ai', label: 'Add AI version' },
            ]}
            value={choice.save === 'ai' ? 'ai' : 'existing'}
            onChange={(v) => onChange({ save: v })}
          />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[14px] font-bold">Save to my foods</span>
          <Switch checked={choice.save === 'ai'} onChange={(v) => onChange({ save: v ? 'ai' : 'none' })} label={`Save ${food.name} to my foods`} />
        </div>
      )}

      {food.eaten ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[14px] font-bold">
              Log {food.eaten.portionLabel}
              {portion && <span className="num font-semibold text-muted"> · {portion.kcal} kcal</span>}
            </span>
            <Switch checked={choice.logTo !== null} onChange={(v) => onChange({ logTo: v ? (food.eaten!.meal ?? defaultMeal) : null })} label={`Log ${food.name}`} />
          </div>
          {choice.logTo && (
            <Select aria-label={`Meal for ${food.name}`} value={choice.logTo} onChange={(e) => onChange({ logTo: e.target.value as Meal })}>
              {MEALS.map((m) => (
                <option key={m} value={m}>
                  {MEAL_LABEL[m]}
                </option>
              ))}
            </Select>
          )}
        </div>
      ) : (
        <p className="text-[12px] text-faint">No amount eaten given, so it’s only saved to your foods. Log it from Add food whenever you eat it.</p>
      )}
    </article>
  )
}
