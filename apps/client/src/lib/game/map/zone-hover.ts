import type { PrivateZone } from '@kangeikai/shared'

/** How long the mouse must stay in a zone before it is spotlit: crossing the map must not make the dimming flicker (#337). */
export const HOVER_DELAY_MS = 150

/**
 * What the spotlight dims around: the zone under the mouse, otherwise the zone the local avatar is
 * in, otherwise nothing.
 */
export function spotlightTarget({ hovered, own }: { hovered: PrivateZone | null, own: PrivateZone | null }): PrivateZone | null {
  return hovered ?? own
}

/** The zone whose name is shown: the spotlit zone, unless it is the one the avatar is in. */
export function zoneNameShown({ target, own }: { target: PrivateZone | null, own: PrivateZone | null }): PrivateZone | null {
  return target !== null && target.id !== own?.id ? target : null
}

/**
 * Turns "the zone under the mouse this frame" into "the zone the mouse has settled on". A zone
 * settles once the mouse has stayed in it for `HOVER_DELAY_MS`; leaving every zone lets go at
 * once; moving from a settled zone to another keeps the first until the second has settled.
 */
export class HoverDelay {
  private settled: PrivateZone | null = null
  private candidate: PrivateZone | null = null
  private candidateSince = 0

  update(under: PrivateZone | null, nowMs: number): PrivateZone | null {
    if (under === null) {
      this.settled = null
      this.candidate = null
      return null
    }
    if (under.id !== this.candidate?.id) {
      this.candidate = under
      this.candidateSince = nowMs
    }
    if (under.id === this.settled?.id) {
      return this.settled
    }
    if (nowMs - this.candidateSince >= HOVER_DELAY_MS) {
      this.settled = under
    }
    return this.settled
  }
}
