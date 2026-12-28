import type { ChatRoomKey, ChatRooms } from '$lib/chat/chat-model'
import type { RoomConnection } from '$lib/network/room-connection'
import { appendMessage, GLOBAL_ROOM_KEY, roomKeyOf, sortRooms, toChatMessage } from '$lib/chat/chat-model'

/**
 * Reactive bridge between `RoomConnection` and the chat components. The rules (room keys, order,
 * the 200-message cap) live in `chat-model.ts`; this only holds the values. The history is in
 * memory: `reset()` clears it on a reload, a new join or a failed connection, and an automatic
 * reconnection keeps it (ADR D4).
 */
function createChatState() {
  let rooms = $state<ChatRooms>({})
  let openRoom = $state<ChatRoomKey | undefined>()
  let connection: RoomConnection | undefined

  return {
    get rooms(): ChatRooms {
      return rooms
    },
    /** The rooms to list, `global` first. */
    get roomList() {
      return sortRooms(rooms)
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
    /** Sends to the global room. The message shows only once the server echoes it back. */
    sendGlobal(text: string): void {
      connection?.sendChatMessage({ scope: GLOBAL_ROOM_KEY, text })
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
    },
  }
}

export const chatState = createChatState()
