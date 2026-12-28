import type { ChatRoomKey, ChatRooms, ChatZone, DmNames, LastViewedAt, UnreadCounts } from '$lib/chat/chat-model'
import type { RoomConnection } from '$lib/network/room-connection'
import { appendMessage, clearUnread, dmRoomKey, ensureRoom, hasUnseenMessage, isRoomViewed, markRoomViewed, openRoomAfterZoneChange, peerOf, recordUnread, roomKeyOf, roomTitle, sortRooms, toChatMessage, totalUnread, zoneRoomKey } from '$lib/chat/chat-model'

/**
 * Reactive bridge between `RoomConnection` and the chat components. The rules (room keys, order,
 * the 200-message cap, unread DM counts) live in `chat-model.ts`; this only holds the values.
 * The history is in memory, and the room of a zone is kept after leaving it so that coming back
 * shows it again. `reset()` clears everything on a reload, a new join or a failed connection; an
 * automatic reconnection keeps it (ADR D4).
 */
function createChatState() {
  let rooms = $state<ChatRooms>({})
  let openRoom = $state<ChatRoomKey | undefined>()
  let currentZone = $state<ChatZone | undefined>()
  let membersOpen = $state(false)
  let messagesExpanded = $state(false)
  let busy = $state(false)
  let unread = $state<UnreadCounts>({})
  let lastViewedAt = $state<LastViewedAt>({})
  let dmNames = $state<DmNames>({})
  let connection: RoomConnection | undefined

  function clearActiveRoomUnread(): void {
    if (openRoom && isRoomViewed(membersOpen, messagesExpanded, openRoom, openRoom))
      unread = clearUnread(unread, openRoom)
  }

  function markActiveRoomViewed(): void {
    if (openRoom && isRoomViewed(membersOpen, messagesExpanded, openRoom, openRoom)) {
      const lastTimestamp = rooms[openRoom]?.at(-1)?.timestamp ?? 0
      lastViewedAt = markRoomViewed(lastViewedAt, openRoom, lastTimestamp)
    }
  }

  return {
    get rooms(): ChatRooms {
      return rooms
    },
    /** Unread direct-message counts by `dm:<peerSessionId>` room key. */
    get unread(): UnreadCounts {
      return unread
    },
    /** Total unread direct messages across all DM rooms. */
    get totalUnread(): number {
      return totalUnread(unread)
    },
    /** Unread direct-message count for one room (always 0 for global and zone rooms). */
    unreadOf(key: ChatRoomKey): number {
      return key.startsWith('dm:') ? (unread[key] ?? 0) : 0
    },
    /** Last viewed message timestamp by room key. */
    get lastViewedAt(): LastViewedAt {
      return lastViewedAt
    },
    /** Whether a room has a message newer than the last time its chat context was exited. */
    hasUnseen(key: ChatRoomKey): boolean {
      return hasUnseenMessage(rooms[key]?.at(-1), lastViewedAt, key)
    },
    /** Whether the sidebar is open; shared so unread DM counts clear only when actually visible. */
    get membersOpen(): boolean {
      return membersOpen
    },
    set membersOpen(value: boolean) {
      if (!value)
        markActiveRoomViewed()
      membersOpen = value
      clearActiveRoomUnread()
    },
    /** Whether the Messages accordion is open; shared so unread DM counts clear only when visible. */
    get messagesExpanded(): boolean {
      return messagesExpanded
    },
    set messagesExpanded(value: boolean) {
      if (busy) {
        markActiveRoomViewed()
        messagesExpanded = false
        return
      }
      if (!value)
        markActiveRoomViewed()
      messagesExpanded = value
      clearActiveRoomUnread()
    },
    /** Whether the local user is in Busy mode; blocks expanding Messages, opening rooms/DMs, sending and receiving. */
    get busy(): boolean {
      return busy
    },
    /** Updates the local Busy state, collapsing Messages when entering Busy. */
    setBusy(value: boolean): void {
      busy = value
      if (value)
        messagesExpanded = false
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
      const nextOpen = openRoomAfterZoneChange(openRoom, zone)
      if (nextOpen !== openRoom)
        markActiveRoomViewed()
      currentZone = zone
      openRoom = nextOpen
    },
    /** The room whose conversation is on screen; `undefined` while the list is. */
    get openRoom(): ChatRoomKey | undefined {
      return openRoom
    },
    open(key: ChatRoomKey): void {
      if (busy)
        return
      if (openRoom !== key)
        markActiveRoomViewed()
      openRoom = key
      clearActiveRoomUnread()
    },
    /** Opens the conversation with `peerSessionId` (creating it empty if new), with Messages expanded. */
    openDm(peerSessionId: string, name: string): void {
      if (busy)
        return
      const key = dmRoomKey(peerSessionId)
      if (openRoom !== key)
        markActiveRoomViewed()
      dmNames = { ...dmNames, [peerSessionId]: name }
      rooms = ensureRoom(rooms, key)
      openRoom = key
      messagesExpanded = true
      clearActiveRoomUnread()
    },
    back(): void {
      markActiveRoomViewed()
      openRoom = undefined
    },
    /**
     * Sends to the room `key` (global, the current zone's or a private one). The message shows only
     * once the server echoes it back; any other room is ignored here.
     */
    send(key: ChatRoomKey, text: string): void {
      if (busy)
        return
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
        if (busy)
          return
        // Remember who a private conversation is with, for when they are no longer on the roster.
        if (payload.scope === 'dm' && payload.fromSessionId !== roomConnection.sessionId)
          dmNames = { ...dmNames, [payload.fromSessionId]: payload.fromDisplayName }
        const key = roomKeyOf(payload, roomConnection.sessionId)
        const nextRooms = appendMessage(rooms, key, toChatMessage(payload))
        if (nextRooms !== rooms) {
          rooms = nextRooms
          const isOwn = payload.fromSessionId === roomConnection.sessionId
          const viewing = isRoomViewed(membersOpen, messagesExpanded, openRoom, key)
          unread = recordUnread(unread, key, isOwn, viewing)
        }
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
      membersOpen = false
      messagesExpanded = false
      busy = false
      unread = {}
      lastViewedAt = {}
      dmNames = {}
    },
  }
}

export const chatState = createChatState()
