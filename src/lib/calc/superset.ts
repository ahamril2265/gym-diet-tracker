import type { SplitExercise } from '../../db/types'

/*
 * Supersets are pairs: one set of each exercise back to back, then rest. In a plan the first of a pair has `withNext`;
 * a workout keeps the pairs by exercise id, so swapping or removing one is easy to follow.
 */

export type Pair = [string, string]

/** Drops links that don't make a pair (nothing after it, or the exercise is already the second of a pair). */
export function cleanPairs(items: SplitExercise[]): SplitExercise[] {
  let second = false
  return items.map((e, i) => {
    const first = Boolean(e.withNext) && !second && i < items.length - 1
    second = first
    if (first || !e.withNext) return e
    const { withNext: _, ...rest } = e
    return rest
  })
}

/** Index of the exercise paired with `i`, or -1. */
export function partnerIndex(items: SplitExercise[], i: number): number {
  if (items[i]?.withNext && i < items.length - 1) return i + 1
  return items[i - 1]?.withNext ? i - 1 : -1
}

/** Pairs exercise `i` with the one after it, or splits its pair if it has one. */
export function togglePair(items: SplitExercise[], i: number): SplitExercise[] {
  const partner = partnerIndex(items, i)
  const first = partner === -1 ? i : Math.min(i, partner)
  return cleanPairs(
    items.map((e, j) => {
      if (j === first) return { ...e, withNext: partner === -1 }
      // The next exercise may have led a pair of its own; it joins this one instead.
      return partner === -1 && j === i + 1 ? { ...e, withNext: false } : e
    }),
  ).map(({ withNext, ...e }) => (withNext ? { ...e, withNext } : e))
}

/** Moves an exercise one place. Inside a pair the two change places; at its edge the whole pair moves. */
export function movePlanned(items: SplitExercise[], i: number, dir: -1 | 1): SplitExercise[] {
  const partner = partnerIndex(items, i)
  if (partner === i + dir) {
    const next = [...items]
    const first = Math.min(i, partner)
    const { withNext: _, ...a } = items[first]!
    next[first] = { ...items[first + 1]!, withNext: true }
    next[first + 1] = a
    return next
  }
  const blocks: SplitExercise[][] = []
  let at = 0
  items.forEach((e, j) => {
    if (partnerIndex(items, j) === j - 1 && j > 0) blocks[blocks.length - 1]!.push(e)
    else blocks.push([e])
    if (j === i) at = blocks.length - 1
  })
  const to = at + dir
  if (to < 0 || to >= blocks.length) return items
  ;[blocks[at], blocks[to]] = [blocks[to]!, blocks[at]!]
  return blocks.flat()
}

/** Removes an exercise; its partner stays as a normal exercise. */
export function removePlanned(items: SplitExercise[], i: number): SplitExercise[] {
  const partner = partnerIndex(items, i)
  const split = partner === -1 ? items : togglePair(items, i)
  return split.filter((_, j) => j !== i)
}

export function pairsOf(items: SplitExercise[]): Pair[] {
  const clean = cleanPairs(items)
  return clean.flatMap((e, i): Pair[] => (e.withNext ? [[e.exerciseId, clean[i + 1]!.exerciseId]] : [])).filter(([a, b]) => a !== b)
}

export const pairWith = (pairs: Pair[] | undefined, exerciseId: string): Pair | undefined => pairs?.find((p) => p.includes(exerciseId))

/** Exercises left in a workout as blocks that move together: a superset, or one exercise. */
export function sessionBlocks(left: string[], pairs: Pair[] | undefined): string[][] {
  const blocks: string[][] = []
  for (const id of left) {
    if (blocks.some((b) => b.includes(id))) continue
    const partner = pairWith(pairs, id)?.find((x) => x !== id)
    blocks.push(partner && left.includes(partner) ? [id, partner] : [id])
  }
  return blocks
}

/**
 * The workout's exercise order after moving one (with its superset partner) a place up or down, or to the end, among
 * the ones `left`. The others keep their places.
 */
export function moveInSession(order: string[], left: string[], pairs: Pair[] | undefined, id: string, to: -1 | 1 | 'end'): string[] {
  const blocks = sessionBlocks(order.filter((x) => left.includes(x)), pairs)
  const from = blocks.findIndex((b) => b.includes(id))
  const at = to === 'end' ? blocks.length - 1 : from + to
  if (from === -1 || at < 0 || at >= blocks.length) return order
  blocks.splice(at, 0, ...blocks.splice(from, 1))
  const moved = blocks.flat()
  return order.map((x) => (left.includes(x) ? moved.shift()! : x))
}

/** Working sets ticked so far, and whether any are left. */
export interface Progress {
  done: number
  left: number
}

export const progressOf = (sets: { isWarmup: boolean; done: boolean }[]): Progress => {
  const working = sets.filter((s) => !s.isWarmup)
  const done = working.filter((s) => s.done).length
  return { done, left: working.length - done }
}

/** Which of a pair is up: the first one, unless it's a set ahead or finished. `null` when both are finished. */
export function pairTurn(first: Progress, second: Progress): 0 | 1 | null {
  if (first.left > 0 && (first.done <= second.done || second.left === 0)) return 0
  return second.left > 0 ? 1 : null
}

/** After ticking a working set of `index` (progress includes it): who's next, and whether to rest first. */
export function afterTick(progress: [Progress, Progress], index: 0 | 1): { next: 0 | 1 | null; rest: boolean } {
  const other = index === 0 ? 1 : 0
  const next = pairTurn(progress[0], progress[1])
  return { next, rest: !(next === other && progress[other].done < progress[index].done) }
}
