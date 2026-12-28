import type { ChatRoomKey, ChatRooms, ChatZone } from '$lib/chat/chat-model'
import type { RoomConnection } from '$lib/network/room-connection'
import { appendMessage, openRoomAfterZoneChange, roomKeyOf, roomTitle, sortRooms, toChatMessage, zoneRoomKey } from '$lib/chat/chat-model'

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
  let connection: RoomConnection | undefined

  return {
    get rooms(): ChatRooms {
      return rooms
    },
    /** The rooms to list: `global`, the room of the zone the person is in, then private ones. */
    get roomList() {
      return sortRooms(rooms, currentZone)
    },
    /** The title of a room, using the label of the current zone. */
    titleOf(key: ChatRoomKey): string {
      return roomTitle(key, currentZone)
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
    back(): void {
      openRoom = undefined
    },
    /**
     * Sends to the room `key` (global or the current zone's). The message shows only once the server
     * echoes it back; any other room is ignored here.
     */
    send(key: ChatRoomKey, text: string): void {
      if (key === 'global')
        connection?.sendChatMessage({ scope: 'global', text })
      else if (currentZone && key === zoneRoomKey(currentZone.id))
        connection?.sendChatMessage({ scope: 'zone', zoneId: currentZone.id, text })
    },
    /** Wires up to a freshly-joined room; call the returned function on leave/join-failure. */
    connect(roomConnection: RoomConnection): () => void {
      connection = roomConnection
      const off = roomConnection.onChatMessageReceived((payload) => {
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
    },
  }
}

export const chatState = createChatState()
