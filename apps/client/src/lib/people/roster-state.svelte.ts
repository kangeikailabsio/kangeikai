import type { RoomConnection } from '$lib/network/room-connection'
import type { Place } from '$lib/people/place'
import type { RosterPerson } from '$lib/people/roster'
import type { AvatarPresence, AvatarSpriteType, CharacterSelection, PrivateZone } from '@kangeikai/shared'
import { groupOrder } from '$lib/people/isotype'
import { placeOf } from '$lib/people/place'
import { samePerson, sortRoster } from '$lib/people/roster'

const LOCAL_SESSION_ID = 'local'

/**
 * Reactive bridge between `RoomConnection` (event-driven, one callback per remote
 * add/change/remove) and `members-sidebar.svelte` — unlike `video-overlay-state.svelte.ts`
 * this isn't refreshed every frame, since a roster list has no reason to be frame-driven.
 */
function createRosterState() {
  let localName = $state('')
  let localPresence = $state<AvatarPresence>('available')
  let localSpriteType = $state<AvatarSpriteType>('man')
  let localCharacterSelection = $state<CharacterSelection | undefined>()
  let localPlace = $state<Place | undefined>()
  let hasLocal = $state(false)
  let remote = $state<RosterPerson[]>([])
  // Not reactive: the places are what the list shows, and they only change when they change.
  let zones: readonly PrivateZone[] = []
  let lineOrder = $state<string[]>(groupOrder([]))
  const positions = new Map<string, { x: number, y: number }>()

  return {
    get people(): RosterPerson[] {
      const local: RosterPerson[] = hasLocal
        ? [{ sessionId: LOCAL_SESSION_ID, name: localName, presence: localPresence, spriteType: localSpriteType, characterSelection: localCharacterSelection, place: localPlace, isLocal: true }]
        : []
      return sortRoster([...local, ...remote])
    },
    setLocalName(name: string): void {
      localName = name
      hasLocal = true
    },
    setLocalPresence(presence: AvatarPresence): void {
      localPresence = presence
    },
    /** Drives the local person's icon in the avatar profile panel (issue #127). */
    setLocalSpriteType(spriteType: AvatarSpriteType): void {
      localSpriteType = spriteType
    },
    /** The local person's customised character, if they made one: their portrait draws it. */
    setLocalCharacterSelection(selection: CharacterSelection | undefined): void {
      localCharacterSelection = selection
    },
    /** The order of the isotype block's lines, from the map's zones. */
    get lineOrder(): readonly string[] {
      return lineOrder
    },
    /** The local person's place, from the scene each time it changes. */
    setLocalPlace(place: Place | undefined): void {
      localPlace = place
    },
    /** The map's zones, to name where each remote person is; names the ones already here. */
    setZones(next: readonly PrivateZone[]): void {
      zones = next
      lineOrder = groupOrder(next)
      remote = remote.map(person => ({ ...person, place: placeOf(zones, positions.get(person.sessionId)) }))
    },
    /** Wires up to a freshly-joined room; call the returned function on leave/join-failure. */
    connect(roomConnection: RoomConnection): () => void {
      const offAdd = roomConnection.onRemoteAvatarAdd((sessionId, avatar) => {
        positions.set(sessionId, avatar)
        remote = [
          ...remote.filter(person => person.sessionId !== sessionId),
          { sessionId, name: avatar.displayName, presence: avatar.presence, spriteType: avatar.spriteType, characterSelection: avatar.characterSelection, place: placeOf(zones, avatar), isLocal: false },
        ]
      })
      const offChange = roomConnection.onRemoteAvatarChange((sessionId, avatar) => {
        const index = remote.findIndex(person => person.sessionId === sessionId)
        if (index === -1)
          return
        positions.set(sessionId, avatar)
        const next = { ...remote[index], name: avatar.displayName, presence: avatar.presence, spriteType: avatar.spriteType, characterSelection: avatar.characterSelection, place: placeOf(zones, avatar) }
        // Every step reports here; only a change to what the list shows is worth redrawing it.
        if (!samePerson(remote[index], next))
          remote = remote.with(index, next)
      })
      const offRemove = roomConnection.onRemoteAvatarRemove((sessionId) => {
        positions.delete(sessionId)
        remote = remote.filter(person => person.sessionId !== sessionId)
      })

      return () => {
        offAdd()
        offChange()
        offRemove()
      }
    },
    reset(): void {
      hasLocal = false
      localPlace = undefined
      positions.clear()
      remote = []
    },
  }
}

export const rosterState = createRosterState()
