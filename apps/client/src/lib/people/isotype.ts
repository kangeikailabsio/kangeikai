import type { RosterPerson } from '$lib/people/roster'
import type { Presence } from '$lib/ui/presence-figure'
import type { PrivateZone } from '@kangeikai/shared'
import { OPEN_FLOOR } from '$lib/people/place'

/** Figures in a row of the isotype block: what fits the People rail at 14px with a 4px gap. */
export const FIGURES_PER_ROW = 11
/** A line shows at most this many rows, so the block's height is bounded (#345). */
export const MAX_ROWS = 3
export const MAX_SLOTS = FIGURES_PER_ROW * MAX_ROWS
/** Past the cap, the "+N" takes this many slots at the end of the last row: "+16" does not fit one 14px slot. */
export const OVERFLOW_SLOTS = 2

export interface IsotypeLine {
  group: string
  /** Everyone in the place: never capped. */
  count: number
  figures: Presence[]
  /** People the line does not draw, shown as "+N": 0 until the line is past the cap. */
  hidden: number
}

/**
 * The order of the lines: each room first, in map order, then the groups several zones share
 * (the desks), then the open floor.
 */
export function groupOrder(zones: readonly PrivateZone[]): string[] {
  const zonesPerGroup = new Map<string, number>()
  for (const zone of zones)
    zonesPerGroup.set(zone.group, (zonesPerGroup.get(zone.group) ?? 0) + 1)
  const groups = [...zonesPerGroup.keys()]
  return [...groups.filter(group => zonesPerGroup.get(group) === 1), ...groups.filter(group => zonesPerGroup.get(group)! > 1), OPEN_FLOOR]
}

/**
 * The lines of the isotype block: one per place that has someone, in `order`, with a figure per
 * person (busy ones drawn as busy), capped at three rows with the rest counted as hidden. A person
 * whose place is not known yet is not counted.
 */
export function placeLines(people: readonly RosterPerson[], order: readonly string[]): IsotypeLine[] {
  const byGroup = new Map<string, RosterPerson[]>()
  for (const person of people) {
    if (!person.place)
      continue
    byGroup.set(person.place.group, [...(byGroup.get(person.place.group) ?? []), person])
  }

  const groups = [...order.filter(group => byGroup.has(group)), ...[...byGroup.keys()].filter(group => !order.includes(group))]
  return groups.map((group) => {
    const members = byGroup.get(group)!
    const drawn = members.length > MAX_SLOTS ? members.slice(0, MAX_SLOTS - OVERFLOW_SLOTS) : members
    return {
      group,
      count: members.length,
      figures: drawn.map((member): Presence => member.presence === 'busy' ? 'busy' : 'available'),
      hidden: members.length - drawn.length,
    }
  })
}
