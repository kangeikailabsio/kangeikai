import type { Room as SDKRoom } from '@colyseus/sdk'
import type { ColyseusTestServer } from '@colyseus/testing'
import type { OfficePayload } from '@kangeikai/shared'
import type { Server as HttpServer } from 'node:http'
import { boot } from '@colyseus/testing'
import { WebSocketTransport } from '@colyseus/ws-transport'
import { CLOSE_CODE_SESSION_REPLACED, OFFICE_MESSAGES } from '@kangeikai/shared'
import { Server } from 'colyseus'
import express from 'express'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerLiveKitTokenRoute } from '../../src/http/livekit-token'
import { RateLimiter } from '../../src/http/rate-limiter'
import { colliders, respawnAreas } from '../../src/map-zones'
import { LastPositionStore } from '../../src/rooms/last-position-store'
import { OfficeRoom, setOfficeRoomAuthenticator, setOfficeRoomLastPositions } from '../../src/rooms/office-room'
import { AvatarSchema } from '../../src/rooms/schema/avatar-schema'
import { computeSessionProof } from '../../src/session-proof'
import { fakeAuthenticator, INVALID_TICKET, joinAs } from './support/fake-auth'

let colyseus: ColyseusTestServer

beforeAll(async () => {
  setOfficeRoomAuthenticator(fakeAuthenticator)
  const server = new Server({ transport: new WebSocketTransport() })
  server.define('office', OfficeRoom)
  colyseus = await boot(server)
})

beforeEach(() => {
  process.env.SESSION_SIGNING_SECRET = 'test-secret'
  // What the server remembers outlives a room, so each test starts from nothing.
  setOfficeRoomLastPositions(new LastPositionStore())
})

afterEach(async () => {
  delete process.env.SESSION_SIGNING_SECRET
  await colyseus.cleanup()
})

afterAll(async () => {
  setOfficeRoomAuthenticator(null)
  await colyseus.shutdown()
})

/**
 * @colyseus/testing@0.17.11's built-in `waitForNextPatch()` is broken against the installed
 * @colyseus/sdk@0.17.43 (it monkey-patches a `Room.prototype.patch` method that no longer
 * exists in that SDK version, so the returned promise never resolves) — use the client room's
 * own public `onStateChange` signal instead.
 */
function nextStateChange(client: SDKRoom): Promise<void> {
  return new Promise(resolve => client.onStateChange.once(() => resolve()))
}

/**
 * Waits for `predicate` to hold, re-checking on every subsequent patch rather than assuming
 * the very next patch is the relevant one — join/leave can arrive alongside unrelated patches
 * (e.g. a client's own initial full-state sync), so a single `onStateChange.once()` can resolve
 * before the awaited change has actually landed.
 */
function waitFor(client: SDKRoom, predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  if (predicate()) {
    return Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      client.onStateChange.remove(handleChange)
      reject(new Error('Timed out waiting for room state condition'))
    }, timeoutMs)

    function handleChange(): void {
      if (predicate()) {
        clearTimeout(timeout)
        client.onStateChange.remove(handleChange)
        resolve()
      }
    }

    client.onStateChange(handleChange)
  })
}

/**
 * A position a person who is standing at `avatar` can move to: the same place, rounded to whole
 * pixels so it survives the state sync exactly. The server only takes positions it can reach from
 * the last one (issue #255), so tests move from the real spawn instead of jumping to made-up points.
 */
function nearby(avatar: { x: number, y: number }): { x: number, y: number } {
  return { x: Math.round(avatar.x), y: Math.round(avatar.y) }
}

function insideARespawnArea(point: { x: number, y: number }): boolean {
  return respawnAreas.some(area => point.x >= area.x && point.x <= area.x + area.width && point.y >= area.y && point.y <= area.y + area.height)
}

