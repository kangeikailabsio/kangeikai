import type { ChatMessageReceived } from '$lib/chat/chat-model'
import type { RoomConnection } from '$lib/network/room-connection'
import { chatState } from '$lib/chat/chat-state.svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'

function setup() {
  let listener: ((payload: ChatMessageReceived) => void) | undefined
  const sendChatMessage = vi.fn()
  const connection = {
    sessionId: 'me',
    sendChatMessage,
    onChatMessageReceived: (fn: (payload: ChatMessageReceived) => void) => {
      listener = fn
      return () => {
        listener = undefined
      }
    },
  } as unknown as RoomConnection
  const off = chatState.connect(connection)
  const receive = (payload: ChatMessageReceived) => listener?.(payload)
  return { sendChatMessage, off, receive }
}

const zone = { id: 7, label: 'Sala A' }
const zoneMessage: ChatMessageReceived = { id: 'm1', scope: 'zone' as const, zoneId: 7, fromSessionId: 'other', fromDisplayName: 'Ana', text: 'oi', timestamp: 1 }

afterEach(() => chatState.reset())

describe('chatState zone room', () => {
  it('lists the zone room after global on entering and drops it on leaving', () => {
    chatState.setZone(zone)
    expect(chatState.roomList.map(room => room.key)).toEqual(['global', 'zone:7'])
    expect(chatState.titleOf('zone:7')).toBe('Sala A')
    chatState.setZone(undefined)
    expect(chatState.roomList.map(room => room.key)).toEqual(['global'])
  })

  it('goes back to the list when leaving the zone whose room is open', () => {
    chatState.setZone(zone)
    chatState.open('zone:7')
    chatState.setZone(undefined)
    expect(chatState.openRoom).toBeUndefined()
  })

  it('keeps the history of the zone for when the person comes back', () => {
    const { receive, off } = setup()
    chatState.setZone(zone)
    receive(zoneMessage)
    chatState.setZone(undefined)
    expect(chatState.roomList.map(room => room.key)).toEqual(['global'])
    chatState.setZone(zone)
    expect(chatState.roomList[1]?.lastMessage?.text).toBe('oi')
    off()
  })

  it('reset clears rooms, open room and current zone', () => {
    const { receive, off } = setup()
    chatState.setZone(zone)
    receive(zoneMessage)
    chatState.open('zone:7')
    chatState.reset()
    expect(chatState.rooms).toEqual({})
    expect(chatState.openRoom).toBeUndefined()
    expect(chatState.roomList.map(room => room.key)).toEqual(['global'])
    off()
  })
})

describe('chatState.send', () => {
  it('sends to global, the current zone and a private peer only', () => {
    const { sendChatMessage, off } = setup()
    chatState.send('global', 'a')
    expect(sendChatMessage).toHaveBeenLastCalledWith({ scope: 'global', text: 'a' })
    chatState.send('zone:7', 'b')
    expect(sendChatMessage).toHaveBeenCalledTimes(1)
    chatState.setZone(zone)
    chatState.send('zone:7', 'b')
    expect(sendChatMessage).toHaveBeenLastCalledWith({ scope: 'zone', zoneId: 7, text: 'b' })
    chatState.send('zone:8', 'c')
    expect(sendChatMessage).toHaveBeenCalledTimes(2)
    chatState.send('dm:x', 'd')
    expect(sendChatMessage).toHaveBeenLastCalledWith({ scope: 'dm', targetSessionId: 'x', text: 'd' })
    off()
  })
})

function dmFromAna(id: string): ChatMessageReceived {
  return {
    id,
    scope: 'dm',
    fromSessionId: 'ana',
    fromDisplayName: 'Ana',
    targetSessionId: 'me',
    text: 'oi',
    timestamp: 1,
  }
}

function dmFromBruno(id: string): ChatMessageReceived {
  return {
    id,
    scope: 'dm',
    fromSessionId: 'bruno',
    fromDisplayName: 'Bruno',
    targetSessionId: 'me',
    text: 'ola',
    timestamp: 2,
  }
}

