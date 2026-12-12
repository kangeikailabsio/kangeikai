import { HOVER_DELAY_MS, HoverDelay, spotlightTarget, zoneNameShown } from '$lib/game/map/zone-hover'
import { describe, expect, it } from 'vitest'

const kitchen = { id: 44, name: 'kitchen', label: 'Kitchen', group: 'Kitchen', x: 0, y: 0, width: 100, height: 100 }
const desk = { id: 2, name: 'desk-01', label: 'Desk 1', group: 'Desks', x: 200, y: 0, width: 50, height: 50 }

describe('spotlightTarget', () => {
  it('is the zone under the mouse, over the zone the avatar is in', () => {
    expect(spotlightTarget({ hovered: desk, own: kitchen })).toBe(desk)
  })

  it('is the zone the avatar is in when the mouse is over no zone', () => {
    expect(spotlightTarget({ hovered: null, own: kitchen })).toBe(kitchen)
  })

  it('is the hovered zone when the avatar is in none', () => {
    expect(spotlightTarget({ hovered: desk, own: null })).toBe(desk)
  })

  it('is nothing when there is neither', () => {
    expect(spotlightTarget({ hovered: null, own: null })).toBeNull()
  })
})

describe('zoneNameShown', () => {
  it('is the name of a zone the mouse is over, when the avatar is not in it', () => {
    expect(zoneNameShown({ target: desk, own: null })).toBe(desk)
    expect(zoneNameShown({ target: desk, own: kitchen })).toBe(desk)
  })

  it('is nothing for the zone the avatar is in: they know where they are', () => {
    expect(zoneNameShown({ target: kitchen, own: kitchen })).toBeNull()
  })

  it('is nothing when nothing is spotlit', () => {
    expect(zoneNameShown({ target: null, own: kitchen })).toBeNull()
    expect(zoneNameShown({ target: null, own: null })).toBeNull()
  })
})

describe('hoverDelay', () => {
  it('does not settle on a zone until the mouse has stayed in it for the delay', () => {
    const delay = new HoverDelay()

    expect(delay.update(kitchen, 1000)).toBeNull()
    expect(delay.update(kitchen, 1000 + HOVER_DELAY_MS - 1)).toBeNull()
    expect(delay.update(kitchen, 1000 + HOVER_DELAY_MS)).toBe(kitchen)
  })

  it('lets go at once when the mouse leaves every zone', () => {
    const delay = new HoverDelay()
    delay.update(kitchen, 0)
    delay.update(kitchen, HOVER_DELAY_MS)

    expect(delay.update(null, HOVER_DELAY_MS + 1)).toBeNull()
  })

  it('does not flicker while the mouse crosses zones without stopping', () => {
    const delay = new HoverDelay()

    expect(delay.update(kitchen, 0)).toBeNull()
    expect(delay.update(desk, 100)).toBeNull()
    expect(delay.update(null, 200)).toBeNull()
    expect(delay.update(kitchen, 300)).toBeNull()
  })

  it('keeps the settled zone while the mouse moves to another, until that one has settled too', () => {
    const delay = new HoverDelay()
    delay.update(kitchen, 0)
    delay.update(kitchen, HOVER_DELAY_MS)

    expect(delay.update(desk, 500)).toBe(kitchen)
    expect(delay.update(desk, 500 + HOVER_DELAY_MS - 1)).toBe(kitchen)
    expect(delay.update(desk, 500 + HOVER_DELAY_MS)).toBe(desk)
  })

  it('starts over after the mouse left: coming back to the same zone waits again', () => {
    const delay = new HoverDelay()
    delay.update(kitchen, 0)
    delay.update(kitchen, HOVER_DELAY_MS)
    delay.update(null, 400)

    expect(delay.update(kitchen, 500)).toBeNull()
    expect(delay.update(kitchen, 500 + HOVER_DELAY_MS)).toBe(kitchen)
  })
})
