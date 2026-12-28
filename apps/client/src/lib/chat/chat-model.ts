import type { OfficePayload } from '@kangeikai/shared'
import { chatTextSchema } from '@kangeikai/shared'
import * as v from 'valibot'

/** Most messages kept per room; the oldest go first (ADR D4). The history is ephemeral, in memory only. */
export const CHAT_HISTORY_LIMIT = 200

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

export interface ChatRoomSummary {
  key: ChatRoomKey
  lastMessage: ChatMessage | undefined
}

/** Zone id of a `zone:<id>` key, or `undefined` for any other key. */
function zoneIdOf(key: string): number | undefined {
  return key.startsWith('zone:') ? Number(key.slice('zone:'.length)) : undefined
}

/**
 * The rooms to list: `global` always first (even with no messages), then zones by id, then private
 * conversations by the time of their last message, newest first.
 */
export function sortRooms(rooms: ChatRooms): ChatRoomSummary[] {
  const summary = (key: ChatRoomKey): ChatRoomSummary => ({ key, lastMessage: rooms[key]?.at(-1) })
  const keys = Object.keys(rooms).filter(key => key !== GLOBAL_ROOM_KEY) as ChatRoomKey[]
  const zones = keys
    .filter(key => key.startsWith('zone:'))
    .sort((a, b) => (zoneIdOf(a) ?? 0) - (zoneIdOf(b) ?? 0))
  const dms = keys
    .filter(key => key.startsWith('dm:'))
    .sort((a, b) => (rooms[b]?.at(-1)?.timestamp ?? 0) - (rooms[a]?.at(-1)?.timestamp ?? 0))
  const ordered: ChatRoomKey[] = [GLOBAL_ROOM_KEY, ...zones, ...dms]
  return ordered.map(summary)
}

/** The title shown for a room. Only `global` has a fixed name; other rooms are named by their callers. */
export function roomTitle(key: ChatRoomKey): string {
  return key === GLOBAL_ROOM_KEY ? 'Global' : key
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
