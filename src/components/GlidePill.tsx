import { cx } from './cx'

/** The highlight behind the chosen one of `count` equally wide options; it glides to the next choice. */
export function GlidePill({ index, count, className }: { index: number; count: number; className?: string }) {
  if (index < 0) return null
  return (
    <span
      aria-hidden="true"
      className={cx('absolute inset-y-0 left-0 rounded-[10px] bg-accent transition-transform duration-300 ease-liquid', className)}
      style={{ width: `${100 / count}%`, transform: `translateX(${index * 100}%)` }}
    />
  )
}
