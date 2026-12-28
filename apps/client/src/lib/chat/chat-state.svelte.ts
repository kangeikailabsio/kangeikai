import type { ChatRoomKey, ChatRooms, ChatZone, DmNames } from '$lib/chat/chat-model'
import type { RoomConnection } from '$lib/network/room-connection'
import { appendMessage, dmRoomKey, ensureRoom, openRoomAfterZoneChange, peerOf, roomKeyOf, roomTitle, sortRooms, toChatMessage, zoneRoomKey } from '$lib/chat/chat-model'

/**
 * Reactive bridge between `RoomConnection` and the chat components. The rules (room keys, order,
 * the 200-message cap) live in `chat-model.ts`; this only holds the values. The history is in
 * memory, and the room of a zone is kept after leaving it so that coming back shows it again.
 * `reset()` clears everything on a reload, a new join or a failed connection; an automatic
 * reconnection keeps it (ADR D4).
 */
function createChatState() {
  let rooms = $state<ChatRooms>({})
  let openRoom = $state<ChatRoomKey | undefined>()
  let currentZone = $state<ChatZone | undefined>()
  let dmNames = $state<DmNames>({})
  let messagesExpanded = $state(false)
  let connection: RoomConnection | undefined

  return {
    get rooms(): ChatRooms {
      return rooms
    },
    /** The rooms to list: `global`, the room of the zone the person is in, then private ones. */
    get roomList() {
      return sortRooms(rooms, currentZone, dmNames)
    },
    /** The title of a room, using the label of the current zone. */
    titleOf(key: ChatRoomKey): string {
      return roomTitle(key, currentZone, dmNames)
    },
    /** Follows the local person's place: the zone's room appears on entering and goes away on leaving. */
    setZone(zone: ChatZone | undefined): void {
      currentZone = zone
      openRoom = openRoomAfterZoneChange(openRoom, zone)
    },
    /** The room whose conversation is on screen; `undefined` while the list is. */
    get openRoom(): ChatRoomKey | undefined {
      return openRoom
    },
    open(key: ChatRoomKey): void {
      openRoom = key
    },
    /** Whether the Messages accordion is open; shared so a profile or a People row can open it. */
    get messagesExpanded(): boolean {
      return messagesExpanded
    },
    set messagesExpanded(value: boolean) {
      messagesExpanded = value
    },
    /** Opens the conversation with `peerSessionId` (creating it empty if new), with Messages expanded. */
    openDm(peerSessionId: string, name: string): void {
      const key = dmRoomKey(peerSessionId)
      dmNames = { ...dmNames, [peerSessionId]: name }
      rooms = ensureRoom(rooms, key)
      openRoom = key
      messagesExpanded = true
    },
    back(): void {
      openRoom = undefined
    },
    /**
     * Sends to the room `key` (global, the current zone's or a private one). The message shows only
     * once the server echoes it back; any other room is ignored here.
     */
    send(key: ChatRoomKey, text: string): void {
      const peer = peerOf(key)
      if (peer !== undefined)
        connection?.sendChatMessage({ scope: 'dm', targetSessionId: peer, text })
      else if (key === 'global')
        connection?.sendChatMessage({ scope: 'global', text })
      else if (currentZone && key === zoneRoomKey(currentZone.id))
        connection?.sendChatMessage({ scope: 'zone', zoneId: currentZone.id, text })
    },
    /** Wires up to a freshly-joined room; call the returned function on leave/join-failure. */
    connect(roomConnection: RoomConnection): () => void {
      connection = roomConnection
      const off = roomConnection.onChatMessageReceived((payload) => {
        // Remember who a private conversation is with, for when they are no longer on the roster.
        if (payload.scope === 'dm' && payload.fromSessionId !== roomConnection.sessionId)
          dmNames = { ...dmNames, [payload.fromSessionId]: payload.fromDisplayName }
        rooms = appendMessage(rooms, roomKeyOf(payload, roomConnection.sessionId), toChatMessage(payload))
      })
      return () => {
        off()
        if (connection === roomConnection)
          connection = undefined
      }
    },
    reset(): void {
      rooms = {}
      openRoom = undefined
      currentZone = undefined
      dmNames = {}
      messagesExpanded = false
    },
  }
}

export const chatState = createChatState()
