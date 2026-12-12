import { OPEN_FLOOR, placeOf } from '$lib/people/place'
import { describe, expect, it } from 'vitest'

const zones = [
  { id: 1, name: 'desk-01', label: 'Desk 1', x: 0, y: 0, width: 100, height: 100 },
  { id: 2, name: 'kitchen', label: 'Kitchen', x: 200, y: 0, width: 100, height: 100 },
]

describe('placeOf', () => {
  it('is the label of the zone the point is in', () => {
    expect(placeOf(zones, { x: 50, y: 50 })).toBe('Desk 1')
    expect(placeOf(zones, { x: 250, y: 50 })).toBe('Kitchen')
  })

  it('is the open floor outside every zone', () => {
    expect(placeOf(zones, { x: 150, y: 50 })).toBe(OPEN_FLOOR)
    expect(placeOf([], { x: 50, y: 50 })).toBe(OPEN_FLOOR)
  })

  it('is nothing while the position is not known', () => {
    expect(placeOf(zones, undefined)).toBeUndefined()
  })
})
