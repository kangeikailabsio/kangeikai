import type { ChatMessage, ChatMessageReceived, ChatRooms } from '$lib/chat/chat-model'
import { appendMessage, canSend, CHAT_HISTORY_LIMIT, clearUnread, composerHeight, composerKeyAction, dmNotice, dmRoomKey, dmStatus, ensureRoom, formatUnreadBadge, hasUnseenMessage, isNearBottom, isRoomViewed, markRoomViewed, openRoomAfterZoneChange, peerOf, recordUnread, roomKeyOf, roomTitle, sortRooms, toChatMessage, totalUnread, UNREAD_BADGE_CAP, zoneRoomKey } from '$lib/chat/chat-model'
import { CHAT_MAX_MESSAGE_LENGTH } from '@kangeikai/shared'
import { describe, expect, it } from 'vitest'

function message(id: string, timestamp = 1, text = 'hi'): ChatMessage {
  return { id, fromSessionId: 'a', fromDisplayName: 'Ana', text, timestamp }
}

const base = { id: 'm1', fromSessionId: 'a', fromDisplayName: 'Ana', text: 'hi', timestamp: 5 }

describe('roomKeyOf', () => {
  it('names the room by scope', () => {
    expect(roomKeyOf({ ...base, scope: 'global' }, 'me')).toBe('global')
    expect(roomKeyOf({ ...base, scope: 'zone', zoneId: 3 }, 'me')).toBe('zone:3')
  })

  it('files a private message under the other person', () => {
    const received: ChatMessageReceived = { ...base, scope: 'dm', targetSessionId: 'me' }
    expect(roomKeyOf(received, 'me')).toBe('dm:a')
    expect(roomKeyOf({ ...received, fromSessionId: 'me', targetSessionId: 'b' }, 'me')).toBe('dm:b')
  })
})

describe('toChatMessage', () => {
  it('keeps only what a message shows', () => {
    expect(toChatMessage({ ...base, scope: 'zone', zoneId: 1 })).toEqual(base)
  })
})

describe('appendMessage', () => {
  it('appends without mutating', () => {
    const rooms: ChatRooms = {}
    const next = appendMessage(rooms, 'global', message('1'))
    expect(rooms).toEqual({})
    expect(next.global).toEqual([message('1')])
  })

  it('ignores an id the room already has', () => {
    const rooms = appendMessage({}, 'global', message('1'))
    expect(appendMessage(rooms, 'global', message('1'))).toBe(rooms)
  })

  it('drops the oldest past the limit, FIFO', () => {
    let rooms: ChatRooms = {}
    for (let index = 0; index < CHAT_HISTORY_LIMIT + 5; index++)
      rooms = appendMessage(rooms, 'global', message(String(index)))
    expect(rooms.global).toHaveLength(CHAT_HISTORY_LIMIT)
    expect(rooms.global[0].id).toBe('5')
    expect(rooms.global.at(-1)?.id).toBe(String(CHAT_HISTORY_LIMIT + 4))
  })

  it('keeps rooms apart', () => {
    const rooms = appendMessage(appendMessage({}, 'global', message('1')), 'zone:1', message('2'))
    expect(rooms.global).toHaveLength(1)
    expect(rooms['zone:1']).toHaveLength(1)
  })
})

describe('sortRooms', () => {
  const desk = { id: 2, label: 'Desk 2' }

  it('always lists global, even with nothing in it', () => {
    expect(sortRooms({})).toEqual([{ key: 'global', title: 'Global', lastMessage: undefined }])
  })

  it('puts global first, then the current zone, then private rooms by newest message', () => {
    let rooms: ChatRooms = {}
    rooms = appendMessage(rooms, 'dm:old', message('1', 10))
    rooms = appendMessage(rooms, 'zone:2', message('2', 1))
    rooms = appendMessage(rooms, 'dm:new', message('3', 20))
    rooms = appendMessage(rooms, 'global', message('5', 1))
    expect(sortRooms(rooms, desk).map(room => room.key)).toEqual(['global', 'zone:2', 'dm:new', 'dm:old'])
  })

  it('lists the current zone even before it has a message, titled by its label', () => {
    expect(sortRooms({}, desk)).toEqual([
      { key: 'global', title: 'Global', lastMessage: undefined },
      { key: 'zone:2', title: 'Desk 2', lastMessage: undefined },
    ])
  })

  it('hides the rooms of other zones but keeps their history', () => {
    const rooms = appendMessage({}, 'zone:7', message('1'))
    expect(sortRooms(rooms).map(room => room.key)).toEqual(['global'])
    expect(sortRooms(rooms, desk).map(room => room.key)).toEqual(['global', 'zone:2'])
    expect(sortRooms(rooms, { id: 7, label: 'Kitchen' })[1].lastMessage?.id).toBe('1')
  })

  it('carries the last message', () => {
    const rooms = appendMessage(appendMessage({}, 'global', message('1')), 'global', message('2'))
    expect(sortRooms(rooms)[0].lastMessage?.id).toBe('2')
  })

  it('treats a room with no messages as the oldest private one', () => {
    const rooms: ChatRooms = { 'dm:empty': [], 'dm:full': [message('1', 3)] }
    expect(sortRooms(rooms).map(room => room.key)).toEqual(['global', 'dm:full', 'dm:empty'])
  })
})

