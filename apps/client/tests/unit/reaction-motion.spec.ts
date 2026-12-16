import { sampleReactionMotion } from '$lib/reactions/reaction-motion'
import { REACTION_DISPLAY_DURATION_MS } from '@kangeikai/shared'
import { describe, expect, it } from 'vitest'

describe('reaction motion', () => {
  it('fades in, peaks, floats up, and finishes at REACTION_DISPLAY_DURATION_MS', () => {
    const start = sampleReactionMotion({ elapsedMs: 0, reducedMotion: false })
    expect(start).toEqual({ alpha: 0, offsetY: -0, scale: 0.6, done: false })

    const popPeak = sampleReactionMotion({ elapsedMs: 120, reducedMotion: false })
    expect(popPeak.scale).toBeCloseTo(1.15, 2)
    expect(popPeak.alpha).toBeCloseTo(0.8, 2)
    expect(popPeak.done).toBe(false)

    const mid = sampleReactionMotion({ elapsedMs: 1500, reducedMotion: false })
    expect(mid.alpha).toBe(1)
    expect(mid.scale).toBe(1)
    expect(mid.offsetY).toBeLessThan(0)
    expect(mid.done).toBe(false)

    const fadingOut = sampleReactionMotion({
      elapsedMs: REACTION_DISPLAY_DURATION_MS - 200,
      reducedMotion: false,
    })
    expect(fadingOut.alpha).toBeCloseTo(0.5, 2)
    expect(fadingOut.done).toBe(false)

    const end = sampleReactionMotion({
      elapsedMs: REACTION_DISPLAY_DURATION_MS,
      reducedMotion: false,
    })
    expect(end).toEqual({ alpha: 0, offsetY: 0, scale: 1, done: true })
  })

  it('uses fade only with no vertical offset or scale bounce when reducedMotion is true', () => {
    const start = sampleReactionMotion({ elapsedMs: 0, reducedMotion: true })
    expect(start).toEqual({ alpha: 0, offsetY: 0, scale: 1, done: false })

    const early = sampleReactionMotion({ elapsedMs: 120, reducedMotion: true })
    expect(early.scale).toBe(1)
    expect(early.offsetY).toBe(0)
    expect(early.alpha).toBeCloseTo(0.8, 2)

    const mid = sampleReactionMotion({ elapsedMs: 1500, reducedMotion: true })
    expect(mid).toEqual({ alpha: 1, offsetY: 0, scale: 1, done: false })

    const end = sampleReactionMotion({
      elapsedMs: REACTION_DISPLAY_DURATION_MS,
      reducedMotion: true,
    })
    expect(end).toEqual({ alpha: 0, offsetY: 0, scale: 1, done: true })
  })

  it('handles zero duration or negative elapsed time safely', () => {
    expect(sampleReactionMotion({ elapsedMs: -50, reducedMotion: false }).alpha).toBe(0)
    expect(sampleReactionMotion({ elapsedMs: 10, durationMs: 0, reducedMotion: false }).done).toBe(true)
  })
})
