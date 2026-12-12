import type { AvatarPosition, ProximityAudioControllerOptions } from '$lib/av/proximity-audio-controller'
import type { PrivateZone } from '@kangeikai/shared'
import type { Room } from 'livekit-client'
import { fetchLiveKitToken } from '$lib/av/livekit-token-client'
import { PrivateRoomController } from '$lib/av/private-room-controller'
import { afterEach, describe, expect, it, vi } from 'vitest'

const events: string[] = []
vi.mock('livekit-client', () => {
  class FakeRoom {
    options: Record<string, unknown> = {}
    connect = vi.fn(async () => {})
    disconnect = vi.fn(async () => {
      // A real Room.disconnect() only resolves once its local tracks (mic/camera) are actually
      // stopped — a microtask delay here stands in for that, so a test relying on call order
      // alone (rather than resolution order) would pass for the wrong reason.
      await Promise.resolve()
      events.push('room.disconnect resolved')
    })
  }
  return { Room: FakeRoom }
})

vi.mock('$lib/av/livekit-token-client', () => ({
  fetchLiveKitToken: vi.fn(async () => ({ token: 'fake-token', url: 'wss://fake' })),
}))

vi.mock('$lib/av/attach-remote-audio', () => ({
  attachRemoteAudioElements: vi.fn(),
}))

/** Makes the next `times` token requests reject (one-shot, so nothing leaks into later tests). */
function failFetch(times: number) {
  for (let i = 0; i < times; i++) {
    vi.mocked(fetchLiveKitToken).mockRejectedValueOnce(new Error('network down'))
  }
}

const zones: PrivateZone[] = [
  { id: 1, name: 'desk-01', label: 'Desk 1', group: 'Desk 1', x: 0, y: 0, width: 100, height: 100 },
]

const options: ProximityAudioControllerOptions = { identity: 'me', name: 'Me', proof: 'proof' }

function pos(x: number, y: number, presence: AvatarPosition['presence'] = 'available'): AvatarPosition {
  return { x, y, presence }
}

describe('privateRoomController teardown ordering', () => {
  afterEach(() => {
    events.length = 0
    vi.clearAllMocks()
  })

  it('waits for room.disconnect() to resolve before calling onDisconnect (issue #137)', async () => {
    const controller = new PrivateRoomController('http://fake/livekit-token')
    controller.setZones(zones)
    const onConnect = vi.fn()
    const onDisconnect = vi.fn(() => events.push('onDisconnect called'))
    const onError = vi.fn()
    const noop = () => {}

    // A remote occupant joins the zone alongside the local avatar — establishes the private room.
    await controller.update(options, pos(50, 50), new Map([['remote-1', pos(60, 60)]]), { onConnect, onDisconnect, onError }, noop)
    expect(controller.connectedZoneId).toBe(1)

    // The remote occupant leaves the zone — occupancy drops back under 2, tearing the room down.
    await controller.update(options, pos(50, 50), new Map(), { onConnect, onDisconnect, onError }, noop)

    expect(events).toEqual(['room.disconnect resolved', 'onDisconnect called'])
    expect(onDisconnect).toHaveBeenCalledTimes(1)
    expect(controller.connectedZoneId).toBeNull()
  })
})

describe('privateRoomController connection failure (issue #142)', () => {
  afterEach(() => {
    events.length = 0
    vi.clearAllMocks()
  })

  function handlers() {
    return { onConnect: vi.fn(), onDisconnect: vi.fn(), onError: vi.fn() }
  }

  it('calls onError and stays disconnected when every connection attempt fails', async () => {
    failFetch(3)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()

    await controller.update(options, pos(50, 50), new Map([['remote-1', pos(60, 60)]]), h, () => {})

    expect(h.onError).toHaveBeenCalledExactlyOnceWith(1)
    expect(h.onConnect).not.toHaveBeenCalled()
    expect(controller.connectedZoneId).toBeNull()
  })

  it('does not retry on the next frame while still in the zone that just failed (bounded retry, not per-frame)', async () => {
    failFetch(3)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()
    const remotePositions = new Map([['remote-1', pos(60, 60)]])

    await controller.update(options, pos(50, 50), remotePositions, h, () => {})
    expect(h.onError).toHaveBeenCalledTimes(1)

    // Same zone, same occupancy, next frame.
    await controller.update(options, pos(50, 50), remotePositions, h, () => {})

    expect(fetchLiveKitToken).toHaveBeenCalledTimes(3)
    expect(h.onError).toHaveBeenCalledTimes(1)
  })

  it('retries after leaving and re-entering the zone (a fresh threshold crossing)', async () => {
    failFetch(3)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()
    const remotePositions = new Map([['remote-1', pos(60, 60)]])

    await controller.update(options, pos(50, 50), remotePositions, h, () => {})
    expect(h.onError).toHaveBeenCalledTimes(1)

    // Leaves the zone entirely (outside every zone's bounds).
    await controller.update(options, pos(500, 500), remotePositions, h, () => {})

    // Re-enters — fetchLiveKitToken now resolves normally (the mocked rejection was one-time).
    await controller.update(options, pos(50, 50), remotePositions, h, () => {})

    expect(fetchLiveKitToken).toHaveBeenCalledTimes(4)
    expect(h.onConnect).toHaveBeenCalledOnce()
    expect(controller.connectedZoneId).toBe(1)
  })
})

