import type { PrivateZone } from '@kangeikai/shared'
import { privateZoneAt } from '@kangeikai/shared'

/** Where a person is when they are in none of the map's zones. */
export const OPEN_FLOOR = 'Open floor'

/**
 * Where a person is: what to call the spot (`label`), the line it counts under in a summary (`group`)
 * and, inside a private zone, the id of that zone (`zoneId`; absent on the open floor).
 */
export interface Place {
  label: string
  group: string
  zoneId?: number
}

export function samePlace(a: Place | undefined, b: Place | undefined): boolean {
  return a?.label === b?.label && a?.group === b?.group && a?.zoneId === b?.zoneId
}

/**
 * Where a person is, for the People list (#342): the zone their position is in, else the open
 * floor, and nothing at all while their position is not known.
 */
export function placeOf(zones: readonly PrivateZone[], position: { x: number, y: number } | undefined): Place | undefined {
  if (!position)
    return undefined
  const zone = privateZoneAt(zones, position.x, position.y)
  return zone ? { label: zone.label, group: zone.group, zoneId: zone.id } : { label: OPEN_FLOOR, group: OPEN_FLOOR }
}
