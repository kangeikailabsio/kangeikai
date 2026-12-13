import type { Room } from 'livekit-client'
import { RoomEvent } from 'livekit-client'

/** How long speech is still reported after it stops, so pauses between words do not blink the bubble. */
export const SPEECH_HOLD_MS = 500

const EVENTS = [
  RoomEvent.ActiveSpeakersChanged,
  RoomEvent.TrackMuted,
  RoomEvent.TrackUnmuted,
  RoomEvent.LocalTrackPublished,
  RoomEvent.LocalTrackUnpublished,
] as const

/**
 * Says when the local person is speaking (#185), from LiveKit's active-speaker detection in the
 * room they are in. Driven by the room's events, not by the game loop, which stops in a hidden tab.
 * Speech shows at once and silence after `SPEECH_HOLD_MS`; muting, leaving or switching rooms ends
 * it at once. With the microphone off nothing counts, so a shared screen's sound never does.
 */
export class SpeechMonitor {
  private room: Room | null = null
  private speaking = false
  private holdTimer: ReturnType<typeof setTimeout> | undefined

  constructor(private readonly report: (speaking: boolean) => void) {}

  /** Listens to `room` from now on, or to nothing when it is `null`. */
  follow(room: Room | null): void {
    if (room === this.room)
      return
    this.detach()
    this.stop()
    this.room = room
    for (const event of EVENTS)
      room?.on(event, this.evaluate)
    room?.on(RoomEvent.Disconnected, this.stop)
    this.evaluate()
  }

  private detach(): void {
    for (const event of EVENTS)
      this.room?.off(event, this.evaluate)
    this.room?.off(RoomEvent.Disconnected, this.stop)
  }

  private readonly evaluate = (): void => {
    const participant = this.room?.localParticipant
    if (!participant?.isMicrophoneEnabled) {
      this.stop()
      return
    }
    if (participant.isSpeaking) {
      clearTimeout(this.holdTimer)
      this.holdTimer = undefined
      this.set(true)
    }
    else if (this.speaking) {
      this.holdTimer ??= setTimeout(this.stop, SPEECH_HOLD_MS)
    }
  }

  private readonly stop = (): void => {
    clearTimeout(this.holdTimer)
    this.holdTimer = undefined
    this.set(false)
  }

  private set(speaking: boolean): void {
    if (speaking === this.speaking)
      return
    this.speaking = speaking
    this.report(speaking)
  }
}
