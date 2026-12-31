import { describe, expect, it } from 'vitest'
import type { SplitExercise } from '../../db/types'
import { afterTick, cleanPairs, moveInSession, movePlanned, pairsOf, pairTurn, partnerIndex, removePlanned, togglePair, type Progress } from './superset'
import { estimateSessionMinutes } from './workoutTime'

/** "a+b c" = a paired with b, then c on its own. */
const plan = (text: string): SplitExercise[] =>
  text.split(' ').flatMap((block) => {
    const ids = block.split('+')
    return ids.map((exerciseId, i) => ({ exerciseId, sets: 3, repMin: 8, repMax: 12, ...(i < ids.length - 1 ? { withNext: true } : {}) }))
  })
const show = (items: SplitExercise[]) => items.map((e, i) => e.exerciseId + (i === items.length - 1 ? '' : e.withNext ? '+' : ' ')).join('')

describe('superset pairs in a plan', () => {
  it('pairs with the next exercise and splits from either side', () => {
    expect(show(togglePair(plan('a b c'), 0))).toBe('a+b c')
    expect(show(togglePair(plan('a+b c'), 0))).toBe('a b c')
    expect(show(togglePair(plan('a+b c'), 1))).toBe('a b c')
    expect(show(togglePair(plan('a b+c'), 0))).toBe('a+b c') // b leaves c
    expect(togglePair(plan('a+b'), 0)).toEqual(plan('a b')) // no leftover fields
    expect(togglePair(plan('a'), 0)).toEqual(plan('a'))
  })

  it('moves pairs as a whole, and changes places inside a pair', () => {
    expect(show(movePlanned(plan('a+b c'), 0, 1))).toBe('b+a c')
    expect(show(movePlanned(plan('a+b c'), 1, -1))).toBe('b+a c')
    expect(show(movePlanned(plan('a+b c'), 1, 1))).toBe('c a+b')
    expect(show(movePlanned(plan('a b+c d'), 1, -1))).toBe('b+c a d')
    expect(show(movePlanned(plan('a b+c'), 0, 1))).toBe('b+c a')
    expect(show(movePlanned(plan('a b c'), 2, -1))).toBe('a c b')
    expect(show(movePlanned(plan('a+b'), 0, -1))).toBe('a+b')
    expect(movePlanned(plan('a+b'), 0, 1)).toEqual(plan('b+a'))
  })

  it('leaves the partner on its own when one is removed', () => {
    expect(show(removePlanned(plan('a+b c'), 0))).toBe('b c')
    expect(show(removePlanned(plan('a+b c'), 1))).toBe('a c')
    expect(show(removePlanned(plan('a b+c'), 0))).toBe('b+c')
  })

  it('ignores links that make no pair', () => {
    expect(show(cleanPairs(plan('a+b+c')))).toBe('a+b c')
    const dangling = [{ ...plan('a')[0]!, withNext: true }]
    expect(pairsOf(dangling)).toEqual([])
    expect(partnerIndex(dangling, 0)).toBe(-1)
    expect(pairsOf(plan('a+b c d+e'))).toEqual([['a', 'b'], ['d', 'e']])
  })

  it('counts shared rests once in the session length', () => {
    const rest = { compoundSec: 150, accessorySec: 90 }
    const two = (withNext: boolean) => estimateSessionMinutes([{ sets: 4, isCompound: true, withNext }, { sets: 4, isCompound: true }], rest)
    expect(two(false)).toBe(25) // 8 × (45 + 150) s
    expect(two(true)).toBe(15) // 8 × 45 + 4 × 150 s
  })
})

describe('changing the order during a workout', () => {
  const order = ['done', 'a', 'b', 'c', 'd']
  const left = ['a', 'b', 'c', 'd']
  const move = (id: string, to: -1 | 1 | 'end', pairs?: [string, string][], among = left) => moveInSession(order, among, pairs, id, to).join(' ')

  it('moves one up, down or to the end, and never past the ends', () => {
    expect(move('b', -1)).toBe('done b a c d')
    expect(move('b', 1)).toBe('done a c b d')
    expect(move('a', 'end')).toBe('done b c d a')
    expect(move('a', -1)).toBe('done a b c d')
    expect(move('d', 1)).toBe('done a b c d')
    expect(move('d', 'end')).toBe('done a b c d')
  })

  it('moves a superset as a whole, and others past it', () => {
    expect(move('b', 'end', [['a', 'b']])).toBe('done c d a b')
    expect(move('c', -1, [['a', 'b']])).toBe('done c a b d')
    expect(move('c', 1, [['b', 'c']])).toBe('done a d b c')
  })

  it('leaves finished exercises and ones not in the list where they are', () => {
    expect(move('d', -1, undefined, ['b', 'd'])).toBe('done a d c b')
    expect(move('done', 1)).toBe('done a b c d')
    // The partner is finished already, so only the other one moves.
    expect(move('a', 'end', [['done', 'a']])).toBe('done b c d a')
  })
})

describe('superset turns in a workout', () => {
  /** Plays a superset from the start, following afterTick; "|" marks a rest. */
  const play = (a: number, b: number) => {
    const p: [Progress, Progress] = [{ done: 0, left: a }, { done: 0, left: b }]
    let at = pairTurn(p[0], p[1])
    let log = ''
    while (at !== null) {
      p[at] = { done: p[at].done + 1, left: p[at].left - 1 }
      log += 'AB'[at]
      const r = afterTick(p, at)
      if (r.rest) log += '|'
      at = r.next
    }
    return log
  }

  it('alternates and rests after each pair', () => {
    expect(play(3, 3)).toBe('AB|AB|AB|')
  })

  it('finishes the longer exercise on its own', () => {
    expect(play(4, 2)).toBe('AB|AB|A|A|')
    expect(play(1, 3)).toBe('AB|B|B|')
  })

  it('still rests once per round when you start with the second one', () => {
    const first = afterTick([{ done: 0, left: 3 }, { done: 1, left: 2 }], 1)
    expect(first).toEqual({ next: 0, rest: false })
    expect(afterTick([{ done: 1, left: 2 }, { done: 1, left: 2 }], 0)).toEqual({ next: 0, rest: true })
  })
})
