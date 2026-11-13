import { Share2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { useProfile } from '../../hooks/useAppData'
import type { Badge } from '../../lib/calc/achievements'
import { badgeName, iconFor } from './meta'

/** Makes the share picture for an earned badge and opens the share sheet. Only ever runs on tap. */
export function ShareBadgeButton({ badge, size = 'md', block }: { badge: Badge; size?: 'sm' | 'md'; block?: boolean }) {
  const profile = useProfile()
  const iconRef = useRef<HTMLSpanElement>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const Icon = iconFor(badge.family)

  const share = async () => {
    const svg = iconRef.current?.querySelector('svg')
    if (!svg) return
    setBusy(true)
    setNote(null)
    try {
      const [{ renderShareCard }, { shareImage }] = await Promise.all([import('./shareCard'), import('../../native/shareImage')])
      const png = await renderShareCard(badge, svg.outerHTML, profile?.name ?? '')
      const result = await shareImage(png, `achievement-${badge.id}.png`, `Achievement unlocked: ${badgeName(badge)} 🏆`)
      if (result === 'downloaded') setNote('Saved the picture to your downloads.')
    } catch (e) {
      setNote(`Couldn’t share: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={block ? 'flex flex-col gap-2' : 'inline-flex flex-col gap-1'}>
      <span ref={iconRef} className="hidden" aria-hidden="true">
        <Icon />
      </span>
      <Button size={size} block={block} disabled={busy} icon={<Share2 size={size === 'sm' ? 16 : 18} aria-hidden="true" />} onClick={() => void share()}>
        {busy ? 'Making picture…' : 'Share'}
      </Button>
      {note && (
        <p role="status" className="text-[13px] text-muted">
          {note}
        </p>
      )}
    </div>
  )
}
