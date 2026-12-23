import { Check } from 'lucide-react'
import { cx } from '../../../components/cx'
import { ScreenSkeleton } from '../../../components/Skeleton'
import { Switch } from '../../../components/Switch'
import { updateSettings } from '../../../db/actions'
import { useSettings } from '../../../hooks/useAppData'
import { THEME_IDS, type ThemeId } from '../../../theme/palettes'
import { applyTheme, pickTheme, THEME_INFO, type ThemePref } from '../../../theme/theme'
import { MePage } from '../MePage'

export default function ThemePage() {
  const settings = useSettings()
  if (!settings) return <ScreenSkeleton />

  const pref = settings.theme
  const save = (next: ThemePref) => {
    applyTheme(next)
    void updateSettings({ theme: next })
  }
  const ids = pref.matchPhone ? THEME_IDS.filter((id) => id !== 'daylight') : THEME_IDS
  const selected = pref.matchPhone ? pref.dark : pref.id

  return (
    <MePage title="Theme">
      <section className="card flex items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-[15px] font-bold">Match my phone</h2>
          <p className="mt-0.5 text-[13px] text-muted">Daylight when your phone is in light mode, a dark theme when it isn’t.</p>
        </div>
        <Switch checked={pref.matchPhone} label="Match my phone" onChange={(matchPhone) => save({ ...pref, matchPhone })} />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="themes-h">
        <h2 id="themes-h" className="eyebrow px-1">
          {pref.matchPhone ? 'When your phone is dark' : 'Themes'}
        </h2>
        <div role="radiogroup" aria-labelledby="themes-h" className="grid grid-cols-2 gap-3">
          {ids.map((id) => (
            <ThemeCard key={id} id={id} selected={id === selected} onSelect={() => save(pickTheme(pref, id))} />
          ))}
        </div>
      </section>
      <p className="px-1 text-[12px] text-faint">Pictures you share use your theme too. The app icon and the opening screen stay Ember.</p>
    </MePage>
  )
}

/** A small made-up screen in the theme's own colours. */
function ThemeCard({ id, selected, onSelect }: { id: ThemeId; selected: boolean; onSelect: () => void }) {
  const { name, desc } = THEME_INFO[id]
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={`${name}: ${desc}`}
      onClick={onSelect}
      className={cx('flex flex-col overflow-hidden rounded-card border-2 text-left', selected ? 'border-accent' : 'border-border')}
    >
      <span data-theme={id} aria-hidden="true" className="flex w-full flex-col gap-2 bg-bg p-3">
        <span className="h-display text-[18px] text-fg">Push day</span>
        <span className="flex items-center gap-2 rounded-[10px] border border-border bg-surface p-2">
          <span className="size-7 shrink-0 rounded-full border-[5px] border-accent" />
          <span className="flex flex-1 flex-col gap-1.5">
            <span className="h-1.5 w-full rounded-full bg-protein" />
            <span className="h-1.5 w-3/4 rounded-full bg-carbs" />
            <span className="h-1.5 w-1/2 rounded-full bg-fat" />
          </span>
        </span>
        <span className="rounded-[8px] bg-accent py-1.5 text-center text-[11px] font-extrabold text-on-accent">Start</span>
      </span>
      <span className="flex w-full flex-1 items-start gap-2 bg-surface p-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">{name}</span>
          <span className="block text-[12px] font-semibold text-muted">{desc}</span>
        </span>
        {selected && (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent" aria-hidden="true">
            <Check size={13} strokeWidth={3} />
          </span>
        )}
      </span>
    </button>
  )
}
