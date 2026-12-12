import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('greetingState', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.resetModules()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the greeting, then takes it away by itself after a few seconds', async () => {
    const { GREETING_DURATION_MS, greetingState } = await import('$lib/ui/greeting-state.svelte')

    greetingState.show('Welcome back, Leo. 1 person is in')
    expect(greetingState.message).toBe('Welcome back, Leo. 1 person is in')

    vi.advanceTimersByTime(GREETING_DURATION_MS - 1)
    expect(greetingState.message).toBeDefined()
    vi.advanceTimersByTime(1)
    expect(greetingState.message).toBeUndefined()
  })

  it('goes away when dismissed, and the old timer does not clear a later greeting', async () => {
    const { GREETING_DURATION_MS, greetingState } = await import('$lib/ui/greeting-state.svelte')

    greetingState.show('first')
    greetingState.dismiss()
    expect(greetingState.message).toBeUndefined()

    vi.advanceTimersByTime(GREETING_DURATION_MS - 100)
    greetingState.show('second')
    vi.advanceTimersByTime(200)
    expect(greetingState.message).toBe('second')
  })
})
