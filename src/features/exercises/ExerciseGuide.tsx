import { SquarePlay, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import type { ExerciseGuide as Guide } from '../../db/seed/guides'
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '../../db/seed/exercises'
import type { Exercise } from '../../db/types'
import { MUSCLE_REGIONS, REGION_LABEL, videoSearchUrl, type BodyRegion } from '../../lib/bodyRegions'
import { BodyMap } from './BodyMap'

/** How to do an exercise: muscles worked, cues, mistakes and a video search. The text loads when first needed. */
export function ExerciseGuide({ exercise }: { exercise: Exercise }) {
  const [guide, setGuide] = useState<Guide | null | undefined>(undefined)

  useEffect(() => {
    let on = true
    setGuide(undefined)
    import('../../db/seed/guides').then(
      (m) => on && setGuide(m.guideFor(exercise.id)),
      () => on && setGuide(null),
    )
    return () => {
      on = false
    }
  }, [exercise.id])

  if (guide === undefined) return <div className="h-[340px]" aria-busy="true" />
  const main = guide?.main ?? MUSCLE_REGIONS[exercise.muscle]
  const also = guide?.also ?? []

  return (
    <div className="flex flex-col gap-5">
      {main.length > 0 && (
        <div className="flex flex-col items-center gap-3">
          <BodyMap main={main} also={also} />
          <dl className="flex w-full flex-col gap-1.5 text-[14px]">
            <Worked label="Mainly works" regions={main} swatch="bg-accent" />
            {also.length > 0 && <Worked label="Also works" regions={also} swatch="bg-accent/40" />}
          </dl>
        </div>
      )}

      {guide ? (
        <>
          <Points title="How to do it" items={guide.cues} ordered />
          <Points title="Common mistakes" items={guide.mistakes} icon={<X size={18} className="mt-0.5 shrink-0 text-flame" aria-hidden="true" />} />
        </>
      ) : (
        <p className="text-[14px] text-muted">There’s no written guide for {exercise.custom ? 'your own exercises' : 'this exercise'}.</p>
      )}

      <div className="flex flex-col gap-2">
        <a
          href={videoSearchUrl(exercise.name)}
          target="_blank"
          rel="noreferrer noopener"
          className="flex h-12 items-center justify-center gap-2 rounded-btn border border-border bg-surface-2 text-[15px] font-bold active:bg-border"
        >
          <SquarePlay size={20} aria-hidden="true" /> Watch a video
        </a>
        <p className="text-[12px] text-faint">
          Opens a YouTube search for this exercise. General guidance, not medical advice: stop if something hurts, and ask a trainer if you’re
          unsure.
        </p>
      </div>
    </div>
  )
}

function Worked({ label, regions, swatch }: { label: string; regions: BodyRegion[]; swatch: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className={`h-3 w-3 shrink-0 translate-y-px rounded-full ${swatch}`} aria-hidden="true" />
      <dt className="shrink-0 font-semibold text-muted">{label}</dt>
      <dd className="font-bold">{regions.map((r) => REGION_LABEL[r]).join(', ')}</dd>
    </div>
  )
}

function Points({ title, items, ordered, icon }: { title: string; items: string[]; ordered?: boolean; icon?: ReactNode }) {
  const List = ordered ? 'ol' : 'ul'
  return (
    <section aria-label={title}>
      <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-muted">{title}</h3>
      <List className="mt-2 flex flex-col gap-2.5">
        {items.map((t, i) => (
          <li key={t} className="flex gap-2.5 text-[15px] leading-snug">
            {ordered ? (
              <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[13px] font-extrabold text-accent" aria-hidden="true">
                {i + 1}
              </span>
            ) : (
              icon
            )}
            <span className="pt-0.5">{t}</span>
          </li>
        ))}
      </List>
    </section>
  )
}

/** The guide on its own, from the workout. */
export function ExerciseGuideSheet({ exercise, open, onClose }: { exercise: Exercise; open: boolean; onClose: () => void }) {
  return (
    <BottomSheet open={open} onClose={onClose} title={exercise.name}>
      <div className="flex flex-col gap-4 p-4 pb-8">
        <p className="text-[14px] font-bold text-muted">
          {MUSCLE_LABEL[exercise.muscle]} · {EQUIPMENT_LABEL[exercise.equipment]}
        </p>
        <ExerciseGuide exercise={exercise} />
      </div>
    </BottomSheet>
  )
}
