import type { PrivateZone, TiledSpaceObject } from '../src/private-zones'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findOverlappingZones, humanizeZoneName, privateZoneAt, resolvePrivateZones } from '../src/private-zones'

describe('resolvePrivateZones', () => {
  it('keeps objects flagged private: true', () => {
    const objects: TiledSpaceObject[] = [
      { id: 12, name: 'desk-01', x: 0, y: 0, width: 100, height: 100, properties: [{ name: 'private', value: true }] },
    ]
    expect(resolvePrivateZones(objects)).toEqual([{ id: 12, name: 'desk-01', label: 'Desk 1', group: 'Desk 1', x: 0, y: 0, width: 100, height: 100 }])
  })

  it('drops objects without the private property', () => {
    const objects: TiledSpaceObject[] = [{ id: 1, name: 'decoration', x: 0, y: 0, width: 10, height: 10 }]
    expect(resolvePrivateZones(objects)).toEqual([])
  })

  it('drops objects with private: false', () => {
    const objects: TiledSpaceObject[] = [
      { id: 2, name: 'not-private', x: 0, y: 0, width: 10, height: 10, properties: [{ name: 'private', value: false }] },
    ]
    expect(resolvePrivateZones(objects)).toEqual([])
  })

  it('returns an empty list for no objects', () => {
    expect(resolvePrivateZones([])).toEqual([])
  })

  it('takes the label from the label property of the Tiled object (issue #337)', () => {
    const objects: TiledSpaceObject[] = [
      { id: 43, name: 'reunion-room', x: 0, y: 0, width: 10, height: 10, properties: [{ name: 'label', value: 'Meeting room' }, { name: 'private', value: true }] },
    ]

    expect(resolvePrivateZones(objects)[0].label).toBe('Meeting room')
  })

  it('falls back to a readable version of the name when there is no label, or it is blank or not text', () => {
    const named = (properties: TiledSpaceObject['properties']): TiledSpaceObject => ({ id: 1, name: 'living room', x: 0, y: 0, width: 10, height: 10, properties })

    expect(resolvePrivateZones([named([{ name: 'private', value: true }])])[0].label).toBe('Living room')
    expect(resolvePrivateZones([named([{ name: 'private', value: true }, { name: 'label', value: '  ' }])])[0].label).toBe('Living room')
    expect(resolvePrivateZones([named([{ name: 'private', value: true }, { name: 'label', value: 7 }])])[0].label).toBe('Living room')
  })
})

describe('zone group (issue #345)', () => {
  const zone = (properties: TiledSpaceObject['properties']): TiledSpaceObject => ({ id: 1, name: 'desk-01', x: 0, y: 0, width: 10, height: 10, properties })

  it('takes the group from the group property: desks count together in a summary', () => {
    const [resolved] = resolvePrivateZones([zone([{ name: 'private', value: true }, { name: 'label', value: 'Desk 1' }, { name: 'group', value: 'Desks' }])])

    expect(resolved.label).toBe('Desk 1')
    expect(resolved.group).toBe('Desks')
  })

  it('falls back to the label when there is no group, or it is blank or not text', () => {
    const labelled = { name: 'label', value: 'Kitchen' }

    expect(resolvePrivateZones([zone([{ name: 'private', value: true }, labelled])])[0].group).toBe('Kitchen')
    expect(resolvePrivateZones([zone([{ name: 'private', value: true }, labelled, { name: 'group', value: '  ' }])])[0].group).toBe('Kitchen')
    expect(resolvePrivateZones([zone([{ name: 'private', value: true }, labelled, { name: 'group', value: 3 }])])[0].group).toBe('Kitchen')
  })
})

describe('humanizeZoneName', () => {
  it('spells out an authoring id: separators become spaces, leading zeros go, the first letter is a capital', () => {
    expect(humanizeZoneName('desk-01')).toBe('Desk 1')
    expect(humanizeZoneName('reunion-room')).toBe('Reunion room')
    expect(humanizeZoneName('living room')).toBe('Living room')
    expect(humanizeZoneName('game_room_10')).toBe('Game room 10')
  })

  it('leaves a name that is already readable alone', () => {
    expect(humanizeZoneName('Kitchen')).toBe('Kitchen')
  })

  it('names a zone with no name at all', () => {
    expect(humanizeZoneName('')).toBe('Private area')
    expect(humanizeZoneName('  -- ')).toBe('Private area')
  })
})

