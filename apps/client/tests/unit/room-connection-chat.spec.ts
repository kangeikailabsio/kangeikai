import { RoomConnection } from '$lib/network/room-connection'
import { describe, expect, it, vi } from 'vitest'

function setup(withRoom = true) {
  const calls: string[] = []
  const send = vi.fn((name: string) => calls.push(`send:${name}`))
  const flushPendingState = vi.fn(() => calls.push('flush'))
  const fake = { room: withRoom ? { send } : undefined, flushPendingState }
  const sendChatMessage = (payload: Parameters<RoomConnection['sendChatMessage']>[0]) =>
    RoomConnection.prototype.sendChatMessage.call(fake as unknown as RoomConnection, payload)
  return { calls, send, flushPendingState, sendChatMessage }
}

describe('roomConnection.sendChatMessage', () => {
  it('flushes the pending position before sending a zone message', () => {
    const { calls, send, flushPendingState, sendChatMessage } = setup()
    sendChatMessage({ scope: 'zone', zoneId: 3, text: 'oi' })
    expect(flushPendingState).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith('sendChatMessage', { scope: 'zone', zoneId: 3, text: 'oi' })
    expect(calls).toEqual(['flush', 'send:sendChatMessage'])
  })

  it('does not flush for a global message', () => {
    const { calls, flushPendingState, sendChatMessage } = setup()
    sendChatMessage({ scope: 'global', text: 'oi' })
    expect(flushPendingState).not.toHaveBeenCalled()
    expect(calls).toEqual(['send:sendChatMessage'])
  })

  it('does nothing without a room', () => {
    const { send, flushPendingState, sendChatMessage } = setup(false)
    sendChatMessage({ scope: 'zone', zoneId: 3, text: 'oi' })
    expect(flushPendingState).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })
})