describe('roomTitle', () => {
  it('calls the global room Global', () => {
    expect(roomTitle('global')).toBe('Global')
  })

  it('titles the current zone room by its label, and falls back to the key otherwise', () => {
    expect(roomTitle('zone:1', { id: 1, label: 'Kitchen' })).toBe('Kitchen')
    expect(roomTitle('zone:1', { id: 2, label: 'Desk 2' })).toBe('zone:1')
    expect(roomTitle('zone:1')).toBe('zone:1')
  })
})

describe('zoneRoomKey', () => {
  it('names the room of a zone', () => {
    expect(zoneRoomKey(4)).toBe('zone:4')
  })
})

describe('openRoomAfterZoneChange', () => {
  const kitchen = { id: 1, label: 'Kitchen' }

  it('goes back to the list when the open zone room is not the current zone any more', () => {
    expect(openRoomAfterZoneChange('zone:1', undefined)).toBeUndefined()
    expect(openRoomAfterZoneChange('zone:1', { id: 2, label: 'Desk 2' })).toBeUndefined()
  })

  it('keeps the zone room open while still in that zone', () => {
    expect(openRoomAfterZoneChange('zone:1', kitchen)).toBe('zone:1')
  })

  it('keeps global, private rooms and the list as they are', () => {
    expect(openRoomAfterZoneChange('global', undefined)).toBe('global')
    expect(openRoomAfterZoneChange('dm:a', kitchen)).toBe('dm:a')
    expect(openRoomAfterZoneChange(undefined, kitchen)).toBeUndefined()
  })
})

describe('canSend', () => {
  it('refuses blank text and text over the limit', () => {
    expect(canSend('')).toBe(false)
    expect(canSend(' \n\t ')).toBe(false)
    expect(canSend('a'.repeat(CHAT_MAX_MESSAGE_LENGTH + 1))).toBe(false)
  })

  it('accepts text up to the limit', () => {
    expect(canSend('a'.repeat(CHAT_MAX_MESSAGE_LENGTH))).toBe(true)
    expect(canSend(' hi ')).toBe(true)
  })
})

describe('composerKeyAction', () => {
  const enter = { key: 'Enter', shiftKey: false, isComposing: false }

  it('sends on Enter when there is something to send', () => {
    expect(composerKeyAction(enter, 'hello')).toBe('send')
  })

  it('swallows Enter on blank text', () => {
    expect(composerKeyAction(enter, '  ')).toBe('ignore')
  })

  it('leaves Shift+Enter, IME composition and other keys to the browser', () => {
    expect(composerKeyAction({ ...enter, shiftKey: true }, 'hello')).toBe('default')
    expect(composerKeyAction({ ...enter, isComposing: true }, 'hello')).toBe('default')
    expect(composerKeyAction({ ...enter, key: 'a' }, 'hello')).toBe('default')
  })
})

describe('composerHeight', () => {
  const metrics = { lineHeight: 20, paddingY: 10 }

  it('is one line at least', () => {
    expect(composerHeight({ ...metrics, scrollHeight: 5 })).toEqual({ height: 30, scrollable: false })
  })

  it('follows the content up to five lines', () => {
    expect(composerHeight({ ...metrics, scrollHeight: 70 })).toEqual({ height: 70, scrollable: false })
    expect(composerHeight({ ...metrics, scrollHeight: 110 })).toEqual({ height: 110, scrollable: false })
  })

  it('stops at five lines and scrolls inside', () => {
    expect(composerHeight({ ...metrics, scrollHeight: 150 })).toEqual({ height: 110, scrollable: true })
  })

  it('honors another line count', () => {
    expect(composerHeight({ ...metrics, scrollHeight: 150, maxLines: 2 })).toEqual({ height: 50, scrollable: true })
  })
})

