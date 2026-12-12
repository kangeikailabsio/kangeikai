import type { RosterPerson } from '$lib/people/roster'
import { groupOrder, MAX_SLOTS, OVERFLOW_SLOTS, placeLines } from '$lib/people/isotype'
import { OPEN_FLOOR } from '$lib/people/place'
import { describe, expect, it } from 'vitest'

function person(id: string, group: string | undefined, presence: 'available' | 'busy' = 'available'): RosterPerson {
  return { sessionId: id, name: id, presence, isLocal: false, spriteType: 'man', place: group ? { label: group, group } : undefined }
}

const zone = (name: string, group: string) => ({ id: 1, name, label: name, group, x: 0, y: 0, width: 1, height: 1 })
const ORDER = ['Kitchen', 'Game room', 'Desks', OPEN_FLOOR]

describe('groupOrder', () => {
  it('puts each room first in map order, then the groups several zones share, then the open floor', () => {
    const zones = [zone('desk-01', 'Desks'), zone('desk-02', 'Desks'), zone('kitchen', 'Kitchen'), zone('game room', 'Game room')]

    expect(groupOrder(zones)).toEqual(['Kitchen', 'Game room', 'Desks', OPEN_FLOOR])
  })

  it('is just the open floor when the map has no zones', () => {
    expect(groupOrder([])).toEqual([OPEN_FLOOR])
  })
})

describe('placeLines', () => {
  it('has a line per place that has someone, in the fixed order, with the count', () => {
    const lines = placeLines([person('a', OPEN_FLOOR), person('b', 'Kitchen'), person('c', 'Kitchen'), person('d', 'Desks')], ORDER)

    expect(lines.map(line => [line.group, line.count])).toEqual([['Kitchen', 2], ['Desks', 1], [OPEN_FLOOR, 1]])
  })

  it('has no line for an empty place, and none at all for nobody', () => {
    expect(placeLines([person('a', 'Kitchen')], ORDER).map(line => line.group)).toEqual(['Kitchen'])
    expect(placeLines([], ORDER)).toEqual([])
  })

  it('does not count a person whose place is not known yet', () => {
    expect(placeLines([person('a', undefined), person('b', 'Kitchen')], ORDER).map(line => [line.group, line.count])).toEqual([['Kitchen', 1]])
  })

  it('draws one figure per person, busy ones as busy', () => {
    const [line] = placeLines([person('a', 'Kitchen'), person('b', 'Kitchen', 'busy')], ORDER)

    expect(line.figures).toEqual(['available', 'busy'])
    expect(line.hidden).toBe(0)
  })

  it('keeps a group the order does not know, after the others', () => {
    expect(placeLines([person('a', 'Elsewhere'), person('b', 'Kitchen')], ORDER).map(line => line.group)).toEqual(['Kitchen', 'Elsewhere'])
  })

  it('draws every figure up to the cap', () => {
    const people = Array.from({ length: MAX_SLOTS }, (_, index) => person(`p${index}`, OPEN_FLOOR))
    const [line] = placeLines(people, ORDER)

    expect(line.figures).toHaveLength(MAX_SLOTS)
    expect(line.hidden).toBe(0)
  })

  it('past the cap, leaves room for the "+N" and counts the people it does not draw, never capping the count', () => {
    const people = Array.from({ length: 47 }, (_, index) => person(`p${index}`, OPEN_FLOOR))
    const [line] = placeLines(people, ORDER)

    expect(line.count).toBe(47)
    expect(line.figures).toHaveLength(MAX_SLOTS - OVERFLOW_SLOTS)
    expect(line.hidden).toBe(47 - (MAX_SLOTS - OVERFLOW_SLOTS))
  })
})
