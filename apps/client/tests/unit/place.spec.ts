import { OPEN_FLOOR, placeOf, samePlace } from '$lib/people/place'
import { describe, expect, it } from 'vitest'

const zones = [
  { id: 1, name: 'desk-01', label: 'Desk 1', group: 'Desks', x: 0, y: 0, width: 100, height: 100 },
  { id: 2, name: 'kitchen', label: 'Kitchen', group: 'Kitchen', x: 200, y: 0, width: 100, height: 100 },
]

describe('placeOf', () => {
  it('is the label of the zone the point is in', () => {
    expect(placeOf(zones, { x: 50, y: 50 })?.label).toBe('Desk 1')
    expect(placeOf(zones, { x: 250, y: 50 })?.label).toBe('Kitchen')
  })

  it('carries the group the zone counts under: every desk is in Desks', () => {
    expect(placeOf(zones, { x: 50, y: 50 })).toEqual({ label: 'Desk 1', group: 'Desks', zoneId: 1 })
  })

  it('carries the id of the zone, and none on the open floor', () => {
    expect(placeOf(zones, { x: 250, y: 50 })?.zoneId).toBe(2)
    expect(placeOf(zones, { x: 150, y: 50 })?.zoneId).toBeUndefined()
  })

  it('is the open floor outside every zone', () => {
    expect(placeOf(zones, { x: 150, y: 50 })).toEqual({ label: OPEN_FLOOR, group: OPEN_FLOOR })
    expect(placeOf([], { x: 50, y: 50 })).toEqual({ label: OPEN_FLOOR, group: OPEN_FLOOR })
  })

  it('is nothing while the position is not known', () => {
    expect(placeOf(zones, undefined)).toBeUndefined()
  })
})

describe('samePlace', () => {
  it('compares the label and the group, and two unknown places are the same', () => {
    expect(samePlace({ label: 'Desk 1', group: 'Desk 1' }, { label: 'Desk 1', group: 'Desk 1' })).toBe(true)
    expect(samePlace({ label: 'Desk 1', group: 'Desk 1' }, { label: 'Desk 2', group: 'Desk 2' })).toBe(false)
    expect(samePlace({ label: 'Desk 1', group: 'Desk 1' }, { label: 'Desk 1', group: 'Desks' })).toBe(false)
    expect(samePlace({ label: 'Desk', group: 'Desks', zoneId: 1 }, { label: 'Desk', group: 'Desks', zoneId: 2 })).toBe(false)
    expect(samePlace(undefined, undefined)).toBe(true)
    expect(samePlace(undefined, { label: 'Desk 1', group: 'Desk 1' })).toBe(false)
  })
})
