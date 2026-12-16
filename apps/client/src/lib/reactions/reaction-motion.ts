import { REACTION_DISPLAY_DURATION_MS } from '@kangeikai/shared'

export interface ReactionMotionSample {
  alpha: number
  offsetY: number
  scale: number
  done: boolean
}

export interface SampleReactionMotionOptions {
  elapsedMs: number
  durationMs?: number
  reducedMotion: boolean
}

const FADE_IN_MS = 150
const FADE_OUT_MS = 400
const POP_IN_MS = 200
const FLOAT_DISTANCE_PX = 10

/**
 * Pure animation curve for an ephemeral avatar reaction over `REACTION_DISPLAY_DURATION_MS`.
 * Standard motion applies a short pop-in + gentle upward float + fade-out;
 * `reducedMotion: true` uses opacity fade only, with zero vertical movement or bounce.
 */
export function sampleReactionMotion({
  elapsedMs,
  durationMs = REACTION_DISPLAY_DURATION_MS,
  reducedMotion,
}: SampleReactionMotionOptions): ReactionMotionSample {
  const clampedElapsed = Math.max(0, elapsedMs)
  if (durationMs <= 0 || clampedElapsed >= durationMs) {
    return { alpha: 0, offsetY: 0, scale: 1, done: true }
  }

  const fadeInMs = Math.min(FADE_IN_MS, durationMs * 0.25)
  const fadeOutMs = Math.min(FADE_OUT_MS, durationMs * 0.25)

  let alpha = 1
  if (clampedElapsed < fadeInMs) {
    alpha = clampedElapsed / fadeInMs
  }
  else if (clampedElapsed > durationMs - fadeOutMs) {
    alpha = (durationMs - clampedElapsed) / fadeOutMs
  }

  if (reducedMotion) {
    return { alpha, offsetY: 0, scale: 1, done: false }
  }

  const popProgress = Math.min(1, clampedElapsed / POP_IN_MS)
  let scale = 1
  if (popProgress < 0.6) {
    scale = 0.6 + (popProgress / 0.6) * 0.55
  }
  else if (popProgress < 1) {
    scale = 1.15 - ((popProgress - 0.6) / 0.4) * 0.15
  }

  const offsetY = -FLOAT_DISTANCE_PX * (clampedElapsed / durationMs)

  return { alpha, offsetY, scale, done: false }
}