describe('chatState unread DM counts', () => {
  it('ignores global, zone and own DM messages', () => {
    const { receive, off } = setup()
    receive({ id: 'g1', scope: 'global', fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'hi', timestamp: 1 })
    receive(zoneMessage)
    receive({ id: 'own1', scope: 'dm', fromSessionId: 'me', fromDisplayName: 'Me', targetSessionId: 'ana', text: 'self', timestamp: 2 })
    expect(chatState.totalUnread).toBe(0)
    expect(chatState.unreadOf('global')).toBe(0)
    expect(chatState.unreadOf('zone:7')).toBe(0)
    expect(chatState.unreadOf('dm:ana')).toBe(0)
    off()
  })

  it('increments for DMs not currently viewed and ignores duplicate ids', () => {
    const { receive, off } = setup()
    receive(dmFromAna('d1'))
    receive(dmFromAna('d1'))
    expect(chatState.unreadOf('dm:ana')).toBe(1)
    expect(chatState.totalUnread).toBe(1)

    chatState.membersOpen = true
    receive(dmFromAna('d2'))
    expect(chatState.unreadOf('dm:ana')).toBe(2)

    chatState.messagesExpanded = true
    receive(dmFromAna('d3'))
    expect(chatState.unreadOf('dm:ana')).toBe(3)

    chatState.open('global')
    receive(dmFromBruno('b1'))
    expect(chatState.unreadOf('dm:bruno')).toBe(1)
    expect(chatState.totalUnread).toBe(4)
    off()
  })

  it('clears the DM count only when sidebar, Messages and that DM room are all open', () => {
    const { receive, off } = setup()
    receive(dmFromAna('d1'))
    receive(dmFromBruno('b1'))
    expect(chatState.totalUnread).toBe(2)

    chatState.open('dm:ana')
    expect(chatState.unreadOf('dm:ana')).toBe(1)

    chatState.membersOpen = true
    expect(chatState.unreadOf('dm:ana')).toBe(1)

    chatState.messagesExpanded = true
    expect(chatState.unreadOf('dm:ana')).toBe(0)
    expect(chatState.unreadOf('dm:bruno')).toBe(1)
    expect(chatState.totalUnread).toBe(1)

    // While viewing dm:ana, new messages from Ana stay read.
    receive(dmFromAna('d2'))
    expect(chatState.unreadOf('dm:ana')).toBe(0)

    // Opening dm:bruno clears it immediately.
    chatState.open('dm:bruno')
    expect(chatState.unreadOf('dm:bruno')).toBe(0)
    expect(chatState.totalUnread).toBe(0)
    off()
  })

  it('clears unread when reopening sidebar while Messages and the DM room are already active', () => {
    const { receive, off } = setup()
    chatState.membersOpen = true
    chatState.messagesExpanded = true
    chatState.open('dm:ana')
    chatState.membersOpen = false

    receive(dmFromAna('d1'))
    expect(chatState.unreadOf('dm:ana')).toBe(1)

    chatState.membersOpen = true
    expect(chatState.unreadOf('dm:ana')).toBe(0)
    off()
  })

  it('reset clears unread counts and visibility state', () => {
    const { receive, off } = setup()
    chatState.membersOpen = true
    chatState.messagesExpanded = true
    chatState.open('dm:ana')
    chatState.membersOpen = false
    receive(dmFromAna('d1'))

    chatState.reset()
    expect(chatState.unread).toEqual({})
    expect(chatState.totalUnread).toBe(0)
    expect(chatState.membersOpen).toBe(false)
    expect(chatState.messagesExpanded).toBe(false)
    off()
  })
})

