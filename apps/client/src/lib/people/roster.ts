import type { Place } from '$lib/people/place'
import type { AvatarPresence, AvatarSpriteType, CharacterSelection } from '@kangeikai/shared'
import { samePlace } from '$lib/people/place'

export interface RosterPerson {
  sessionId: string
  name: string
  presence: AvatarPresence
  isLocal: boolean
  /** Drives the avatar icon in the profile panel opened by clicking this person (issue #127). */
  spriteType: AvatarSpriteType
  /** The customised character, when the person made one: the portrait draws it instead of the default sprite. */
  characterSelection?: CharacterSelection
  /** Where the person is (see `placeOf`); absent while their position is not known. */
  place?: Place
}

/**
 * Whether two entries show the same thing. Remote avatars report every step they take, and most
 * reports change nothing the list shows, so the roster ignores those instead of redrawing.
 */
export function samePerson(a: RosterPerson, b: RosterPerson): boolean {
  return a.sessionId === b.sessionId
    && a.name === b.name
    && a.presence === b.presence
    && a.isLocal === b.isLocal
    && a.spriteType === b.spriteType
    && samePlace(a.place, b.place)
    && JSON.stringify(a.characterSelection) === JSON.stringify(b.characterSelection)
}

/**
 * Local first (there's only ever one), then everyone else grouped by presence — available
 * before busy — alphabetical within each group.
 */
export function sortRoster(people: RosterPerson[]): RosterPerson[] {
  const local = people.filter(person => person.isLocal)
  const others = [...people.filter(person => !person.isLocal)].sort((a, b) => {
    if (a.presence !== b.presence) {
      return a.presence === 'available' ? -1 : 1
    }
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  })

  return [...local, ...others]
}
