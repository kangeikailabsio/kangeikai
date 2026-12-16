/** How long an ephemeral emoji reaction stays visible over an avatar (ms). */
export const REACTION_DISPLAY_DURATION_MS = 3000

/** Minimum interval between consecutive reactions from the same participant (ms). */
export const REACTION_COOLDOWN_MS = 500

/**
 * Pure per-key rate limiter for ephemeral reactions, shared between client and server.
 * Accepts an injectable clock so tests remain deterministic.
 */
export class ReactionCooldown {
  private readonly lastAcquiredAt = new Map<string, number>()

  constructor(
    private readonly cooldownMs: number = REACTION_COOLDOWN_MS,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Attempts to acquire a reaction slot for `key`, returning `false` while still in cooldown. */
  tryAcquire(key: string): boolean {
    const current = this.now()
    const last = this.lastAcquiredAt.get(key)
    if (last !== undefined && current - last < this.cooldownMs) {
      return false
    }
    this.lastAcquiredAt.set(key, current)
    return true
  }

  /** Removes cooldown tracking for a single key (e.g. when a session leaves). */
  clear(key: string): void {
    this.lastAcquiredAt.delete(key)
  }

  /** Removes all tracked cooldowns (e.g. when the room is disposed). */
  clearAll(): void {
    this.lastAcquiredAt.clear()
  }
}
