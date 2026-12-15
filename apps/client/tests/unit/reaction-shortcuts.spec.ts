import { reactionSlotFromKeyEvent } from '$lib/reactions/reaction-shortcuts'
import { describe, expect, it } from 'vitest'

function keyEvent(overrides: Partial<Parameters<typeof reactionSlotFromKeyEvent>[0]> = {}) {
  return {
    code: 'Digit1',
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...overrides,
  }
}

describe('reaction shortcuts', () => {
  it('maps Digit1–Digit5 and Numpad1–Numpad5 to slots 0–4', () => {
    for (let index = 0; index < 5; index++) {
      const digit = index + 1
      expect(reactionSlotFromKeyEvent(keyEvent({ code: `Digit${digit}` }))).toBe(index)
      expect(reactionSlotFromKeyEvent(keyEvent({ code: `Numpad${digit}` }))).toBe(index)
    }
  })

  it('ignores non-reaction keys', () => {
    expect(reactionSlotFromKeyEvent(keyEvent({ code: 'Digit0' }))).toBeUndefined()
    expect(reactionSlotFromKeyEvent(keyEvent({ code: 'Digit6' }))).toBeUndefined()
    expect(reactionSlotFromKeyEvent(keyEvent({ code: 'Numpad0' }))).toBeUndefined()
    expect(reactionSlotFromKeyEvent(keyEvent({ code: 'KeyW' }))).toBeUndefined()
  })

  it('ignores repeated key events and modifier combinations', () => {
    expect(reactionSlotFromKeyEvent(keyEvent({ repeat: true }))).toBeUndefined()
    expect(reactionSlotFromKeyEvent(keyEvent({ ctrlKey: true }))).toBeUndefined()
    expect(reactionSlotFromKeyEvent(keyEvent({ metaKey: true }))).toBeUndefined()
    expect(reactionSlotFromKeyEvent(keyEvent({ altKey: true }))).toBeUndefined()
  })
})
