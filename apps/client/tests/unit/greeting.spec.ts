import { greetingText } from '$lib/ui/greeting'
import { describe, expect, it } from 'vitest'

describe('greetingText', () => {
  it('says the person is the first one in when nobody else is', () => {
    expect(greetingText('Leo', 0)).toBe('Welcome back, Leo. You\'re the first one in.')
  })

  it('says one person is in, in the singular', () => {
    expect(greetingText('Leo', 1)).toBe('Welcome back, Leo. 1 person is in')
  })

  it('counts several others', () => {
    expect(greetingText('Leo', 4)).toBe('Welcome back, Leo. 4 people are in')
  })

  it('trims the name, and still greets someone whose name is blank', () => {
    expect(greetingText('  Leo ', 2)).toBe('Welcome back, Leo. 2 people are in')
    expect(greetingText('   ', 2)).toBe('Welcome back. 2 people are in')
  })
})
