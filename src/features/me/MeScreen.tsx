import { Bell, ChevronRight, DatabaseBackup, Dumbbell, Info, KeyRound, LayoutGrid, Leaf, Palette, ShieldCheck, Target, Trophy, UserRound, Volume2, Watch, type LucideIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { cx } from '../../components/cx'
import { ScreenHeader } from '../../components/ScreenHeader'
import { ScreenSkeleton } from '../../components/Skeleton'
import type { LengthUnit, Settings } from '../../db/types'
import { useActiveSplit, useProfile, useSettings, useTargets } from '../../hooks/useAppData'
import { soundLabel } from '../../lib/sounds'
import { cmToFeetInches, formatWeight } from '../../lib/units'
import { HealthNote } from '../legal/HealthNote'
import { isNativeApp } from '../../native/platform'
import { DEFAULT_NUTRIENT_TRACKING, NUTRIENT_INFO, type NutrientTracking } from '../../lib/nutrients'
import { THEME_INFO } from '../../theme/theme'
import { useAchievements } from '../achievements/useAchievements'
import { backupStale, readLastBackup } from './lastBackup'
import { ACTIVITY_OPTIONS, GOAL_LABEL } from './profileDraft'

/** Old in-page links (/me#ai) now have their own pages. */
const HASH_PAGES: Record<string, string> = { '#ai': '/me/ai', '#watch': '/me/watch' }

/** The Me tab: a menu of settings pages, each row summarising what's set now. */
export default function MeScreen() {
  const profile = useProfile()
  const settings = useSettings()
  const targets = useTargets()
  const active = useActiveSplit()
  const badges = useAchievements()
  const { hash } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (HASH_PAGES[hash]) void navigate(HASH_PAGES[hash], { replace: true })
  }, [hash, navigate])

  if (!profile || !settings || !targets || active === undefined) return <ScreenSkeleton />

  const lastBackup = readLastBackup()
  const remindersOn = Object.values(settings.reminders).filter((r) => r.enabled).length
  const activity = ACTIVITY_OPTIONS.find((o) => o.value === profile.activity)?.label

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader eyebrow="Goals & settings" title={profile.name} />

      <MeMenu label="You">
        <MeRow
          to="/progress/achievements"
          icon={Trophy}
          title="Achievements"
          summary={badges ? `${badges.filter((b) => b.unlockedOn).length} of ${badges.length} earned` : undefined}
        />
        <MeRow
          to="/me/profile"
          icon={UserRound}
          title="Profile"
          summary={[formatWeight(profile.weightKg, settings.weightUnit), formatHeight(profile.heightCm, settings.lengthUnit), activity].filter(Boolean).join(' · ')}
        />
        <MeRow
          to="/me/targets"
          icon={Target}
          title="Targets"
          summary={`${GOAL_LABEL[profile.goal]} · ${targets.targets.kcal.toLocaleString('en-IN')} kcal · ${targets.targets.protein} g protein`}
        />
        <MeRow to="/me/nutrients" icon={Leaf} title="Nutrients" summary={nutrientSummary(settings.nutrientTracking ?? DEFAULT_NUTRIENT_TRACKING)} />
        <MeRow to="/me/training" icon={Dumbbell} title="Training" summary={trainingSummary(active?.split.name, settings)} />
      </MeMenu>

      <MeMenu label="App">
        <MeRow
          to="/me/ai"
          icon={KeyRound}
          title="AI scanning (API key)"
          summary={settings.geminiApiKey ? 'Key saved' : 'No key: needed for photo scans'}
        />
        <MeRow
          to="/me/theme"
          icon={Palette}
          title="Theme"
          summary={settings.theme.matchPhone ? `Matches your phone: Daylight / ${THEME_INFO[settings.theme.dark].name}` : THEME_INFO[settings.theme.id].name}
        />
        <MeRow to="/me/reminders" icon={Bell} title="Reminders" summary={remindersOn ? `${remindersOn} on` : 'All off'} />
        <MeRow to="/me/sounds" icon={Volume2} title="Sounds" summary={`Rest timer: ${soundLabel(settings.sounds.rest)}${settings.sounds.restVibrate ? ' + vibration' : ''}`} />
        {isNativeApp() && (
          <>
            <MeRow to="/me/widget" icon={LayoutGrid} title="Home screen widget" summary="Next workout, calories and protein left" />
            <MeRow to="/me/watch" icon={Watch} title="Watch & health data" summary={settings.watchLinked ? 'Linked to Health Connect' : 'Not linked'} />
          </>
        )}
        <MeRow
          to="/me/data"
          icon={DatabaseBackup}
          title="Backup & data"
          summary={lastBackup ? `Last backup ${lastBackup}` : 'No backup yet'}
          warn={backupStale(lastBackup)}
        />
      </MeMenu>

      <MeMenu label="About">
        <MeRow to="/privacy" icon={ShieldCheck} title="Privacy notice" />
        <MeRow to="/about" icon={Info} title="About, credits & licences" />
      </MeMenu>

      <div className="flex flex-col gap-3 px-1">
        <p className="flex items-start gap-2 text-[13px] text-faint">
          <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          Everything you log stays on this device. No account, no cloud.
        </p>
        <HealthNote />
      </div>
    </div>
  )
}

function MeMenu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="flex flex-col gap-2">
      <p className="eyebrow px-1">{label}</p>
      <ul className="card flex flex-col divide-y divide-divider px-2">{children}</ul>
    </nav>
  )
}

function MeRow({ to, icon: Icon, title, summary, warn }: { to: string; icon: LucideIcon; title: string; summary?: string; warn?: boolean }) {
  return (
    <li>
      <Link to={to} className="flex min-h-[64px] items-center gap-3 rounded-btn-sm px-2 py-2.5 active:bg-surface-2">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-btn-sm border border-border bg-surface-2 text-accent">
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-bold">{title}</span>
          {summary && <span className={cx('truncate text-[13px]', warn ? 'font-semibold text-flame' : 'text-muted')}>{summary}</span>}
        </span>
        <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden="true" />
      </Link>
    </li>
  )
}

function nutrientSummary(t: NutrientTracking): string {
  if (!t.tracked.length) return 'Macros only'
  const names = t.tracked.map((k) => NUTRIENT_INFO[k].label)
  return names.length > 3 ? `${names.slice(0, 3).join(', ')} +${names.length - 3}` : names.join(', ')
}

function formatHeight(cm: number, unit: LengthUnit): string {
  if (unit === 'cm') return `${Math.round(cm)} cm`
  const { feet, inches } = cmToFeetInches(cm)
  return `${feet}′${inches}″`
}

const rest = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

function trainingSummary(splitName: string | undefined, s: Settings): string {
  return `${splitName ?? 'No split yet'} · rest ${rest(s.restCompoundSec)} / ${rest(s.restAccessorySec)}`
}
