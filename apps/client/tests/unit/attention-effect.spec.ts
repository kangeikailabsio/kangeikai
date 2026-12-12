import { attentionEffect } from '$lib/game/attention-effect'
import { describe, expect, it } from 'vitest'

describe('attentionEffect', () => {
  it('shakes the screen by default', () => {
    expect(attentionEffect({ reducedMotion: false })).toBe('shake')
  })

  it('shows a still highlight instead when the person asked for less motion: a shaking screen can make people ill', () => {
    expect(attentionEffect({ reducedMotion: true })).toBe('highlight')
  })
})
