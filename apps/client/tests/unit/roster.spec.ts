import type { RosterPerson } from '$lib/people/roster'
import { samePerson, sortRoster } from '$lib/people/roster'
import { describe, expect, it } from 'vitest'

function person(overrides: Partial<RosterPerson>): RosterPerson {
  return {
    sessionId: 'session',
    name: 'Name',
    presence: 'available',
    isLocal: false,
    spriteType: 'man',
    ...overrides,
  }
}

describe('sortRoster', () => {
  it('pins the local person first regardless of presence', () => {
    const local = person({ sessionId: 'local', name: 'Zed', isLocal: true, presence: 'busy' })
    const available = person({ sessionId: 'a', name: 'Amy', presence: 'available' })

    const result = sortRoster([available, local])

    expect(result.map(p => p.sessionId)).toEqual(['local', 'a'])
  })

  it('groups everyone else with available before busy', () => {
    const busy = person({ sessionId: 'b', name: 'Bea', presence: 'busy' })
    const available = person({ sessionId: 'a', name: 'Amy', presence: 'available' })

    const result = sortRoster([busy, available])

    expect(result.map(p => p.sessionId)).toEqual(['a', 'b'])
  })

  it('sorts alphabetically, case-insensitively, within a presence group', () => {
    const bob = person({ sessionId: 'bob', name: 'bob', presence: 'available' })
    const alice = person({ sessionId: 'alice', name: 'Alice', presence: 'available' })

    const result = sortRoster([bob, alice])

    expect(result.map(p => p.sessionId)).toEqual(['alice', 'bob'])
  })

  it('returns an empty list unchanged', () => {
    expect(sortRoster([])).toEqual([])
  })
})

describe('samePerson', () => {
  it('is true for the same details, even when the character is a different object', () => {
    const selection = { body: 1, eyes: 1, outfit: { style: 1, variant: 1 }, hairstyle: { style: 1, variant: 1 }, accessory: null }

    expect(samePerson(person({ characterSelection: selection }), person({ characterSelection: { ...selection } }))).toBe(true)
  })

  it('is false when anything the list shows differs', () => {
    expect(samePerson(person({}), person({ name: 'Other' }))).toBe(false)
    expect(samePerson(person({}), person({ presence: 'busy' }))).toBe(false)
    expect(samePerson(person({}), person({ spriteType: 'woman' }))).toBe(false)
    expect(samePerson(person({}), person({ place: { label: 'Kitchen', group: 'Kitchen' } }))).toBe(false)
    expect(samePerson(person({}), person({ sessionId: 'other' }))).toBe(false)
    expect(samePerson(person({}), person({ characterSelection: { body: 2, eyes: 1, outfit: { style: 1, variant: 1 }, hairstyle: { style: 1, variant: 1 }, accessory: null } }))).toBe(false)
  })
})
