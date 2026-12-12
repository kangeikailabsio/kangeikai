import type { PrivateZone } from '@kangeikai/shared'
import { privateZoneAt } from '@kangeikai/shared'

/** Where a person is when they are in none of the map's zones. */
export const OPEN_FLOOR = 'Open floor'

/**
 * The name of the place a person is in, for the People list (#342): the label of the zone their
 * position is in, else the open floor, and nothing at all while their position is not known.
 */
export function placeOf(zones: readonly PrivateZone[], position: { x: number, y: number } | undefined): string | undefined {
  if (!position)
    return undefined
  return privateZoneAt(zones, position.x, position.y)?.label ?? OPEN_FLOOR
}
