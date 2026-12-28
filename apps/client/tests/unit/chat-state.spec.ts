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