describe('privateRoomController bounded retry and manual retry (issue #225)', () => {
  afterEach(() => {
    events.length = 0
    vi.clearAllMocks()
  })

  const remoteInZone = new Map([['remote-1', pos(60, 60)]])

  function handlers() {
    return { onConnect: vi.fn(), onDisconnect: vi.fn(), onError: vi.fn() }
  }

  it('connects without reporting an error when a transient failure is followed by a success', async () => {
    failFetch(1)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()

    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})

    expect(fetchLiveKitToken).toHaveBeenCalledTimes(2)
    expect(h.onError).not.toHaveBeenCalled()
    expect(h.onConnect).toHaveBeenCalledOnce()
    expect(controller.connectedZoneId).toBe(1)
  })

  it('reports one error after 1 attempt plus 2 retries all fail', async () => {
    failFetch(3)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()

    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})

    expect(fetchLiveKitToken).toHaveBeenCalledTimes(3)
    expect(h.onError).toHaveBeenCalledExactlyOnceWith(1)
    expect(h.onConnect).not.toHaveBeenCalled()
  })

  it('flushes the local position before every attempt, retries included', async () => {
    failFetch(2)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const flush = vi.fn()

    await controller.update(options, pos(50, 50), remoteInZone, handlers(), flush)

    expect(flush).toHaveBeenCalledTimes(3)
  })

  it('waits the retry delay between attempts', async () => {
    vi.useFakeTimers()
    try {
      failFetch(1)
      const controller = new PrivateRoomController('http://fake/livekit-token', 1000)
      controller.setZones(zones)
      const h = handlers()

      const pending = controller.update(options, pos(50, 50), remoteInZone, h, () => {})
      await vi.advanceTimersByTimeAsync(999)
      expect(fetchLiveKitToken).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(1)
      await pending
      expect(fetchLiveKitToken).toHaveBeenCalledTimes(2)
      expect(h.onConnect).toHaveBeenCalledOnce()
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('retryFailedConnection() lets the next frame try again in the same zone', async () => {
    failFetch(3)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()
    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})
    expect(h.onError).toHaveBeenCalledOnce()

    controller.retryFailedConnection()
    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})

    expect(h.onConnect).toHaveBeenCalledOnce()
    expect(controller.connectedZoneId).toBe(1)
  })

  it('forgets the failure once the other person leaves the zone, so their return connects again', async () => {
    failFetch(3)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()
    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})
    expect(h.onError).toHaveBeenCalledOnce()

    // The other person leaves while the local avatar stays in the zone: nothing to connect to.
    await controller.update(options, pos(50, 50), new Map(), h, () => {})
    expect(h.onConnect).not.toHaveBeenCalled()

    // Someone enters again: a fresh attempt, no manual retry needed.
    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})

    expect(h.onConnect).toHaveBeenCalledOnce()
    expect(controller.connectedZoneId).toBe(1)
  })
})