describe('isNearBottom', () => {
  it('is true at the bottom and within the threshold', () => {
    expect(isNearBottom({ scrollTop: 500, clientHeight: 300, scrollHeight: 800 })).toBe(true)
    expect(isNearBottom({ scrollTop: 460, clientHeight: 300, scrollHeight: 800 })).toBe(true)
  })

  it('is false when scrolled up', () => {
    expect(isNearBottom({ scrollTop: 0, clientHeight: 300, scrollHeight: 800 })).toBe(false)
    expect(isNearBottom({ scrollTop: 400, clientHeight: 300, scrollHeight: 800 }, 50)).toBe(false)
  })
})

describe('isRoomViewed', () => {
  it('is true only when sidebar is open, messages are expanded and the room is active', () => {
    expect(isRoomViewed(true, true, 'dm:a', 'dm:a')).toBe(true)
    expect(isRoomViewed(false, true, 'dm:a', 'dm:a')).toBe(false)
    expect(isRoomViewed(true, false, 'dm:a', 'dm:a')).toBe(false)
    expect(isRoomViewed(true, true, 'dm:b', 'dm:a')).toBe(false)
    expect(isRoomViewed(true, true, undefined, 'dm:a')).toBe(false)
  })
})

describe('recordUnread', () => {
  it('increments only DM rooms from another person when not viewed, without mutating', () => {
    const initial = {}
    const next = recordUnread(initial, 'dm:a', false, false)
    expect(initial).toEqual({})
    expect(next).toEqual({ 'dm:a': 1 })
    expect(recordUnread(next, 'dm:a', false, false)).toEqual({ 'dm:a': 2 })
  })

  it('ignores global and zone rooms', () => {
    const initial = { 'dm:a': 1 }
    expect(recordUnread(initial, 'global', false, false)).toBe(initial)
    expect(recordUnread(initial, 'zone:1', false, false)).toBe(initial)
  })

  it('ignores own DM messages', () => {
    const initial = { 'dm:a': 1 }
    expect(recordUnread(initial, 'dm:a', true, false)).toBe(initial)
  })

  it('clears the DM room when currently viewed', () => {
    expect(recordUnread({ 'dm:a': 3, 'dm:b': 1 }, 'dm:a', false, true)).toEqual({ 'dm:b': 1 })
  })
})

describe('clearUnread', () => {
  it('removes the room key without mutating and keeps the reference when absent', () => {
    const initial = { 'dm:a': 2, 'dm:b': 1 }
    expect(clearUnread(initial, 'dm:c')).toBe(initial)
    expect(clearUnread(initial, 'dm:a')).toEqual({ 'dm:b': 1 })
    expect(initial).toEqual({ 'dm:a': 2, 'dm:b': 1 })
  })
})

describe('totalUnread', () => {
  it('sums positive DM counts only', () => {
    expect(totalUnread({})).toBe(0)
    expect(totalUnread({ 'dm:a': 2, 'dm:b': 5, 'global': 9, 'zone:1': 4, 'dm:zero': 0 })).toBe(7)
  })
})

describe('formatUnreadBadge', () => {
  it('returns undefined at or below zero, exact numbers up to cap, and cap+ above', () => {
    expect(formatUnreadBadge(0)).toBeUndefined()
    expect(formatUnreadBadge(-1)).toBeUndefined()
    expect(formatUnreadBadge(1)).toBe('1')
    expect(formatUnreadBadge(UNREAD_BADGE_CAP)).toBe('99')
    expect(formatUnreadBadge(UNREAD_BADGE_CAP + 1)).toBe('99+')
    expect(formatUnreadBadge(10, 5)).toBe('5+')
  })
})