describe('chatState unseen channel messages', () => {
  it('flags a room when a message arrives without having exited it yet', () => {
    const { receive, off } = setup()
    expect(chatState.hasUnseen('global')).toBe(false)
    receive({ id: 'g1', scope: 'global', fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'hi', timestamp: 10 })
    expect(chatState.hasUnseen('global')).toBe(true)
    off()
  })

  it('tracks lastViewedAt on back() and flags only newer messages', () => {
    const { receive, off } = setup()
    chatState.membersOpen = true
    chatState.messagesExpanded = true
    chatState.open('global')
    receive({ id: 'g1', scope: 'global', fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'hi', timestamp: 10 })

    chatState.back()
    expect(chatState.lastViewedAt.global).toBe(10)
    expect(chatState.hasUnseen('global')).toBe(false)

    receive({ id: 'g2', scope: 'global', fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'again', timestamp: 20 })
    expect(chatState.hasUnseen('global')).toBe(true)
    off()
  })

  it('records lastViewedAt when switching rooms with open() or openDm()', () => {
    const { receive, off } = setup()
    chatState.setZone(zone)
    chatState.membersOpen = true
    chatState.messagesExpanded = true
    chatState.open('global')
    receive({ id: 'g1', scope: 'global', fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'hi', timestamp: 10 })

    chatState.open('zone:7')
    expect(chatState.lastViewedAt.global).toBe(10)
    expect(chatState.hasUnseen('global')).toBe(false)

    receive({ id: 'z1', scope: 'zone', zoneId: 7, fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'desk', timestamp: 15 })
    chatState.openDm('ana', 'Ana')
    expect(chatState.lastViewedAt['zone:7']).toBe(15)
    expect(chatState.hasUnseen('zone:7')).toBe(false)
    off()
  })

  it('records lastViewedAt when collapsing Messages or closing the sidebar', () => {
    const { receive, off } = setup()
    chatState.membersOpen = true
    chatState.messagesExpanded = true
    chatState.open('global')
    receive({ id: 'g1', scope: 'global', fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'hi', timestamp: 10 })

    chatState.messagesExpanded = false
    expect(chatState.lastViewedAt.global).toBe(10)

    chatState.messagesExpanded = true
    receive({ id: 'g2', scope: 'global', fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'two', timestamp: 25 })
    chatState.membersOpen = false
    expect(chatState.lastViewedAt.global).toBe(25)
    expect(chatState.hasUnseen('global')).toBe(false)
    off()
  })

  it('records lastViewedAt when leaving the active zone room', () => {
    const { receive, off } = setup()
    chatState.setZone(zone)
    chatState.membersOpen = true
    chatState.messagesExpanded = true
    chatState.open('zone:7')
    receive({ id: 'z1', scope: 'zone', zoneId: 7, fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'desk', timestamp: 30 })

    chatState.setZone(undefined)
    expect(chatState.lastViewedAt['zone:7']).toBe(30)
    expect(chatState.hasUnseen('zone:7')).toBe(false)

    receive({ id: 'z2', scope: 'zone', zoneId: 7, fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'later', timestamp: 40 })
    expect(chatState.hasUnseen('zone:7')).toBe(true)
    off()
  })

  it('does not advance lastViewedAt when the room was not actually visible on exit', () => {
    const { receive, off } = setup()
    receive({ id: 'g1', scope: 'global', fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'hi', timestamp: 10 })
    chatState.open('global')
    chatState.back()
    expect(chatState.lastViewedAt).toEqual({})
    expect(chatState.hasUnseen('global')).toBe(true)
    off()
  })

  it('reset clears lastViewedAt', () => {
    const { receive, off } = setup()
    chatState.membersOpen = true
    chatState.messagesExpanded = true
    chatState.open('global')
    receive({ id: 'g1', scope: 'global', fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'hi', timestamp: 10 })
    chatState.back()
    expect(chatState.lastViewedAt).toEqual({ global: 10 })

    chatState.reset()
    expect(chatState.lastViewedAt).toEqual({})
    off()
  })
})

