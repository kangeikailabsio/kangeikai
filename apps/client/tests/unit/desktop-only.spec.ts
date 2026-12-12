import { DESKTOP_MIN_WIDTH, isDesktop } from '$lib/ui/desktop-only'
import { describe, expect, it } from 'vitest'

const mouse = { coarsePointer: false, canHover: true }
const touch = { coarsePointer: true, canHover: false }

describe('isDesktop', () => {
  it('is a wide screen with a mouse', () => {
    expect(isDesktop({ width: 1280, ...mouse })).toBe(true)
  })

  it('is not a phone, in portrait or landscape', () => {
    expect(isDesktop({ width: 390, ...touch })).toBe(false)
    expect(isDesktop({ width: 844, ...touch })).toBe(false)
  })

  it('is not a narrow window either: the media bar would be cut off', () => {
    expect(isDesktop({ width: DESKTOP_MIN_WIDTH - 1, ...mouse })).toBe(false)
    expect(isDesktop({ width: DESKTOP_MIN_WIDTH, ...mouse })).toBe(true)
  })

  it('is not a touch-only tablet, however wide: walking needs a keyboard and profiles need hover', () => {
    expect(isDesktop({ width: 1366, ...touch })).toBe(false)
  })

  it('is a laptop with a touch screen next to its mouse: the primary pointer decides', () => {
    expect(isDesktop({ width: 1440, coarsePointer: false, canHover: true })).toBe(true)
    expect(isDesktop({ width: 1440, coarsePointer: true, canHover: true })).toBe(true)
  })
})
