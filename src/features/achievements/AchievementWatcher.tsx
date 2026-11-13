import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Toast } from '../../components/Toast'
import { badgeName } from './meta'
import { takeNewlyUnlocked } from './seen'
import { useAchievements } from './useAchievements'

/** On the tab screens: a short pop-up when you earn a badge (e.g. from logging food or water). */
export function AchievementWatcher() {
  const badges = useAchievements()
  const navigate = useNavigate()
  const [message, setMessage] = useState<string | null>(null)
  const dismiss = useCallback(() => setMessage(null), [])

  useEffect(() => {
    if (!badges) return
    const fresh = takeNewlyUnlocked(badges)
    if (fresh.length === 1) setMessage(`Unlocked: ${badgeName(fresh[0]!)}`)
    else if (fresh.length > 1) setMessage(`${fresh.length} achievements unlocked`)
  }, [badges])

  return <Toast message={message} actionLabel="View" onAction={() => navigate('/progress/achievements')} onDismiss={dismiss} durationMs={6000} />
}