describe('officeRoom', () => {
  it('handles every client→server message of the office protocol (issue #260)', async () => {
    const onMessage = vi.spyOn(OfficeRoom.prototype, 'onMessage')
    try {
      await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const handled = onMessage.mock.calls.map(([name]) => name)
      const expected = Object.entries(OFFICE_MESSAGES).filter(([, message]) => message.direction === 'toServer').map(([name]) => name)

      expect(handled).toEqual(expect.arrayContaining(expected))
    }
    finally {
      onMessage.mockRestore()
    }
  })

  it('propagates identity and movement state between two connected clients', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))

    // let clientB's initial full-state sync (both avatars already present) settle before
    // watching for the delta patch clientA's update below is expected to trigger
    await nextStateChange(clientB)

    // Joining can produce another unrelated patch before the movement is processed.
    const target = nearby(room.state.players.get(clientA.sessionId)!)
    const nextChange = waitFor(clientB, () => clientB.state.players.get(clientA.sessionId)?.direction === 'right')
    clientA.send('updateState', { ...target, direction: 'right', motionState: 'walking' })
    await nextChange

    const aFromB = clientB.state.players.get(clientA.sessionId)
    expect(aFromB?.displayName).toBe('Alice')
    expect(aFromB?.x).toBe(target.x)
    expect(aFromB?.y).toBe(target.y)
    expect(aFromB?.direction).toBe('right')
    expect(aFromB?.motionState).toBe('walking')
  })

  it('propagates a character selection to other clients on join (issue #171)', async () => {
    const characterSelection = {
      body: 3,
      eyes: 5,
      outfit: { style: 3, variant: 4 },
      hairstyle: { style: 8, variant: 3 },
      accessory: null,
    }

    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man', { characterSelection }))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))

    // clientB's initial full-state sync (its own avatar's `.players` map populated at all) needs
    // its own await first — same reason the "propagates identity and movement" test above does
    // this before touching a just-connected client's `state.players`.
    await nextStateChange(clientB)
    await waitFor(clientB, () => clientB.state.players.has(clientA.sessionId))

    const aFromB = clientB.state.players.get(clientA.sessionId)
    expect(aFromB?.characterSelection).toBe(JSON.stringify(characterSelection))
  })

  it('defaults characterSelection to an empty string for an account with no Character Creator selection', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))

    await nextStateChange(clientA)
    expect(clientA.state.players.get(clientA.sessionId)?.characterSelection).toBe('')
  })

  it('broadcasts a new avatar on join and removes it on a clean leave', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))

    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
    await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))

    await clientB.leave()
    await waitFor(clientA, () => !clientA.state.players.has(clientB.sessionId))
  })

  it('hides an ungracefully-disconnected participant during the grace period and resumes the same session on reconnection', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
    await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))

    const { sessionId, reconnectionToken } = clientB
    // `leave(false)` closes the socket directly rather than sending the LEAVE_ROOM protocol
    // message, simulating an ungraceful disconnect (a clean `leave()` sends CONSENTED instead).
    await clientB.leave(false)
    await waitFor(clientA, () => !clientA.state.players.has(sessionId))

    const reconnectedB = await colyseus.sdk.reconnect(reconnectionToken)
    expect(reconnectedB.sessionId).toBe(sessionId)
    await waitFor(clientA, () => clientA.state.players.has(sessionId))
    expect(clientA.state.players.get(sessionId)?.displayName).toBe('Bob')
  })

  it('replicates busy presence from join options to other clients', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman', { presence: 'busy' }))

    await waitFor(clientA, () => clientA.state.players.get(clientB.sessionId)?.presence === 'busy')
  })

  it('defaults omitted join presence to available for other clients', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))

    await waitFor(clientA, () => clientA.state.players.get(clientB.sessionId)?.presence === 'available')
  })

  it('setPresence updates only the sender avatar', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
    await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))
    await waitFor(clientB, () => Boolean(clientB.state.players?.has(clientA.sessionId)))

    clientA.send('setPresence', { presence: 'busy' })
    await waitFor(clientB, () => clientB.state.players.get(clientA.sessionId)?.presence === 'busy')

    expect(clientB.state.players.get(clientB.sessionId)?.presence).toBe('available')
  })

  it('passes on who is speaking, and busy ends it and refuses it (issue #185)', async () => {
    const room = await colyseus.createRoom('office', {})
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
    const speakingA = () => clientB.state.players?.get(clientA.sessionId)?.speaking

    clientA.send('setSpeaking', { speaking: true })
    await waitFor(clientB, () => speakingA() === true)
    expect(clientB.state.players.get(clientB.sessionId)?.speaking).toBe(false)

    clientA.send('setPresence', { presence: 'busy' })
    await waitFor(clientB, () => speakingA() === false)

    clientA.send('setSpeaking', { speaking: true })
    clientA.send('setPresence', { presence: 'available' })
    await waitFor(clientB, () => clientB.state.players.get(clientA.sessionId)?.presence === 'available')
    expect(speakingA()).toBe(false)
  })

  it('ignores updateState at spawn while presence is busy', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman', { presence: 'busy' }))
    await waitFor(clientA, () => clientA.state.players.get(clientB.sessionId)?.presence === 'busy')
    const spawn = { x: room.state.players.get(clientB.sessionId)!.x, y: room.state.players.get(clientB.sessionId)!.y }

    const movedA = nearby(room.state.players.get(clientA.sessionId)!)
    clientB.send('updateState', { ...spawn, direction: 'right', motionState: 'walking' })
    clientA.send('updateState', { ...movedA, direction: 'up', motionState: 'walking' })
    await waitFor(clientA, () => clientA.state.players.get(clientA.sessionId)?.direction === 'up')

    const busy = clientA.state.players.get(clientB.sessionId)
    expect(busy?.x).toBeCloseTo(spawn.x, 2)
    expect(busy?.y).toBeCloseTo(spawn.y, 2)
    expect(busy?.direction).toBe('down')
    expect(busy?.motionState).toBe('idle')
  })

  it('ignores updateState while busy and keeps the last applied pose', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
    await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))
    await waitFor(clientB, () => Boolean(clientB.state.players?.has(clientA.sessionId)))

    const posA = nearby(room.state.players.get(clientA.sessionId)!)
    const posB = nearby(room.state.players.get(clientB.sessionId)!)
    clientA.send('updateState', { ...posA, direction: 'right', motionState: 'walking' })
    await waitFor(clientB, () => clientB.state.players.get(clientA.sessionId)?.direction === 'right')

    clientA.send('setPresence', { presence: 'busy' })
    await waitFor(clientB, () => clientB.state.players.get(clientA.sessionId)?.presence === 'busy')

    clientA.send('updateState', { ...posA, direction: 'left', motionState: 'sprinting' })
    clientB.send('updateState', { ...posB, direction: 'up', motionState: 'walking' })
    await waitFor(clientB, () => clientB.state.players.get(clientB.sessionId)?.direction === 'up')

    const frozen = clientB.state.players.get(clientA.sessionId)
    expect(frozen?.x).toBe(posA.x)
    expect(frozen?.y).toBe(posA.y)
    expect(frozen?.direction).toBe('right')
    expect(frozen?.motionState).toBe('walking')
  })

  it('applies updateState again after presence returns to available', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
    await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))
    await waitFor(clientB, () => Boolean(clientB.state.players?.has(clientA.sessionId)))

    clientA.send('setPresence', { presence: 'busy' })
    await waitFor(clientB, () => clientB.state.players.get(clientA.sessionId)?.presence === 'busy')

    clientA.send('setPresence', { presence: 'available' })
    await waitFor(clientB, () => clientB.state.players.get(clientA.sessionId)?.presence === 'available')

    const target = nearby(room.state.players.get(clientA.sessionId)!)
    clientA.send('updateState', { ...target, direction: 'right', motionState: 'walking' })
    await waitFor(clientB, () => clientB.state.players.get(clientA.sessionId)?.direction === 'right')

    const moved = clientB.state.players.get(clientA.sessionId)
    expect(moved?.x).toBe(target.x)
    expect(moved?.y).toBe(target.y)
    expect(moved?.direction).toBe('right')
    expect(moved?.motionState).toBe('walking')
  })

  it('preserves busy presence on the same session after reconnection within the grace period', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
    const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
    await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))
    await waitFor(clientB, () => Boolean(clientB.state.players?.has(clientA.sessionId)))

    clientB.send('setPresence', { presence: 'busy' })
    await waitFor(clientA, () => clientA.state.players.get(clientB.sessionId)?.presence === 'busy')

    const { sessionId, reconnectionToken } = clientB
    await clientB.leave(false)
    await waitFor(clientA, () => !clientA.state.players.has(sessionId))

    const reconnectedB = await colyseus.sdk.reconnect(reconnectionToken)
    expect(reconnectedB.sessionId).toBe(sessionId)
    await waitFor(clientA, () => clientA.state.players.has(sessionId))
    expect(clientA.state.players.get(sessionId)?.presence).toBe('busy')
  })

  it('sends a sessionProof on join that verifies against the client\'s own sessionId', async () => {
    const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
    const client = await colyseus.connectTo(room, joinAs('Alice', 'man'))

    const proof = await new Promise<string>((resolve) => {
      client.onMessage<{ proof: string }>('sessionProof', payload => resolve(payload.proof))
    })

    expect(proof).toBe(computeSessionProof(client.sessionId))
  })

  describe('spawn point (issue #254)', () => {
    it('places a joining avatar inside a respawn area of the map', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const client = await colyseus.connectTo(room, joinAs('Alice', 'man'))

      const avatar = room.state.players.get(client.sessionId)
      expect(avatar).toBeDefined()
      expect(insideARespawnArea({ x: avatar!.x, y: avatar!.y })).toBe(true)
    })

    it('tells the joining client where it was placed', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const client = await colyseus.connectTo(room, joinAs('Alice', 'man'))

      const spawn = await new Promise<{ x: number, y: number }>((resolve) => {
        client.onMessage<{ x: number, y: number }>('spawn', payload => resolve(payload))
      })

      const avatar = room.state.players.get(client.sessionId)
      expect(spawn).toEqual({ x: avatar!.x, y: avatar!.y })
    })
  })

  describe('coming back where the person was (issue #259)', () => {
    function spawnOf(client: SDKRoom): Promise<{ x: number, y: number }> {
      return new Promise(resolve => client.onMessage<{ x: number, y: number }>('spawn', payload => resolve(payload)))
    }

    /**
     * A room with a bystander in it, so it stays open while the account under test leaves (an empty
     * office room is disposed), and an account that has walked a little: its position is then
     * neither the spawn point nor anything the respawn layer would pick.
     */
    async function roomWithAnaMoved() {
      const room = await colyseus.createRoom('office', joinAs('Observer', 'man'))
      const observer = await colyseus.connectTo(room, joinAs('Observer', 'man'))
      const ana = await colyseus.connectTo(room, joinAs('Ana', 'woman', { userId: 'ana' }))
      const target = nearby(room.state.players.get(ana.sessionId)!)
      ana.send('updateState', { ...target, direction: 'right', motionState: 'walking' })
      await waitFor(observer, () => observer.state.players.get(ana.sessionId)?.x === target.x)
      return { room, observer, ana, target }
    }

    const returningAna = () => joinAs('Ana', 'woman', { userId: 'ana' })

    it('starts a returning account where it left, after a clean leave', async () => {
      const { room, observer, ana, target } = await roomWithAnaMoved()
      await ana.leave()
      await waitFor(observer, () => !observer.state.players.has(ana.sessionId))

      const again = await colyseus.connectTo(room, returningAna())

      expect(await spawnOf(again)).toEqual(target)
      expect({ x: room.state.players.get(again.sessionId)!.x, y: room.state.players.get(again.sessionId)!.y }).toEqual(target)
    })

    it('starts there after a refresh, while the old connection is still inside its grace period', async () => {
      const { room, observer, ana, target } = await roomWithAnaMoved()
      // A page refresh closes the socket without the leave handshake.
      await ana.leave(false)
      await waitFor(observer, () => !observer.state.players.has(ana.sessionId))

      const again = await colyseus.connectTo(room, returningAna())

      expect(await spawnOf(again)).toEqual(target)
      expect([...room.state.players.values()].filter(player => player.userId === 'ana')).toHaveLength(1)
    })

    it('starts the account\'s new tab where its other tab was, when that one is still open', async () => {
      const { room, target } = await roomWithAnaMoved()

      const secondTab = await colyseus.connectTo(room, returningAna())

      expect(await spawnOf(secondTab)).toEqual(target)
    })

    it('starts a different account at the respawn layer, not at someone else\'s place', async () => {
      const { room, observer, ana } = await roomWithAnaMoved()
      await ana.leave()
      await waitFor(observer, () => !observer.state.players.has(ana.sessionId))

      const bruno = await colyseus.connectTo(room, joinAs('Bruno', 'man', { userId: 'bruno' }))

      const avatar = room.state.players.get(bruno.sessionId)!
      expect(insideARespawnArea({ x: avatar.x, y: avatar.y })).toBe(true)
    })

    it('falls back to the respawn layer when the remembered place is not somewhere an avatar can stand any more', async () => {
      const wall = colliders.find(rect => rect.width > 0 && rect.height > 0)!
      const store = new LastPositionStore()
      store.remember('ana', { x: wall.x + wall.width / 2, y: wall.y + wall.height / 2 })
      setOfficeRoomLastPositions(store)
      const room = await colyseus.createRoom('office', returningAna())

      const client = await colyseus.connectTo(room, returningAna())

      const avatar = room.state.players.get(client.sessionId)!
      expect(insideARespawnArea({ x: avatar.x, y: avatar.y })).toBe(true)
    })

    it('says in the log where it started the account and why', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      try {
        const { room, observer, ana } = await roomWithAnaMoved()
        await ana.leave()
        await waitFor(observer, () => !observer.state.players.has(ana.sessionId))
        await colyseus.connectTo(room, returningAna())

        const messages = warn.mock.calls.map(([message]) => String(message))
        expect(messages.some(message => message.includes('Ana starts at') && message.includes('respawn (nothing remembered'))).toBe(true)
        expect(messages.some(message => message.includes('Ana starts at') && message.includes('where it left'))).toBe(true)
      }
      finally {
        warn.mockRestore()
      }
    })

    it('falls back to the respawn layer for a position outside the map', async () => {
      const store = new LastPositionStore()
      store.remember('ana', { x: -50, y: 99_999 })
      setOfficeRoomLastPositions(store)
      const room = await colyseus.createRoom('office', returningAna())

      const client = await colyseus.connectTo(room, returningAna())

      const avatar = room.state.players.get(client.sessionId)!
      expect(insideARespawnArea({ x: avatar.x, y: avatar.y })).toBe(true)
    })

    it('remembers across rooms: the office room is disposed when it empties, the memory is not', async () => {
      const first = await colyseus.createRoom('office', returningAna())
      const ana = await colyseus.connectTo(first, returningAna())
      const target = nearby(first.state.players.get(ana.sessionId)!)
      ana.send('updateState', { ...target, direction: 'right', motionState: 'walking' })
      await waitFor(ana, () => first.state.players.get(ana.sessionId)?.x === target.x)
      await ana.leave()
      await new Promise(resolve => setTimeout(resolve, 100))

      const second = await colyseus.createRoom('office', returningAna())
      const again = await colyseus.connectTo(second, returningAna())

      expect(second.roomId).not.toBe(first.roomId)
      expect(await spawnOf(again)).toEqual(target)
    })
  })

  describe('movement validation (issue #255)', () => {
    function correctionOf(client: SDKRoom): Promise<{ x: number, y: number }> {
      return new Promise(resolve => client.onMessage<{ x: number, y: number }>('correctPosition', payload => resolve(payload)))
    }

    it('keeps a teleport out of the state and sends the sender back to its last valid position', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
      const avatarA = room.state.players.get(clientA.sessionId)!
      const before = { x: avatarA.x, y: avatarA.y }
      const correction = correctionOf(clientA)

      clientA.send('updateState', { x: 1500, y: 800, direction: 'up', motionState: 'sprinting' })

      expect(await correction).toEqual({ x: before.x, y: before.y })
      expect(avatarA.x).toBe(before.x)
      expect(avatarA.y).toBe(before.y)
      expect(avatarA.direction).toBe('down')
      expect(clientB.state.players.get(clientA.sessionId)?.direction).toBe('down')
    })

    it('refuses a position inside a wall even when it is close', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const client = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const avatar = room.state.players.get(client.sessionId)!
      const correction = correctionOf(client)

      // Standing next to the wall along the left edge of the map (x ~ 1.3 to 33.3), then stepping into it.
      avatar.x = 60
      avatar.y = 1000
      client.send('updateState', { x: 55, y: 1000, direction: 'left', motionState: 'walking' })
      client.send('updateState', { x: 10, y: 1000, direction: 'left', motionState: 'walking' })

      expect(await correction).toEqual({ x: 55, y: 1000 })
      expect(avatar.x).toBe(55)
    })

    it('keeps a person from claiming a private zone they did not walk to', async () => {
      const room = await colyseus.createRoom<OfficeRoom>('office', joinAs('Alice', 'man'))
      const client = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const correction = correctionOf(client)

      client.send('updateState', { x: 350, y: 370, direction: 'down', motionState: 'walking' })
      await correction

      expect(room.isPositionInZone(client.sessionId, 2)).toBe(false)
    })

    it('accepts a real walk of many small steps', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const client = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const start = nearby(room.state.players.get(client.sessionId)!)

      for (let step = 1; step <= 5; step++)
        client.send('updateState', { x: start.x + step, y: start.y, direction: 'right', motionState: 'walking' })
      await waitFor(client, () => room.state.players.get(client.sessionId)?.x === start.x + 5)

      expect(room.state.players.get(client.sessionId)?.x).toBe(start.x + 5)
    })
  })

  describe('isPositionInZone (issue #60/TASK #122)', () => {
    // Zone id 2 ("desk-01") on the current map (packages/shared/assets/maps/welcome/map.tmj):
    // x 322.333-416, y 337-447.75. Uses `colyseus.createRoom` only, not `connectTo` — this
    // doesn't need a real client connection, just a live room instance whose state this test
    // populates directly, matching how `/livekit-token` queries it via `matchMaker.remoteRoomCall`
    // without one either.
    const REAL_ZONE_ID = 2
    const INSIDE_REAL_ZONE = { x: 350, y: 370 }
    const OUTSIDE_EVERY_ZONE = { x: 0, y: 0 }

    it('is true for a session whose synced position is inside the requested zone', async () => {
      const room = await colyseus.createRoom<OfficeRoom>('office', joinAs('Alice', 'man'))
      const avatar = new AvatarSchema()
      avatar.x = INSIDE_REAL_ZONE.x
      avatar.y = INSIDE_REAL_ZONE.y
      room.state.players.set('session-a', avatar)

      expect(room.isPositionInZone('session-a', REAL_ZONE_ID)).toBe(true)
    })

    it('is false for a session positioned outside every zone', async () => {
      const room = await colyseus.createRoom<OfficeRoom>('office', joinAs('Alice', 'man'))
      const avatar = new AvatarSchema()
      avatar.x = OUTSIDE_EVERY_ZONE.x
      avatar.y = OUTSIDE_EVERY_ZONE.y
      room.state.players.set('session-a', avatar)

      expect(room.isPositionInZone('session-a', REAL_ZONE_ID)).toBe(false)
    })

    it('is false for a session inside a different zone than the one requested', async () => {
      const room = await colyseus.createRoom<OfficeRoom>('office', joinAs('Alice', 'man'))
      const avatar = new AvatarSchema()
      avatar.x = INSIDE_REAL_ZONE.x
      avatar.y = INSIDE_REAL_ZONE.y
      room.state.players.set('session-a', avatar)

      expect(room.isPositionInZone('session-a', REAL_ZONE_ID + 1000)).toBe(false)
    })

    it('is false for an unknown sessionId', async () => {
      const room = await colyseus.createRoom<OfficeRoom>('office', joinAs('Alice', 'man'))

      expect(room.isPositionInZone('no-such-session', REAL_ZONE_ID)).toBe(false)
    })
  })

  /**
   * `/livekit-token`'s position check (issue #60/TASK #122) reaches this file's already-booted
   * `office` room via `matchMaker.remoteRoomCall` — exercised here, not in
   * `livekit-token.spec.ts`, because that file's harness never boots a real Colyseus server
   * (`@colyseus/testing`'s `boot()` binds a fixed port; running two in the same `vitest run`
   * collides). The HTTP route itself is still the real, unmodified one — just a bare Express app
   * registered locally, reusing this file's live `office` room to back the position check.
   */
  describe('post /livekit-token position check (issue #60/TASK #122)', () => {
    let server: HttpServer
    let baseUrl: string

    beforeAll(async () => {
      const app = express()
      registerLiveKitTokenRoute(app)
      await new Promise<void>((resolve) => {
        server = app.listen(0, () => resolve())
      })
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      baseUrl = `http://localhost:${port}`
    })

    beforeEach(() => {
      process.env.LIVEKIT_URL = 'ws://localhost:7880'
      process.env.LIVEKIT_API_KEY = 'test-key'
      process.env.LIVEKIT_API_SECRET = 'test-secret-key-that-is-long-enough'
    })

    afterEach(() => {
      delete process.env.LIVEKIT_URL
      delete process.env.LIVEKIT_API_KEY
      delete process.env.LIVEKIT_API_SECRET
    })

    afterAll(async () => {
      await new Promise<void>(resolve => server.close(() => resolve()))
    })

    function postToken(body: unknown): Promise<Response> {
      return fetch(`${baseUrl}/livekit-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    }

    async function syncPosition(sessionId: string, x: number, y: number): Promise<void> {
      const room = await colyseus.createRoom<OfficeRoom>('office', joinAs('Guest', 'man'))
      const avatar = new AvatarSchema()
      avatar.x = x
      avatar.y = y
      room.state.players.set(sessionId, avatar)
    }

    it('mints a token scoped to a private zone room the requester is actually inside (200)', async () => {
      const proof = computeSessionProof('session-a')
      // id 2 ("desk-01") on the current map (packages/shared/assets/maps/welcome/map.tmj's
      // `spaces` layer): x 322.333-416, y 337-447.75.
      await syncPosition('session-a', 350, 370)
      const response = await postToken({ identity: 'session-a', name: 'Guest', proof, room: 'private-2' })
      expect(response.status).toBe(200)

      const body = await response.json() as { token: string, url: string }
      expect(body.token).toEqual(expect.any(String))
    })

    it('rejects a real private zone when the requester\'s synced position is outside it (403)', async () => {
      const proof = computeSessionProof('session-a')
      await syncPosition('session-a', 0, 0) // outside every zone on the current map
      const response = await postToken({ identity: 'session-a', name: 'Guest', proof, room: 'private-2' })
      expect(response.status).toBe(403)
    })
  })

  describe('interaction / "Say Hello" (issue #157)', () => {
    it('relays a hello to the target with the sender\'s displayName', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
      await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))

      const received = new Promise<{ kind: string, fromSessionId: string, fromDisplayName: string }>((resolve) => {
        clientB.onMessage('interactionReceived', resolve)
      })
      clientA.send('interaction', { kind: 'hello', targetSessionId: clientB.sessionId })

      const payload = await received
      expect(payload).toEqual({ kind: 'hello', fromSessionId: clientA.sessionId, fromDisplayName: 'Alice' })
    })

    it('does not deliver anything when the sender is busy', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      // clientB connects first and does the waiting below — matching every other test's pattern
      // in this file (waiting on the earlier-connected client, whose `.state` has settled by the
      // time the second `connectTo` resolves) instead of waiting on the client that just connected.
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man', { presence: 'busy' }))
      await waitFor(clientB, () => clientB.state.players.get(clientA.sessionId)?.presence === 'busy')

      let received = false
      clientB.onMessage('interactionReceived', () => {
        received = true
      })
      clientA.send('interaction', { kind: 'hello', targetSessionId: clientB.sessionId })

      // No positive signal to wait on for a message that's never sent — a settle delay stands in
      // for "nothing arrived", same shape as the other silent-no-op cases below.
      await new Promise(resolve => setTimeout(resolve, 200))
      expect(received).toBe(false)
    })

    it('does not deliver anything when the target is busy', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman', { presence: 'busy' }))
      await waitFor(clientA, () => clientA.state.players.get(clientB.sessionId)?.presence === 'busy')

      let received = false
      clientB.onMessage('interactionReceived', () => {
        received = true
      })
      clientA.send('interaction', { kind: 'hello', targetSessionId: clientB.sessionId })

      await new Promise(resolve => setTimeout(resolve, 200))
      expect(received).toBe(false)
    })

    it('is a silent no-op for an unknown targetSessionId', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))

      // No assertion beyond "doesn't throw" — there's no second client to receive anything.
      clientA.send('interaction', { kind: 'hello', targetSessionId: 'no-such-session' })
      await new Promise(resolve => setTimeout(resolve, 200))
    })

    it('relays an attention kind the same way, even though no client feature sends it yet', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
      await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))

      const received = new Promise<{ kind: string }>((resolve) => {
        clientB.onMessage('interactionReceived', resolve)
      })
      clientA.send('interaction', { kind: 'attention', targetSessionId: clientB.sessionId })

      expect((await received).kind).toBe('attention')
    })
  })

  describe('one avatar per account (issue #232)', () => {
    it('removes the previous avatar and closes its connection when the same account joins again', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const observer = await colyseus.connectTo(room, joinAs('Observer', 'woman'))

      const firstJoin = await colyseus.connectTo(room, joinAs('Alice', 'man', { userId: 'account-1' }))
      await waitFor(observer, () => observer.state.players.has(firstJoin.sessionId))
      const closedWith = new Promise<number>(resolve => firstJoin.onLeave(code => resolve(code)))

      // Another tab or device: the old connection is still open (no leave() call) when the same account joins.
      const secondJoin = await colyseus.connectTo(room, joinAs('Alice', 'man', { userId: 'account-1' }))
      await waitFor(observer, () => !observer.state.players.has(firstJoin.sessionId))

      expect(observer.state.players.has(secondJoin.sessionId)).toBe(true)
      expect(observer.state.players.size).toBe(2) // observer + secondJoin only
      expect(await closedWith).toBe(CLOSE_CODE_SESSION_REPLACED)
    })

    it('keeps both avatars for two different accounts, even with the same display name', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man', { userId: 'account-a' }))
      const clientB = await colyseus.connectTo(room, joinAs('Alice', 'woman', { userId: 'account-b' }))

      await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))
      expect(clientA.state.players.has(clientA.sessionId)).toBe(true)
      expect(clientA.state.players.has(clientB.sessionId)).toBe(true)
    })

    it('does not leak the user id to other clients\' synced state', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man', { userId: 'account-secret' }))
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
      await nextStateChange(clientB)
      await waitFor(clientB, () => clientB.state.players.has(clientA.sessionId))

      const aFromB = clientB.state.players.get(clientA.sessionId) as unknown as Record<string, unknown>
      expect(aFromB.userId).toBeUndefined()
    })
  })

  describe('join authentication (onAuth, issue #232)', () => {
    afterEach(() => {
      setOfficeRoomAuthenticator(fakeAuthenticator)
    })

    it('takes name and avatar from the account, ignoring whatever the client claims', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const client = await colyseus.connectTo(room, { ...joinAs('Alice', 'woman'), displayName: 'Mallory', spriteType: 'man' })

      await nextStateChange(client)
      const avatar = client.state.players.get(client.sessionId)
      expect(avatar?.displayName).toBe('Alice')
      expect(avatar?.spriteType).toBe('woman')
    })

    it('rejects a ticket the authenticator does not accept', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))

      await expect(colyseus.connectTo(room, { ticket: INVALID_TICKET })).rejects.toThrow()
    })

    it('rejects a join with no ticket, and the old guest-style options', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))

      await expect(colyseus.connectTo(room, {})).rejects.toThrow()
      await expect(colyseus.connectTo(room, { displayName: 'Alice', spriteType: 'man', accessCode: '' })).rejects.toThrow()
    })

    it('refuses everyone while no authenticator is configured (fails closed)', async () => {
      setOfficeRoomAuthenticator(null)
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))

      await expect(colyseus.connectTo(room, joinAs('Alice', 'man'))).rejects.toThrow()
    })
  })

  describe('ephemeral emoji reactions (KA-3)', () => {
    it('broadcasts reactionReceived to all other clients without echoing to the sender', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
      const clientC = await colyseus.connectTo(room, joinAs('Carol', 'woman', { presence: 'busy' }))
      await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId) && clientA.state.players.has(clientC.sessionId))

      let senderEchoed = false
      clientA.onMessage('reactionReceived', () => {
        senderEchoed = true
      })

      const receivedB = new Promise<{ fromSessionId: string, codepoint: string }>((resolve) => {
        clientB.onMessage('reactionReceived', resolve)
      })
      const receivedC = new Promise<{ fromSessionId: string, codepoint: string }>((resolve) => {
        clientC.onMessage('reactionReceived', resolve)
      })

      clientA.send('sendReaction', { codepoint: '1f44d' })

      expect(await receivedB).toEqual({ fromSessionId: clientA.sessionId, codepoint: '1f44d' })
      expect(await receivedC).toEqual({ fromSessionId: clientA.sessionId, codepoint: '1f44d' })

      await new Promise(resolve => setTimeout(resolve, 200))
      expect(senderEchoed).toBe(false)
    })

    it('does not broadcast reactions when the sender is busy', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man', { presence: 'busy' }))
      await waitFor(clientB, () => clientB.state.players.get(clientA.sessionId)?.presence === 'busy')

      let received = false
      clientB.onMessage('reactionReceived', () => {
        received = true
      })

      clientA.send('sendReaction', { codepoint: '1f44d' })

      await new Promise(resolve => setTimeout(resolve, 200))
      expect(received).toBe(false)
    })

    it('throttles consecutive reactions within 500ms and accepts again after the cooldown', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
      await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))

      const received: Array<{ fromSessionId: string, codepoint: string }> = []
      const twoReceived = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for second reaction')), 2000)
        clientB.onMessage('reactionReceived', (payload: { fromSessionId: string, codepoint: string }) => {
          received.push(payload)
          if (received.length === 2) {
            clearTimeout(timeout)
            resolve()
          }
        })
      })

      clientA.send('sendReaction', { codepoint: '1f44d' })
      clientA.send('sendReaction', { codepoint: '1f525' })

      await new Promise(resolve => setTimeout(resolve, 200))
      expect(received).toEqual([{ fromSessionId: clientA.sessionId, codepoint: '1f44d' }])

      // Margin above 500ms (200ms already waited + 400ms = 600ms) to avoid timer flakiness.
      await new Promise(resolve => setTimeout(resolve, 400))
      clientA.send('sendReaction', { codepoint: '1f680' })

      await twoReceived
      expect(received).toEqual([
        { fromSessionId: clientA.sessionId, codepoint: '1f44d' },
        { fromSessionId: clientA.sessionId, codepoint: '1f680' },
      ])
    })

    it('silently drops invalid codepoint payloads without throwing or broadcasting', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
      await waitFor(clientA, () => clientA.state.players.has(clientB.sessionId))

      let received = false
      clientB.onMessage('reactionReceived', () => {
        received = true
      })

      for (const bad of [{ codepoint: '1F44D' }, { codepoint: 'thumbsup' }, { codepoint: '' }, {}]) {
        clientA.send('sendReaction', bad)
      }

      await new Promise(resolve => setTimeout(resolve, 200))
      expect(received).toBe(false)
    })

    it('does not persist reaction fields on synced avatar state', async () => {
      const room = await colyseus.createRoom('office', joinAs('Alice', 'man'))
      const clientA = await colyseus.connectTo(room, joinAs('Alice', 'man'))
      const clientB = await colyseus.connectTo(room, joinAs('Bob', 'woman'))
      await nextStateChange(clientB)
      await waitFor(clientB, () => clientB.state.players.has(clientA.sessionId))

      const received = new Promise<void>((resolve) => {
        clientB.onMessage('reactionReceived', () => resolve())
      })
      clientA.send('sendReaction', { codepoint: '1f44d' })
      await received

      const avatarA = clientB.state.players.get(clientA.sessionId) as unknown as Record<string, unknown>
      expect(avatarA.reaction).toBeUndefined()
      expect(avatarA.codepoint).toBeUndefined()
    })
  })

  describe('authoritative chat routing (US-02..05, D2, D3)', () => {
    type Chat = OfficePayload<'chatMessageReceived'>
    /** Two different private zones of the map (desk-01 and desk-02), plus a spot outside every zone. */
    const ZONE_A = { id: 2, x: 350, y: 370 }
    const ZONE_B = { id: 6, x: 450, y: 370 }
    const OUTSIDE = { x: 5, y: 5 }

    async function office(people: Array<{ name: string, presence?: 'available' | 'busy' }>) {
      const room = await colyseus.createRoom<OfficeRoom>('office', joinAs('Host', 'man'))
      const clients: SDKRoom[] = []
      const inboxes: Chat[][] = []
      for (const person of people) {
        const client = await colyseus.connectTo(room, joinAs(person.name, 'man', person.presence ? { presence: person.presence } : {}))
        const inbox: Chat[] = []
        client.onMessage('chatMessageReceived', (message: Chat) => inbox.push(message))
        clients.push(client)
        inboxes.push(inbox)
      }
      // Tests place avatars straight in the server's state: movement validation is not under test here.
      const place = (index: number, point: { x: number, y: number }) => {
        const avatar = room.state.players.get(clients[index]!.sessionId)!
        avatar.x = point.x
        avatar.y = point.y
      }
      for (let index = 0; index < clients.length; index++) place(index, OUTSIDE)
      return { room, clients, inboxes, place }
    }

    const settle = () => new Promise(resolve => setTimeout(resolve, 300))
    async function until(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
      const deadline = Date.now() + timeoutMs
      while (!predicate()) {
        if (Date.now() > deadline)
          throw new Error('Timed out waiting for the chat message')
        await new Promise(resolve => setTimeout(resolve, 10))
      }
    }

    it('delivers a global message to every available person, the sender included, and not to busy ones', async () => {
      const { clients, inboxes } = await office([{ name: 'Alice' }, { name: 'Bob' }, { name: 'Carol', presence: 'busy' }])

      clients[0]!.send('sendChatMessage', { scope: 'global', text: 'hello all' })
      await until(() => inboxes[0]!.length === 1 && inboxes[1]!.length === 1)
      await settle()

      expect(inboxes[0]).toHaveLength(1)
      expect(inboxes[1]).toHaveLength(1)
      expect(inboxes[2]).toHaveLength(0)
      expect(inboxes[1]![0]).toMatchObject({ scope: 'global', text: 'hello all', fromSessionId: clients[0]!.sessionId, fromDisplayName: 'Alice' })
      expect(inboxes[1]![0]!.id).toEqual(expect.any(String))
      expect(inboxes[1]![0]!.timestamp).toEqual(expect.any(Number))
      expect(inboxes[0]![0]!.id).toBe(inboxes[1]![0]!.id)
    })

    it('does not trust a client-claimed identity or a scope-less shape', async () => {
      const { clients, inboxes } = await office([{ name: 'Alice' }, { name: 'Bob' }])

      clients[0]!.send('sendChatMessage', { scope: 'global', text: 'hi', fromDisplayName: 'Mallory', fromSessionId: 'forged' })
      await until(() => inboxes[1]!.length === 1)

      expect(inboxes[1]![0]).toMatchObject({ fromDisplayName: 'Alice', fromSessionId: clients[0]!.sessionId })
    })

    it('delivers a zone message only to available people in the same zone', async () => {
      const { clients, inboxes, place } = await office([
        { name: 'Alice' },
        { name: 'Bob' },
        { name: 'Carol' },
        { name: 'Dan' },
        { name: 'Eve', presence: 'busy' },
      ])
      place(0, ZONE_A)
      place(1, ZONE_A)
      place(2, ZONE_B)
      place(3, OUTSIDE)
      place(4, ZONE_A)

      clients[0]!.send('sendChatMessage', { scope: 'zone', zoneId: ZONE_A.id, text: 'desk talk' })
      await until(() => inboxes[0]!.length === 1 && inboxes[1]!.length === 1)
      await settle()

      expect(inboxes[0]![0]).toMatchObject({ scope: 'zone', zoneId: ZONE_A.id, text: 'desk talk' })
      expect(inboxes.map(inbox => inbox.length)).toEqual([1, 1, 0, 0, 0])
    })

    it('drops a zone message with a forged zoneId or sent from outside the zone', async () => {
      const { clients, inboxes, place } = await office([{ name: 'Alice' }, { name: 'Bob' }, { name: 'Carol' }])
      place(0, ZONE_A)
      place(1, ZONE_B)
      place(2, OUTSIDE)

      clients[0]!.send('sendChatMessage', { scope: 'zone', zoneId: ZONE_B.id, text: 'forged zone' })
      clients[2]!.send('sendChatMessage', { scope: 'zone', zoneId: ZONE_B.id, text: 'from outside' })
      clients[2]!.send('sendChatMessage', { scope: 'zone', zoneId: ZONE_A.id, text: 'from outside 2' })
      await settle()

      expect(inboxes.map(inbox => inbox.length)).toEqual([0, 0, 0])
    })

    it('delivers a direct message only to the target and the sender', async () => {
      const { clients, inboxes } = await office([{ name: 'Alice' }, { name: 'Bob' }, { name: 'Carol' }])

      clients[0]!.send('sendChatMessage', { scope: 'dm', targetSessionId: clients[1]!.sessionId, text: 'psst' })
      await until(() => inboxes[0]!.length === 1 && inboxes[1]!.length === 1)
      await settle()

      expect(inboxes[0]![0]).toMatchObject({ scope: 'dm', targetSessionId: clients[1]!.sessionId, text: 'psst', fromSessionId: clients[0]!.sessionId })
      expect(inboxes[1]).toHaveLength(1)
      expect(inboxes[2]).toHaveLength(0)
    })

    it('drops a direct message to oneself, to a missing person or to a busy one', async () => {
      const { clients, inboxes } = await office([{ name: 'Alice' }, { name: 'Bob', presence: 'busy' }])

      clients[0]!.send('sendChatMessage', { scope: 'dm', targetSessionId: clients[0]!.sessionId, text: 'to me' })
      clients[0]!.send('sendChatMessage', { scope: 'dm', targetSessionId: 'nobody', text: 'to nobody' })
      clients[0]!.send('sendChatMessage', { scope: 'dm', targetSessionId: clients[1]!.sessionId, text: 'to busy' })
      await settle()

      expect(inboxes.map(inbox => inbox.length)).toEqual([0, 0])
    })

    it('does not let a busy sender write in any scope', async () => {
      const { clients, inboxes, place } = await office([{ name: 'Alice', presence: 'busy' }, { name: 'Bob' }])
      place(0, ZONE_A)
      place(1, ZONE_A)

      clients[0]!.send('sendChatMessage', { scope: 'global', text: 'g' })
      clients[0]!.send('sendChatMessage', { scope: 'zone', zoneId: ZONE_A.id, text: 'z' })
      clients[0]!.send('sendChatMessage', { scope: 'dm', targetSessionId: clients[1]!.sessionId, text: 'd' })
      await settle()

      expect(inboxes.map(inbox => inbox.length)).toEqual([0, 0])
    })

    it('drops malformed chat payloads silently', async () => {
      const { clients, inboxes } = await office([{ name: 'Alice' }, { name: 'Bob' }])

      for (const bad of [{ scope: 'global', text: '   ' }, { scope: 'global', text: 'x'.repeat(1001) }, { scope: 'nope', text: 'hi' }, {}])
        clients[0]!.send('sendChatMessage', bad)
      await settle()

      expect(inboxes.map(inbox => inbox.length)).toEqual([0, 0])
    })

    it('drops the 6th message within 5 seconds and counts dropped attempts too', async () => {
      const { clients, inboxes } = await office([{ name: 'Alice' }, { name: 'Bob' }])

      for (let n = 1; n <= 6; n++)
        clients[0]!.send('sendChatMessage', { scope: 'global', text: `m${n}` })
      await until(() => inboxes[1]!.length === 5)
      await settle()

      expect(inboxes[1]!.map(message => message.text)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5'])
    })

    it('counts a dropped attempt against the quota', async () => {
      const { clients, inboxes } = await office([{ name: 'Alice' }, { name: 'Bob' }])

      for (let n = 1; n <= 3; n++)
        clients[0]!.send('sendChatMessage', { scope: 'dm', targetSessionId: 'nobody', text: `lost${n}` })
      for (let n = 1; n <= 3; n++)
        clients[0]!.send('sendChatMessage', { scope: 'global', text: `ok${n}` })
      await until(() => inboxes[1]!.length === 2)
      await settle()

      expect(inboxes[1]!.map(message => message.text)).toEqual(['ok1', 'ok2'])
    })

    it('limits each session on its own', async () => {
      const { clients, inboxes } = await office([{ name: 'Alice' }, { name: 'Bob' }, { name: 'Carol' }])

      for (let n = 1; n <= 5; n++)
        clients[0]!.send('sendChatMessage', { scope: 'global', text: `a${n}` })
      await until(() => inboxes[2]!.length === 5)
      clients[1]!.send('sendChatMessage', { scope: 'global', text: 'from Bob' })
      await until(() => inboxes[2]!.length === 6)

      expect(inboxes[2]!.at(-1)).toMatchObject({ text: 'from Bob' })
    })

    it('forgets a session\'s quota when it leaves and everything when the room is disposed', async () => {
      const del = vi.spyOn(RateLimiter.prototype, 'delete')
      const clear = vi.spyOn(RateLimiter.prototype, 'clear')
      try {
        const { room, clients } = await office([{ name: 'Alice' }, { name: 'Bob' }])
        const leaverId = clients[0]!.sessionId

        await clients[0]!.leave(true)
        await until(() => del.mock.calls.some(([key]) => key === leaverId))

        await room.disconnect()
        await until(() => clear.mock.calls.length > 0)
      }
      finally {
        del.mockRestore()
        clear.mockRestore()
      }
    })

    it('keeps the account id out of the synced state while chatting', async () => {
      const { room, clients, inboxes } = await office([{ name: 'Alice' }, { name: 'Bob' }])
      clients[0]!.send('sendChatMessage', { scope: 'global', text: 'hi' })
      await until(() => inboxes[1]!.length === 1)

      const avatar = clients[1]!.state.players.get(clients[0]!.sessionId) as unknown as Record<string, unknown>
      expect(avatar.userId).toBeUndefined()
      expect(room.state.players.size).toBe(2)
    })
  })
})
