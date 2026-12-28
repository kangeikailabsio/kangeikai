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

/** Timestamp of the last message present when the user exited each channel's chat context. */
export type LastViewedAt = Readonly<Record<string, number>>

/**
 * Records `timestamp` as the last viewed message time for `roomKey` (never moving backwards).
 * Non-positive timestamps are ignored when no entry exists yet. Never mutates.
 */
export function markRoomViewed(lastViewedAt: LastViewedAt, roomKey: ChatRoomKey, timestamp: number): LastViewedAt {
  const previous = lastViewedAt[roomKey]
  if (previous !== undefined && timestamp <= previous)
    return lastViewedAt
  if (previous === undefined && timestamp <= 0)
    return lastViewedAt
  return { ...lastViewedAt, [roomKey]: timestamp }
}

/**
 * Whether a channel has a message newer than the last time the user exited its chat context.
 * Returns `false` when the room has no messages.
 */
export function hasUnseenMessage(
  lastMessage: ChatMessage | undefined,
  lastViewedAt: LastViewedAt,
  roomKey: ChatRoomKey,
): boolean {
  if (!lastMessage)
    return false
  return lastMessage.timestamp > (lastViewedAt[roomKey] ?? 0)
}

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

/** Names of the people behind `dm:` rooms, by session id: a room outlives the person on the roster. */
export type DmNames = Readonly<Record<string, string>>

export function dmRoomKey(peerSessionId: string): ChatRoomKey {
  return `dm:${peerSessionId}`
}

/** The other person's session id of a `dm:<id>` key, or `undefined` for any other key. */
export function peerOf(key: ChatRoomKey): string | undefined {
  return key.startsWith('dm:') ? key.slice('dm:'.length) : undefined
}

/** Returns the rooms with an (empty) room for `key` when it has none. Never mutates. */
export function ensureRoom(rooms: ChatRooms, key: ChatRoomKey): ChatRooms {
  return key in rooms ? rooms : { ...rooms, [key]: [] }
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
export function sortRooms(rooms: ChatRooms, currentZone?: ChatZone, dmNames: DmNames = {}): ChatRoomSummary[] {
  const dms = Object.keys(rooms)
    .filter(key => key.startsWith('dm:')) as ChatRoomKey[]
  dms.sort((a, b) => (rooms[b]?.at(-1)?.timestamp ?? 0) - (rooms[a]?.at(-1)?.timestamp ?? 0))
  const ordered: ChatRoomKey[] = [GLOBAL_ROOM_KEY, ...(currentZone ? [zoneRoomKey(currentZone.id)] : []), ...dms]
  return ordered.map(key => ({ key, title: roomTitle(key, currentZone, dmNames), lastMessage: rooms[key]?.at(-1) }))
}

/** The title shown for a room: `Global`, the label of the current zone's room, the other person's name for a private one, else the key itself. */
export function roomTitle(key: ChatRoomKey, currentZone?: ChatZone, dmNames: DmNames = {}): string {
  if (key === GLOBAL_ROOM_KEY)
    return 'Global'
  const peer = peerOf(key)
  if (peer !== undefined)
    return dmNames[peer] ?? 'Private message'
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

/** Whether a private conversation can take a new message: `open`, or why not. */
export type DmStatus = 'open' | 'busy' | 'offline' | 'reconnecting'

/**
 * The state of a private conversation. Our own connection comes first (nothing goes out while it
 * is down), then the other person being gone from the roster, then them being busy.
 */
export function dmStatus(
  peerSessionId: string,
  people: readonly { sessionId: string, presence: string, isLocal: boolean }[],
  connection: string,
): DmStatus {
  if (connection !== 'connected')
    return 'reconnecting'
  const peer = people.find(person => !person.isLocal && person.sessionId === peerSessionId)
  if (!peer)
    return 'offline'
  return peer.presence === 'busy' ? 'busy' : 'open'
}

/** The warning shown over a private conversation that cannot take messages, or `undefined` when it can. */
export function dmNotice(status: DmStatus, name: string): string | undefined {
  switch (status) {
    case 'open':
      return undefined
    case 'busy':
      return `${name} is busy. You can read the conversation, but not send messages.`
    case 'offline':
      return `${name} is offline. You can read the conversation, but not send messages.`
    case 'reconnecting':
      return 'Reconnecting… You cannot send messages until the connection is back.'
  }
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