describe('privateRoomController connectError (issue #263)', () => {
  afterEach(() => {
    events.length = 0
    vi.clearAllMocks()
  })

  const remoteInZone = new Map([['remote-1', pos(60, 60)]])

  function handlers() {
    return { onConnect: vi.fn(), onDisconnect: vi.fn() }
  }

  it('is null before anything fails, and while a connection is up', async () => {
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    expect(controller.connectError).toBeNull()

    await controller.update(options, pos(50, 50), remoteInZone, handlers(), () => {})

    expect(controller.connectedZoneId).toBe(1)
    expect(controller.connectError).toBeNull()
  })

  it('reports the failed zone once every attempt has failed, and keeps reporting it on later frames', async () => {
    failFetch(3)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()

    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})
    expect(controller.connectError).toEqual({ zoneId: 1, retrying: false })

    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})
    expect(controller.connectError).toEqual({ zoneId: 1, retrying: false })
  })

  it('reports "retrying" from the moment Try again is pressed, and clears it once the connection is up', async () => {
    failFetch(3)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()
    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})

    controller.retryFailedConnection()
    expect(controller.connectError).toEqual({ zoneId: 1, retrying: true })

    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})
    expect(controller.connectError).toBeNull()
    expect(controller.connectedZoneId).toBe(1)
  })

  it('goes back to a plain error when the retry fails too', async () => {
    failFetch(6)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()
    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})

    controller.retryFailedConnection()
    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})

    expect(controller.connectError).toEqual({ zoneId: 1, retrying: false })
  })

  it('ignores Try again when nothing failed', () => {
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)

    controller.retryFailedConnection()

    expect(controller.connectError).toBeNull()
  })

  it('is cleared on the frame the local avatar leaves the zone, even while a retry was pending', async () => {
    failFetch(3)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()
    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})
    controller.retryFailedConnection()

    await controller.update(options, pos(500, 500), remoteInZone, h, () => {})

    expect(controller.connectError).toBeNull()
  })

  it('is cleared on the frame the other person leaves the zone', async () => {
    failFetch(3)
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    const h = handlers()
    await controller.update(options, pos(50, 50), remoteInZone, h, () => {})

    await controller.update(options, pos(50, 50), new Map(), h, () => {})

    expect(controller.connectError).toBeNull()
  })
})

describe('privateRoomController occupancy (issue #274)', () => {
  afterEach(() => {
    events.length = 0
    vi.clearAllMocks()
  })

  it('reports the zone the avatar stands in and who else is there, as of the last update', async () => {
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)
    expect(controller.occupancy).toEqual({ zoneId: null, occupantSessionIds: [] })

    await controller.update(options, pos(50, 50), new Map([['remote-1', pos(60, 60)], ['far', pos(500, 500)]]), { onConnect: vi.fn(), onDisconnect: vi.fn() }, () => {})

    expect(controller.occupancy).toEqual({ zoneId: 1, occupantSessionIds: ['remote-1'] })
  })

  it('reports nobody while the local person is Busy', async () => {
    const controller = new PrivateRoomController('http://fake/livekit-token', 0)
    controller.setZones(zones)

    await controller.update(options, pos(50, 50, 'busy'), new Map([['remote-1', pos(60, 60)]]), { onConnect: vi.fn(), onDisconnect: vi.fn() }, () => {})

    expect(controller.occupancy).toEqual({ zoneId: null, occupantSessionIds: [] })
  })
})

describe('privateRoomController leaving into another zone', () => {
  afterEach(() => {
    events.length = 0
    vi.clearAllMocks()
  })

  it('reports the end of the first room exactly once when switching straight into a different private zone', async () => {
    const twoZones: PrivateZone[] = [...zones, { id: 2, name: 'desk-02', label: 'Desk 2', group: 'Desk 2', x: 300, y: 0, width: 100, height: 100 }]
    const controller = new PrivateRoomController('http://fake/livekit-token')
    controller.setZones(twoZones)
    const h = { onConnect: vi.fn(), onDisconnect: vi.fn(), onError: vi.fn() }
    await controller.update(options, pos(50, 50), new Map([['remote-1', pos(60, 60)]]), h, () => {})

    await controller.update(options, pos(350, 50), new Map([['remote-2', pos(360, 60)]]), h, () => {})

    expect(h.onDisconnect).toHaveBeenCalledOnce()
  })
})

