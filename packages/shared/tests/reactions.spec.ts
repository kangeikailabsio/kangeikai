import { afterEach, describe, expect, it, vi } from 'vitest'
import { REACTION_COOLDOWN_MS, REACTION_DISPLAY_DURATION_MS, ReactionCooldown } from '../src'

describe('reaction timing constants', () => {
  it('defines the standard 3s display duration and 500ms cooldown', () => {
    expect(REACTION_DISPLAY_DURATION_MS).toBe(3000)
    expect(REACTION_COOLDOWN_MS).toBe(500)
  })
})

describe('reactionCooldown', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('allows the first acquisition and blocks another before the cooldown elapses', () => {
    let now = 1000
    const cooldown = new ReactionCooldown(REACTION_COOLDOWN_MS, () => now)

    expect(cooldown.tryAcquire('session-a')).toBe(true)

    now = 1499
    expect(cooldown.tryAcquire('session-a')).toBe(false)
  })

  it('allows a new acquisition once exactly 500ms have elapsed', () => {
    let now = 1000
    const cooldown = new ReactionCooldown(REACTION_COOLDOWN_MS, () => now)

    expect(cooldown.tryAcquire('session-a')).toBe(true)

    now = 1500
    expect(cooldown.tryAcquire('session-a')).toBe(true)

    now = 1999
    expect(cooldown.tryAcquire('session-a')).toBe(false)

    now = 2000
    expect(cooldown.tryAcquire('session-a')).toBe(true)
  })

  it('tracks cooldowns independently per key', () => {
    let now = 1000
    const cooldown = new ReactionCooldown(REACTION_COOLDOWN_MS, () => now)

    expect(cooldown.tryAcquire('session-a')).toBe(true)
    expect(cooldown.tryAcquire('session-b')).toBe(true)

    now = 1200
    expect(cooldown.tryAcquire('session-a')).toBe(false)
    expect(cooldown.tryAcquire('session-b')).toBe(false)
  })

  it('immediately resets a key when clear(key) is called', () => {
    const now = 1000
    const cooldown = new ReactionCooldown(REACTION_COOLDOWN_MS, () => now)

    expect(cooldown.tryAcquire('session-a')).toBe(true)
    expect(cooldown.tryAcquire('session-a')).toBe(false)

    cooldown.clear('session-a')
    expect(cooldown.tryAcquire('session-a')).toBe(true)
  })

  it('resets all keys when clearAll() is called', () => {
    const now = 1000
    const cooldown = new ReactionCooldown(REACTION_COOLDOWN_MS, () => now)

    expect(cooldown.tryAcquire('session-a')).toBe(true)
    expect(cooldown.tryAcquire('session-b')).toBe(true)

    cooldown.clearAll()
    expect(cooldown.tryAcquire('session-a')).toBe(true)
    expect(cooldown.tryAcquire('session-b')).toBe(true)
  })

  it('works deterministically with Vitest fake timers using the default clock', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))

    const cooldown = new ReactionCooldown()
    expect(cooldown.tryAcquire('session-a')).toBe(true)

    vi.advanceTimersByTime(499)
    expect(cooldown.tryAcquire('session-a')).toBe(false)

    vi.advanceTimersByTime(1)
    expect(cooldown.tryAcquire('session-a')).toBe(true)
  })
})
