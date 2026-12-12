import { BUSY_BAR, FIGURE_BODY, FIGURE_SIZE, presenceBar } from '$lib/ui/presence-figure'
import { describe, expect, it } from 'vitest'

describe('presence figure', () => {
  it('draws available and busy with different shapes, not only different colours', () => {
    expect(presenceBar('available')).toEqual([])
    expect(presenceBar('busy')).toEqual(BUSY_BAR)
  })

  it('keeps every cell on the 7×12 grid', () => {
    for (const [x, y, width, height] of [...FIGURE_BODY, ...BUSY_BAR]) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x + width).toBeLessThanOrEqual(FIGURE_SIZE.columns)
      expect(y + height).toBeLessThanOrEqual(FIGURE_SIZE.rows)
    }
  })

  it('puts the busy bar across the whole width of the figure', () => {
    expect(BUSY_BAR).toEqual([[0, expect.any(Number), FIGURE_SIZE.columns, expect.any(Number)]])
  })
})
