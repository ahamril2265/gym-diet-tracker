import { ChevronRight, FileUp } from 'lucide-react'
import { Link } from 'react-router'
import { DataCard } from '../DataCard'
import { MePage } from '../MePage'

export default function DataPage() {
  return (
    <MePage title="Backup & data">
      <DataCard />
      <Link to="/me/import" className="card flex min-h-[64px] items-center gap-3 p-4 active:bg-surface-2">
        <FileUp size={20} className="shrink-0 text-accent" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">Import from Hevy or Strong</span>
          <span className="block text-[13px] text-muted">Bring your past workouts with you</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden="true" />
      </Link>
    </MePage>
  )
}