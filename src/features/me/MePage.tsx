import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { IconButton } from '../../components/Button'

/** Shell for a page opened from a menu (Me by default): back arrow, title, then the page's cards. */
export function MePage({ title, eyebrow = 'Me', home = '/me', children }: { title: string; eyebrow?: string; home?: string; children: ReactNode }) {
  const navigate = useNavigate()
  const { key } = useLocation()
  // Opened straight on this page (no earlier entry in the app): back goes to the menu, not out of the app.
  const back = () => (key === 'default' ? navigate(home) : navigate(-1))

  return (
    <div className="flex flex-col gap-5">
      <header className="-mx-2 flex items-center gap-1">
        <IconButton label="Back" variant="ghost" onClick={back}>
          <ChevronLeft size={24} aria-hidden="true" />
        </IconButton>
        <div className="min-w-0">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="h-display truncate text-[34px]">{title}</h1>
        </div>
      </header>
      {children}
    </div>
  )
}