describe('privateZoneAt', () => {
  const zones = [
    { id: 1, name: 'desk-01', x: 0, y: 0, width: 100, height: 100 },
    { id: 2, name: 'meeting-room', x: 200, y: 0, width: 100, height: 100 },
  ]

  it('returns the zone for a point inside its bounds', () => {
    expect(privateZoneAt(zones, 50, 50)).toEqual(zones[0])
    expect(privateZoneAt(zones, 250, 50)).toEqual(zones[1])
  })

  it('treats bounds as inclusive of the zone edges', () => {
    expect(privateZoneAt(zones, 0, 0)).toEqual(zones[0])
    expect(privateZoneAt(zones, 100, 100)).toEqual(zones[0])
  })

  it('returns null outside every zone', () => {
    expect(privateZoneAt(zones, 150, 50)).toBeNull()
  })

  it('returns null when there are no zones', () => {
    expect(privateZoneAt([], 50, 50)).toBeNull()
  })
})

describe('findOverlappingZones (issue #280)', () => {
  const zone = (id: number, x: number, y: number, width: number, height: number): PrivateZone => ({ id, name: `zone-${id}`, x, y, width, height })

  it('finds nothing for no zones, one zone or disjoint zones', () => {
    expect(findOverlappingZones([])).toEqual([])
    expect(findOverlappingZones([zone(1, 0, 0, 10, 10)])).toEqual([])
    expect(findOverlappingZones([zone(1, 0, 0, 10, 10), zone(2, 20, 0, 10, 10), zone(3, 0, 20, 10, 10)])).toEqual([])
  })

  it('does not count zones that only share an edge or a corner', () => {
    expect(findOverlappingZones([zone(1, 0, 0, 10, 10), zone(2, 10, 0, 10, 10), zone(3, 10, 10, 10, 10)])).toEqual([])
  })

  it('reports each overlapping pair once, including a zone inside another', () => {
    const a = zone(1, 0, 0, 100, 100)
    const b = zone(2, 50, 50, 100, 100)
    const c = zone(3, 10, 10, 5, 5)
    const far = zone(4, 500, 500, 10, 10)

    expect(findOverlappingZones([a, b, c, far])).toEqual([[a, b], [a, c]])
  })
})

describe('the real map', () => {
  const map = JSON.parse(readFileSync(new URL('../assets/maps/welcome/map.tmj', import.meta.url), 'utf-8')) as { layers: { name: string, objects?: TiledSpaceObject[] }[] }
  const zones = resolvePrivateZones(map.layers.find(layer => layer.name === 'spaces')?.objects ?? [])

  it('has private zones to check', () => {
    expect(zones.length).toBeGreaterThan(0)
  })

  it('names every private zone with a label written in the map, not guessed from its id (issue #337)', () => {
    const objects = (map.layers.find(layer => layer.name === 'spaces')?.objects ?? []).filter(object => object.properties?.some(property => property.name === 'private' && property.value === true))
    const unlabelled = objects.filter(object => !object.properties?.some(property => property.name === 'label' && typeof property.value === 'string' && property.value.trim() !== ''))

    expect(unlabelled.map(object => `${object.name} (#${object.id})`)).toEqual([])
  })

  it('puts every private zone in a group written in the map: the desks together, each room on its own (issue #345)', () => {
    const objects = (map.layers.find(layer => layer.name === 'spaces')?.objects ?? []).filter(object => object.properties?.some(property => property.name === 'private' && property.value === true))
    const ungrouped = objects.filter(object => !object.properties?.some(property => property.name === 'group' && typeof property.value === 'string' && property.value.trim() !== ''))

    expect(ungrouped.map(object => `${object.name} (#${object.id})`)).toEqual([])
    expect(new Set(zones.filter(zone => zone.name.startsWith('desk-')).map(zone => zone.group))).toEqual(new Set(['Desks']))
    expect(zones.filter(zone => !zone.name.startsWith('desk-')).every(zone => zone.group === zone.label)).toBe(true)
  })

  it('gives no two private zones the same label: the name on the map must tell them apart', () => {
    const labels = zones.map(zone => zone.label)

    expect(new Set(labels).size).toBe(labels.length)
  })

  it('has no two private zones that overlap (privateZoneAt would pick one silently)', () => {
    const overlapping = findOverlappingZones(zones).map(([a, b]) => `${a.name} (#${a.id}) overlaps ${b.name} (#${b.id})`)

    expect(overlapping).toEqual([])
  })
})
