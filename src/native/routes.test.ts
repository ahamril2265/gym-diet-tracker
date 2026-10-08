import { describe, expect, it } from 'vitest'
import { safeRoute } from './routes'

describe('safeRoute', () => {
  it('allows the screens notifications open', () => {
    for (const r of ['/', '/workout/d3c9d6a7-0774-4939-aac5-7d7091895ef6', '/progress/body', '/eat', '/me']) expect(safeRoute(r)).toBe(r)
  })

  it('rejects anything else another app could send', () => {
    for (const r of ['//evil.example', 'https://evil.example', '/workout/../me', '/workout/x?y=1', '/me#ai', '/scan/meal', '', null, 42]) {
      expect(safeRoute(r)).toBeNull()
    }
  })
})
