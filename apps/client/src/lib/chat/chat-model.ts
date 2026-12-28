import type { OfficePayload } from '@kangeikai/shared'
import { chatTextSchema } from '@kangeikai/shared'
import * as v from 'valibot'

/** Most messages kept per room; the oldest go first (ADR D4). The history is ephemeral, in memory only. */
export const CHAT_HISTORY_LIMIT = 200

/** Highest unread count shown verbatim on a badge; above this it displays `${UNREAD_BADGE_CAP}+`. */
export const UNREAD_BADGE_CAP = 99

/** The composer grows to this many lines, then scrolls inside itself. */
export const CHAT_TEXTAREA_MAX_LINES = 5

/** How close to the bottom (in px) the list must be for a new message to scroll it down. */
export const CHAT_NEAR_BOTTOM_PX = 48

export const GLOBAL_ROOM_KEY = 'global'

/** `global`, `zone:<id>` or `dm:<peerSessionId>`. */
export type ChatRoomKey = typeof GLOBAL_ROOM_KEY | `zone:${number}` | `dm:${string}`

export type ChatMessageReceived = OfficePayload<'chatMessageReceived'>

/** One message as the server delivered it. */
export interface ChatMessage {
  id: string
  fromSessionId: string
  fromDisplayName: string
  text: string
  timestamp: number
}

export type ChatRooms = Readonly<Record<string, readonly ChatMessage[]>>

/** Unread direct-message counts by `dm:<peerSessionId>` room key. */
export type UnreadCounts = Readonly<Record<string, number>>

/**
 * Whether a room is currently visible to the person: the sidebar is open, the Messages accordion is
 * expanded, and that room is the active one.
 */
export function isRoomViewed(
  membersOpen: boolean,
  messagesExpanded: boolean,
  openRoom: ChatRoomKey | undefined,
  roomKey: ChatRoomKey,
): boolean {
  return membersOpen && messagesExpanded && openRoom === roomKey
}

/** Returns `unread` with `roomKey` cleared (key removed). Never mutates; keeps the reference if already zero. */
export function clearUnread(unread: UnreadCounts, roomKey: ChatRoomKey): UnreadCounts {
  if (!(roomKey in unread))
    return unread
  const { [roomKey]: _removed, ...rest } = unread
  return rest
}

/**
 * Updates unread counts for a newly-delivered message. Only direct messages (`dm:`) from another
 * person are counted; global and zone messages are ignored. If the room is currently viewed, its
 * count is cleared instead of incremented. Never mutates.
 */
export function recordUnread(
  unread: UnreadCounts,
  roomKey: ChatRoomKey,
  isOwnMessage: boolean,
  isViewing: boolean,
): UnreadCounts {
  if (!roomKey.startsWith('dm:') || isOwnMessage)
    return unread
  if (isViewing)
    return clearUnread(unread, roomKey)
  return { ...unread, [roomKey]: (unread[roomKey] ?? 0) + 1 }
}

/** Total unread direct messages across all DM rooms. */
export function totalUnread(unread: UnreadCounts): number {
  let sum = 0
  for (const [key, count] of Object.entries(unread)) {
    if (key.startsWith('dm:') && count > 0)
      sum += count
  }
  return sum
}

/** Formats an unread count for a numeric badge: `1`–`99`, `99+` above the cap, or `undefined` at zero. */
export function formatUnreadBadge(count: number, cap: number = UNREAD_BADGE_CAP): string | undefined {
  if (count <= 0)
    return undefined
  return count > cap ? `${cap}+` : String(count)
}

/**
 * The room a delivered message belongs to. A private message lives in the room of the *other*
 * person, so the sender and the recipient each see it under their peer's session id.
 */
export function roomKeyOf(payload: ChatMessageReceived, localSessionId: string | undefined): ChatRoomKey {
  switch (payload.scope) {
    case 'global':
      return GLOBAL_ROOM_KEY
    case 'zone':
      return `zone:${payload.zoneId}`
    case 'dm':
      return `dm:${payload.fromSessionId === localSessionId ? payload.targetSessionId : payload.fromSessionId}`
  }
}

export function toChatMessage(payload: ChatMessageReceived): ChatMessage {
  return {
    id: payload.id,
    fromSessionId: payload.fromSessionId,
    fromDisplayName: payload.fromDisplayName,
    text: payload.text,
    timestamp: payload.timestamp,
  }
}

