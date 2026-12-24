import type { ComponentType } from 'react'
import { createBrowserRouter, Outlet, redirect, ScrollRestoration } from 'react-router'
import { db } from '../db/db'
import { FullScreenLayout, TabLayout } from './AppLayout'
import { GlobalNotices } from './GlobalNotices'
import { RouteError } from './RouteError'
import { withPageMotion } from './pageMotion'
import { isNativeApp } from '../native/platform'
import { UpdatePrompt } from './UpdatePrompt'

/** Lazy-load a screen module's default export so each screen is its own chunk. */
const screen = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default })

async function requireOnboarded() {
  const settings = await db.settings.get('app')
  if (!settings?.onboarded) throw redirect('/onboarding')
  return null
}

async function redirectIfOnboarded() {
  const settings = await db.settings.get('app')
  if (settings?.onboarded) throw redirect('/')
  return null
}

function Root() {
  return (
    <div className="mx-auto min-h-dvh max-w-app bg-bg min-[431px]:border-x min-[431px]:border-divider">
      <Outlet />
      <ScrollRestoration />
      {/* The Android app ships its files inside the APK, so it has no service worker to update. */}
      {!isNativeApp() && <UpdatePrompt />}
      <GlobalNotices />
    </div>
  )
}

/** Shown for the split second while the first route's loader and lazy chunk resolve. */
function BootFallback() {
  return <div className="min-h-dvh bg-bg" aria-busy="true" />
}

export const router = withPageMotion(createBrowserRouter([
  {
    Component: Root,
    HydrateFallback: BootFallback,
    ErrorBoundary: RouteError,
    children: [
      // Public pages (no onboarding needed): /privacy is also the privacy-policy URL for app stores.
      { path: 'privacy', lazy: async () => ({ Component: (await import('../features/legal/LegalScreens')).PrivacyScreen }) },
      { path: 'about', lazy: async () => ({ Component: (await import('../features/legal/LegalScreens')).AboutScreen }) },
      {
        path: 'onboarding',
        loader: redirectIfOnboarded,
        lazy: screen(() => import('../features/onboarding/OnboardingScreen')),
      },
      {
        loader: requireOnboarded,
        ErrorBoundary: RouteError,
        children: [
          {
            Component: TabLayout,
            children: [
              { index: true, lazy: screen(() => import('../features/today/TodayScreen')) },
              { path: 'train', lazy: screen(() => import('../features/train/TrainScreen')) },
              { path: 'train/exercises', lazy: screen(() => import('../features/exercises/ExerciseLibraryScreen')) },
              { path: 'train/split', lazy: screen(() => import('../features/train/SplitEditorScreen')) },
              { path: 'train/history', lazy: screen(() => import('../features/train/HistoryScreen')) },
          { path: 'train/import', lazy: screen(() => import('../features/train/RoutineImportScreen')) },
              { path: 'train/routine/new', lazy: screen(() => import('../features/train/RoutineBuilderScreen')) },
              { path: 'train/routine/:id', lazy: screen(() => import('../features/train/RoutineBuilderScreen')) },
              { path: 'eat', lazy: screen(() => import('../features/eat/EatScreen')) },
              { path: 'progress', lazy: screen(() => import('../features/progress/ProgressScreen')) },
              { path: 'progress/cardio', lazy: screen(() => import('../features/cardio/CardioScreen')) },
              { path: 'progress/body', lazy: screen(() => import('../features/progress/BodyScreen')) },
              { path: 'progress/achievements', lazy: screen(() => import('../features/achievements/AchievementsScreen')) },
              { path: 'progress/recap', lazy: screen(() => import('../features/recap/RecapScreen')) },
          { path: 'me', lazy: screen(() => import('../features/me/MeScreen')) },
              { path: 'me/profile', lazy: screen(() => import('../features/me/pages/ProfilePage')) },
              { path: 'me/targets', lazy: screen(() => import('../features/me/pages/TargetsPage')) },
              { path: 'me/targets/ai', lazy: screen(() => import('../features/me/pages/AiTargetsPage')) },
              { path: 'me/nutrients', lazy: screen(() => import('../features/me/pages/NutrientsPage')) },
              { path: 'me/training', lazy: screen(() => import('../features/me/pages/TrainingPage')) },
              { path: 'me/ai', lazy: screen(() => import('../features/me/pages/AiPage')) },
              { path: 'me/reminders', lazy: screen(() => import('../features/me/pages/RemindersPage')) },
              { path: 'me/sounds', lazy: screen(() => import('../features/me/pages/SoundsPage')) },
              { path: 'me/theme', lazy: screen(() => import('../features/me/pages/ThemePage')) },
              { path: 'me/watch', lazy: screen(() => import('../features/me/pages/WatchPage')) },
              { path: 'me/widget', lazy: screen(() => import('../features/me/pages/WidgetPage')) },
              { path: 'me/data', lazy: screen(() => import('../features/me/pages/DataPage')) },
              { path: 'me/import', lazy: screen(() => import('../features/me/pages/HistoryImportPage')) },
            ],
          },
          {
            Component: FullScreenLayout,
            children: [
              { path: 'workout/:id', lazy: screen(() => import('../features/workout/WorkoutScreen')) },
              { path: 'eat/add', lazy: screen(() => import('../features/eat/AddFoodScreen')) },
              { path: 'scan/meal', lazy: screen(() => import('../features/scan/ScanScreen')) },
              { path: 'scan/barcode', lazy: screen(() => import('../features/scan/ScanScreen')) },
            ],
          },
        ],
      },
      { path: '*', loader: () => redirect('/') },
    ],
  },
]))
