import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { loadCardio } from '../../db/cardio'
import type { CardioSession } from '../../lib/calc/cardio'
import { isNativeApp } from '../../native/platform'

export function useCardio(): CardioSession[] | undefined {
  return useLiveQuery(loadCardio)
}

/**
 * Today's steps from Health Connect, read again whenever the app comes back to the front. `undefined` while reading,
 * `null` when steps aren't available: on the web, not linked, or no access to steps.
 */
export function useSteps(linked: boolean): number | null | undefined {
  const available = linked && isNativeApp()
  const [steps, setSteps] = useState<number | null>()
  useEffect(() => {
    if (!available) return
    let stopped = false
    const read = () => {
      if (document.visibilityState !== 'visible') return
      void import('../../native/health')
        .then((h) => h.todaySteps())
        .then((n) => !stopped && setSteps(n))
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', read)
    }
  }, [available])
  return available ? steps : null
}