describe('privateRoomController devices (issue #245)', () => {
  afterEach(() => {
    events.length = 0
    vi.clearAllMocks()
  })

  const remoteInZone = new Map([['remote-1', pos(60, 60)]])

  it('creates the private room with the microphone and camera the person chose', async () => {
    const controller = new PrivateRoomController('http://fake/livekit-token', 0, () => ({ audioinput: 'mic-2', videoinput: 'cam-9' }))
    controller.setZones(zones)
    const onConnect = vi.fn()

    await controller.update(options, pos(50, 50), remoteInZone, { onConnect, onDisconnect: vi.fn(), onError: vi.fn() }, () => {})

    const room = onConnect.mock.calls[0][0] as { options: Record<string, unknown> }
    expect(room.options).toEqual({ audioCaptureDefaults: { deviceId: 'mic-2' }, videoCaptureDefaults: { deviceId: 'cam-9' } })
  })

  it('leaves the browser default alone when nothing was chosen', async () => {
    const controller = new PrivateRoomController('http://fake/livekit-token', 0, () => ({}))
    controller.setZones(zones)
    const onConnect = vi.fn()

    await controller.update(options, pos(50, 50), remoteInZone, { onConnect, onDisconnect: vi.fn(), onError: vi.fn() }, () => {})

    expect((onConnect.mock.calls[0][0] as { options: Record<string, unknown> }).options).toEqual({})
  })
})

describe('privateRoomController connect timeout (issue #277)', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('treats a room.connect that never settles as a failed attempt, retries, then reports the error', async () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const connect = vi.fn(() => new Promise<void>(() => {}))
    const createRoom = () => ({ options: {}, connect, disconnect: vi.fn(async () => {}) }) as unknown as Room
    const controller = new PrivateRoomController('http://fake/livekit-token', 0, () => ({}), createRoom)
    controller.setZones(zones)
    const onError = vi.fn()
    const handlers = { onConnect: vi.fn(), onDisconnect: vi.fn(), onError }

    const pending = controller.update(options, pos(50, 50), new Map([['remote-1', pos(60, 60)]]), handlers, () => {})
    await vi.runAllTimersAsync()
    await pending

    expect(connect).toHaveBeenCalledTimes(3)
    expect(onError).toHaveBeenCalledWith(1)
    expect(controller.connectError).toEqual({ zoneId: 1, retrying: false })
  })
})

describe('privateRoomController failed attempts (issue #291)', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  /** Every room the controller creates, so the test can see what happened to each. */
  function trackedRooms(connect: () => Promise<void>) {
    const rooms: { connect: ReturnType<typeof vi.fn>, disconnect: ReturnType<typeof vi.fn> }[] = []
    const createRoom = () => {
      const room = { options: {}, connect: vi.fn(connect), disconnect: vi.fn(async () => {}) }
      rooms.push(room)
      return room as unknown as Room
    }
    return { rooms, createRoom }
  }

  async function enter(createRoom: () => Room) {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const controller = new PrivateRoomController('http://fake/livekit-token', 0, () => ({}), createRoom)
    controller.setZones(zones)
    await controller.update(options, pos(50, 50), new Map([['remote-1', pos(60, 60)]]), { onConnect: vi.fn(), onDisconnect: vi.fn() }, () => {})
    return controller
  }

  it('disconnects the room of every attempt whose connect failed, and keeps the one that worked', async () => {
    let calls = 0
    const { rooms, createRoom } = trackedRooms(async () => {
      if (++calls < 3)
        throw new Error('half connected')
    })

    const controller = await enter(createRoom)

    expect(controller.connectedZoneId).toBe(1)
    expect(rooms.map(room => room.disconnect.mock.calls.length)).toEqual([1, 1, 0])
  })

  it('disconnects the room when the token request fails, and when every attempt failed', async () => {
    failFetch(3)
    const { rooms, createRoom } = trackedRooms(async () => {})

    const controller = await enter(createRoom)

    expect(controller.connectError).toEqual({ zoneId: 1, retrying: false })
    expect(rooms).toHaveLength(3)
    expect(rooms.every(room => room.disconnect.mock.calls.length === 1 && room.connect.mock.calls.length === 0)).toBe(true)
  })

  it('still reports the failure when disconnecting the failed room throws', async () => {
    const { rooms, createRoom } = trackedRooms(async () => {
      throw new Error('refused')
    })
    const failing = createRoom
    const controller = await enter(() => {
      const room = failing()
      rooms.at(-1)!.disconnect.mockRejectedValue(new Error('already gone'))
      return room
    })

    expect(controller.connectError).toEqual({ zoneId: 1, retrying: false })
  })
})