describe('chatState private rooms', () => {
  it('openDm creates the room, opens it and expands Messages', () => {
    chatState.setZone(zone)
    chatState.openDm('peer', 'Bia')
    expect(chatState.openRoom).toBe('dm:peer')
    expect(chatState.messagesExpanded).toBe(true)
    expect(chatState.roomList.map(room => room.key)).toEqual(['global', 'zone:7', 'dm:peer'])
    expect(chatState.titleOf('dm:peer')).toBe('Bia')
  })

  it('sends a private message to the peer of the room', () => {
    const { sendChatMessage, off } = setup()
    chatState.send('dm:peer', 'oi')
    expect(sendChatMessage).toHaveBeenCalledWith({ scope: 'dm', targetSessionId: 'peer', text: 'oi' })
    off()
  })

  it('names a conversation started by the other person and files it under them', () => {
    const { receive, off } = setup()
    receive({ id: 'd1', scope: 'dm', targetSessionId: 'me', fromSessionId: 'peer', fromDisplayName: 'Bia', text: 'oi', timestamp: 1 })
    expect(chatState.roomList.map(room => room.title)).toEqual(['Global', 'Bia'])
    off()
  })

  it('reset forgets names and collapses Messages', () => {
    chatState.openDm('peer', 'Bia')
    chatState.reset()
    expect(chatState.messagesExpanded).toBe(false)
    expect(chatState.titleOf('dm:peer')).toBe('Private message')
  })
})

describe('chatState busy guard', () => {
  it('collapses Messages on entering Busy and prevents expanding until leaving Busy', () => {
    chatState.messagesExpanded = true
    expect(chatState.messagesExpanded).toBe(true)

    chatState.setBusy(true)
    expect(chatState.busy).toBe(true)
    expect(chatState.messagesExpanded).toBe(false)

    chatState.messagesExpanded = true
    expect(chatState.messagesExpanded).toBe(false)

    chatState.setBusy(false)
    expect(chatState.busy).toBe(false)
    chatState.messagesExpanded = true
    expect(chatState.messagesExpanded).toBe(true)
  })

  it('blocks openDm while Busy and allows it again after leaving Busy', () => {
    chatState.setBusy(true)
    chatState.openDm('peer', 'Bia')
    expect(chatState.openRoom).toBeUndefined()
    expect(chatState.messagesExpanded).toBe(false)
    expect(chatState.roomList.map(room => room.key)).toEqual(['global'])

    chatState.setBusy(false)
    chatState.openDm('peer', 'Bia')
    expect(chatState.openRoom).toBe('dm:peer')
    expect(chatState.messagesExpanded).toBe(true)
    expect(chatState.titleOf('dm:peer')).toBe('Bia')
  })

  it('blocks send while Busy across global, zone and dm rooms', () => {
    const { sendChatMessage, off } = setup()
    chatState.setZone(zone)
    chatState.setBusy(true)

    chatState.send('global', 'a')
    chatState.send('zone:7', 'b')
    chatState.send('dm:peer', 'c')
    expect(sendChatMessage).not.toHaveBeenCalled()

    chatState.setBusy(false)
    chatState.send('global', 'a')
    expect(sendChatMessage).toHaveBeenCalledWith({ scope: 'global', text: 'a' })
    off()
  })

  it('blocks open while Busy and allows it again after leaving Busy', () => {
    chatState.setZone(zone)
    chatState.setBusy(true)
    chatState.open('global')
    chatState.open('zone:7')
    expect(chatState.openRoom).toBeUndefined()

    chatState.setBusy(false)
    chatState.open('zone:7')
    expect(chatState.openRoom).toBe('zone:7')
  })

  it('ignores incoming global, zone and DM messages while Busy and resumes after leaving Busy', () => {
    const { receive, off } = setup()
    chatState.setZone(zone)
    chatState.setBusy(true)

    receive({ id: 'g1', scope: 'global', fromSessionId: 'ana', fromDisplayName: 'Ana', text: 'hi', timestamp: 1 })
    receive(zoneMessage)
    receive(dmFromAna('d1'))

    expect(chatState.rooms).toEqual({})
    expect(chatState.totalUnread).toBe(0)
    expect(chatState.unreadOf('dm:ana')).toBe(0)
    expect(chatState.titleOf('dm:ana')).toBe('Private message')

    chatState.setBusy(false)
    receive(dmFromAna('d2'))
    expect(chatState.totalUnread).toBe(1)
    expect(chatState.unreadOf('dm:ana')).toBe(1)
    expect(chatState.titleOf('dm:ana')).toBe('Ana')
    off()
  })

  it('reset clears the busy flag', () => {
    chatState.setBusy(true)
    chatState.reset()
    expect(chatState.busy).toBe(false)
    chatState.messagesExpanded = true
    expect(chatState.messagesExpanded).toBe(true)
  })
})
