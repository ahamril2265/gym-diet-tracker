import { describe, expect, it } from 'vitest'
import { pageMotion } from './pageMotion'

const at = (url: string) => {
  const [pathname, search] = url.split('?')
  return { pathname: pathname!, search: search ? `?${search}` : '' }
}
const there = (from: string, to: string) => pageMotion(at(from), at(to), false)
const andBack = (from: string, to: string) => pageMotion(at(to), at(from), true)

describe('pageMotion', () => {
  it.each([
    // Along the bottom tabs
    ['/', '/train', 'right'],
    ['/me', '/eat', 'left'],
    ['/train/history', '/progress/recap', 'right'],
    // Deeper into one tab
    ['/me', '/me/targets', 'right'],
    ['/me/targets', '/me/targets/ai', 'right'],
    ['/train', '/train/routine/new', 'right'],
    // Between the Progress tabs, in their order on screen
    ['/progress', '/progress/cardio', 'right'],
    ['/progress/cardio', '/progress/body', 'right'],
    ['/progress/body', '/progress?view=nutrition', 'right'],
    ['/progress', '/progress?view=nutrition', 'right'],
    // Full-screen
    ['/', '/workout/abc', 'up'],
    ['/eat', '/eat/add?meal=lunch', 'up'],
    ['/', '/scan/meal', 'up'],
    // Outside the tabs, and side by side
    ['/me', '/privacy', 'right'],
    ['/scan/meal', '/eat/add', 'right'],
  ])('%s → %s: %s, and back the other way', (from, to, motion) => {
    const opposite = { right: 'left', left: 'right', up: 'down', down: 'up' }
    expect(there(from, to)).toBe(motion)
    expect(andBack(from, to)).toBe(opposite[motion as 'right'])
  })

  it('stays still on the same screen, and only fades after setting up', () => {
    expect(there('/eat?date=2026-12-24', '/eat')).toBe('still')
    expect(there('/', '/')).toBe('still')
    expect(there('/onboarding', '/')).toBe('fade')
  })
})
