import type { Room } from 'livekit-client'
import { SPEECH_HOLD_MS, SpeechMonitor } from '$lib/av/speech-monitor'
import { RoomEvent } from 'livekit-client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

function fakeRoom() {
  const listeners = new Map<string, Set<() => void>>()
  const localParticipant = { isSpeaking: false, isMicrophoneEnabled: true }
  const room = {
    localParticipant,
    on(event: string, listener: () => void) {
      listeners.set(event, (listeners.get(event) ?? new Set()).add(listener))
      return this
    },
    off(event: string, listener: () => void) {
      listeners.get(event)?.delete(listener)
      return this
    },
  }
  return {
    room: room as unknown as Room,
    localParticipant,
    emit: (event: string) => listeners.get(event)?.forEach(listener => listener()),
    listenerCount: () => [...listeners.values()].reduce((total, set) => total + set.size, 0),
  }
}

describe('speechMonitor', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  function setup() {
    const report = vi.fn<(speaking: boolean) => void>()
    const monitor = new SpeechMonitor(report)
    const office = fakeRoom()
    monitor.follow(office.room)
    const talk = (speaking: boolean, fake = office): void => {
      fake.localParticipant.isSpeaking = speaking
      fake.emit(RoomEvent.ActiveSpeakersChanged)
    }
    return { report, monitor, office, talk }
  }

  it('reports speech as soon as it is detected, once', () => {
    const { report, talk } = setup()

    talk(true)
    talk(true)

    expect(report.mock.calls).toEqual([[true]])
  })

  it('reports silence only after the hold, so a pause between words does not blink', () => {
    const { report, talk } = setup()
    talk(true)
    talk(false)

    vi.advanceTimersByTime(SPEECH_HOLD_MS - 1)
    talk(true)
    talk(false)
    vi.advanceTimersByTime(SPEECH_HOLD_MS - 1)
    expect(report.mock.calls).toEqual([[true]])

    vi.advanceTimersByTime(1)
    expect(report.mock.calls).toEqual([[true], [false]])
  })

  it('reports nothing with the microphone off, whatever else is making noise', () => {
    const { report, office, talk } = setup()
    office.localParticipant.isMicrophoneEnabled = false

    talk(true)

    expect(report).not.toHaveBeenCalled()
  })

  it('stops at once, without the hold, when the microphone is muted', () => {
    const { report, office, talk } = setup()
    talk(true)

    office.localParticipant.isMicrophoneEnabled = false
    office.emit(RoomEvent.TrackMuted)

    expect(report.mock.calls).toEqual([[true], [false]])
  })

  it('stops at once when the room disconnects', () => {
    const { report, office, talk } = setup()
    talk(true)

    office.emit(RoomEvent.Disconnected)

    expect(report.mock.calls).toEqual([[true], [false]])
  })

  it('moves to another room: stops, lets go of the old one and listens to the new one', () => {
    const { report, monitor, office, talk } = setup()
    const zone = fakeRoom()
    talk(true)

    monitor.follow(zone.room)

    expect(report.mock.calls).toEqual([[true], [false]])
    expect(office.listenerCount()).toBe(0)
    talk(true, zone)
    expect(report.mock.calls).toEqual([[true], [false], [true]])
  })

  it('lets go of everything when there is no room any more', () => {
    const { report, monitor, office, talk } = setup()
    talk(true)
    talk(false)

    monitor.follow(null)
    vi.advanceTimersByTime(SPEECH_HOLD_MS * 2)

    expect(report.mock.calls).toEqual([[true], [false]])
    expect(office.listenerCount()).toBe(0)
  })
})
