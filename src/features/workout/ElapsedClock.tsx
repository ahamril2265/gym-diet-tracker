import { useNow } from '../../hooks/useNow'
import { formatClock } from '../../lib/format'

/**
 * Time since `startedAt`, ticking once a second. Kept in its own component so the tick re-renders only
 * this text, not the whole workout screen around it. (formatClock rounds, so the digits change at
 * half-second marks — hence the +500 anchor.)
 */
export function ElapsedClock({ startedAt }: { startedAt: number }) {
  const now = useNow(1000, true, startedAt + 500)
  return <>{formatClock(now - startedAt)}</>
}