/**
 * Returns the rooms with `message` appended to `key`. A message whose id the room already has is
 * ignored, and past `CHAT_HISTORY_LIMIT` the oldest messages are dropped (FIFO). Never mutates.
 */
export function appendMessage(rooms: ChatRooms, key: ChatRoomKey, message: ChatMessage, limit: number = CHAT_HISTORY_LIMIT): ChatRooms {
  const current = rooms[key] ?? []
  if (current.some(existing => existing.id === message.id))
    return rooms
  return { ...rooms, [key]: [...current, message].slice(-limit) }
}

/** The private zone the local person is in, as far as the chat cares. */
export interface ChatZone {
  id: number
  label: string
}

export interface ChatRoomSummary {
  key: ChatRoomKey
  /** What to call the room: `Global`, the zone's label, or the key for a private conversation. */
  title: string
  lastMessage: ChatMessage | undefined
}

export function zoneRoomKey(zoneId: number): ChatRoomKey {
  return `zone:${zoneId}`
}

/**
 * The rooms to list: `global` always first (even with no messages), then the room of the zone the
 * person is in now (even with no messages), then private conversations by the time of their last
 * message, newest first. The rooms of other zones keep their history but are not listed (ADR D4).
 */
export function sortRooms(rooms: ChatRooms, currentZone?: ChatZone): ChatRoomSummary[] {
  const dms = Object.keys(rooms)
    .filter(key => key.startsWith('dm:')) as ChatRoomKey[]
  dms.sort((a, b) => (rooms[b]?.at(-1)?.timestamp ?? 0) - (rooms[a]?.at(-1)?.timestamp ?? 0))
  const ordered: ChatRoomKey[] = [GLOBAL_ROOM_KEY, ...(currentZone ? [zoneRoomKey(currentZone.id)] : []), ...dms]
  return ordered.map(key => ({ key, title: roomTitle(key, currentZone), lastMessage: rooms[key]?.at(-1) }))
}

/** The title shown for a room: `Global`, the label of the current zone's room, else the key itself. */
export function roomTitle(key: ChatRoomKey, currentZone?: ChatZone): string {
  if (key === GLOBAL_ROOM_KEY)
    return 'Global'
  return currentZone && key === zoneRoomKey(currentZone.id) ? currentZone.label : key
}

/**
 * The room to keep open when the person's zone changes: a zone room that is no longer the current
 * one closes (back to the list); anything else stays.
 */
export function openRoomAfterZoneChange(open: ChatRoomKey | undefined, currentZone?: ChatZone): ChatRoomKey | undefined {
  if (open?.startsWith('zone:') && open !== (currentZone ? zoneRoomKey(currentZone.id) : undefined))
    return undefined
  return open
}

/** Whether `text` may be sent: the same rule the server applies (not blank, within the limit). */
export function canSend(text: string): boolean {
  return v.safeParse(chatTextSchema, text).success
}

export type ComposerKeyAction = 'send' | 'ignore' | 'default'

/**
 * What a key press in the composer does. `Enter` sends (a blank message is swallowed so it does not
 * add a line); `Shift+Enter` and anything typed during IME composition keep the browser's behavior.
 */
export function composerKeyAction(event: { key: string, shiftKey: boolean, isComposing: boolean }, text: string): ComposerKeyAction {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing)
    return 'default'
  return canSend(text) ? 'send' : 'ignore'
}

export interface ComposerMetrics {
  /** `scrollHeight` of the textarea at `height: auto`, padding included. */
  scrollHeight: number
  lineHeight: number
  /** Top plus bottom padding. */
  paddingY: number
  maxLines?: number
}

/** The height for the composer: one line at least, `maxLines` at most, scrolling inside beyond that. */
export function composerHeight({ scrollHeight, lineHeight, paddingY, maxLines = CHAT_TEXTAREA_MAX_LINES }: ComposerMetrics): { height: number, scrollable: boolean } {
  const min = lineHeight + paddingY
  const max = lineHeight * maxLines + paddingY
  return { height: Math.min(Math.max(scrollHeight, min), max), scrollable: scrollHeight > max }
}

/** Whether the message list is at (or within `threshold` px of) its bottom. */
export function isNearBottom(
  { scrollTop, clientHeight, scrollHeight }: { scrollTop: number, clientHeight: number, scrollHeight: number },
  threshold: number = CHAT_NEAR_BOTTOM_PX,
): boolean {
  return scrollHeight - scrollTop - clientHeight <= threshold
}