describe('markRoomViewed', () => {
  it('records a positive timestamp without mutating', () => {
    const initial = {}
    const next = markRoomViewed(initial, 'global', 100)
    expect(initial).toEqual({})
    expect(next).toEqual({ global: 100 })
  })

  it('ignores non-positive timestamps when no entry exists yet', () => {
    const initial = {}
    expect(markRoomViewed(initial, 'global', 0)).toBe(initial)
    expect(markRoomViewed(initial, 'global', -5)).toBe(initial)
  })

  it('never moves backwards and keeps the reference when unchanged', () => {
    const initial = { global: 200 }
    expect(markRoomViewed(initial, 'global', 200)).toBe(initial)
    expect(markRoomViewed(initial, 'global', 150)).toBe(initial)
    expect(markRoomViewed(initial, 'global', 250)).toEqual({ global: 250 })
  })

  it('keeps other rooms intact', () => {
    expect(markRoomViewed({ global: 100 }, 'zone:7', 50)).toEqual({ 'global': 100, 'zone:7': 50 })
  })
})

describe('hasUnseenMessage', () => {
  it('is false when the room has no messages', () => {
    expect(hasUnseenMessage(undefined, {}, 'global')).toBe(false)
    expect(hasUnseenMessage(undefined, { global: 100 }, 'global')).toBe(false)
  })

  it('is true when the last message is newer than lastViewedAt', () => {
    expect(hasUnseenMessage(message('1', 10), {}, 'global')).toBe(true)
    expect(hasUnseenMessage(message('2', 20), { global: 10 }, 'global')).toBe(true)
  })

  it('is false when the last message is at or before lastViewedAt', () => {
    expect(hasUnseenMessage(message('1', 10), { global: 10 }, 'global')).toBe(false)
    expect(hasUnseenMessage(message('1', 10), { global: 20 }, 'global')).toBe(false)
  })

  it('evaluates each room independently', () => {
    const viewed = { global: 100 }
    expect(hasUnseenMessage(message('1', 50), viewed, 'global')).toBe(false)
    expect(hasUnseenMessage(message('2', 50), viewed, 'zone:7')).toBe(true)
  })
})

describe('dm rooms', () => {
  it('builds and reads the key of a private room', () => {
    expect(dmRoomKey('b')).toBe('dm:b')
    expect(peerOf('dm:b')).toBe('b')
    expect(peerOf('global')).toBeUndefined()
    expect(peerOf('zone:3')).toBeUndefined()
  })

  it('ensureRoom adds an empty room once and never mutates', () => {
    const rooms: ChatRooms = { global: [message('1')] }
    const next = ensureRoom(rooms, 'dm:b')
    expect(next).toEqual({ 'global': [message('1')], 'dm:b': [] })
    expect(rooms).toEqual({ global: [message('1')] })
    expect(ensureRoom(next, 'dm:b')).toBe(next)
  })

  it('lists a private room after global and the zone, named by the other person', () => {
    const rooms: ChatRooms = { 'global': [], 'dm:b': [], 'zone:7': [] }
    const list = sortRooms(rooms, { id: 7, label: 'Sala A' }, { b: 'Bia' })
    expect(list.map(room => room.key)).toEqual(['global', 'zone:7', 'dm:b'])
    expect(list.map(room => room.title)).toEqual(['Global', 'Sala A', 'Bia'])
    expect(roomTitle('dm:x')).toBe('Private message')
  })
})

describe('dmStatus', () => {
  const people = [
    { sessionId: 'local', presence: 'available', isLocal: true },
    { sessionId: 'b', presence: 'available', isLocal: false },
    { sessionId: 'c', presence: 'busy', isLocal: false },
  ]

  it('is open for an available person while connected', () => {
    expect(dmStatus('b', people, 'connected')).toBe('open')
  })

  it('is busy when the other person is busy and offline when they left the roster', () => {
    expect(dmStatus('c', people, 'connected')).toBe('busy')
    expect(dmStatus('z', people, 'connected')).toBe('offline')
  })

  it('puts our own connection first', () => {
    expect(dmStatus('b', people, 'connecting')).toBe('reconnecting')
    expect(dmStatus('z', people, 'disconnected')).toBe('reconnecting')
  })
})

describe('dmNotice', () => {
  it('has no notice when open and names the cause otherwise', () => {
    expect(dmNotice('open', 'Bia')).toBeUndefined()
    expect(dmNotice('busy', 'Bia')).toContain('Bia is busy')
    expect(dmNotice('offline', 'Bia')).toContain('Bia is offline')
    expect(dmNotice('reconnecting', 'Bia')).toContain('Reconnecting')
  })
})
