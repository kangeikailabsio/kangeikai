import type { OfficePayload, ToServerMessageName } from '@kangeikai/shared'
import type { Client } from 'colyseus'
import type { AuthenticatedUser, Authenticator } from '../auth/authenticator'
import type { MovementRules, Point } from '../movement/movement-guard'
import { randomUUID } from 'node:crypto'
import process from 'node:process'
import { POOL_COMMAND, POOL_EVENT } from '@kangeikai/game-pool/protocol'
import { PoolManager } from '@kangeikai/game-pool/server'
import { CLOSE_CODE_SESSION_REPLACED, officeJoinOptionsSchema, parseOfficeMessage, privateZoneAt, ReactionCooldown, resolveRespawnPoint, sendToClient } from '@kangeikai/shared'
import { CloseCode, Room } from 'colyseus'
import * as v from 'valibot'
import { RateLimiter } from '../http/rate-limiter'
import { colliders, gameTables, mapSize, privateZones, respawnAreas } from '../map-zones'
import { acceptMove, isWalkable, newBudget } from '../movement/movement-guard'
import { computeSessionProof } from '../session-proof'
import { LastPositionStore } from './last-position-store'
import { AvatarSchema } from './schema/avatar-schema'
import { OfficeRoomState } from './schema/office-room-state'

let authenticator: Authenticator | null = null

/**
 * Wires the account lookup `OfficeRoom.onAuth` uses (issue #232). Set once at boot (`index.ts`),
 * and by tests with a fake; until it is set every join is refused, so the room fails closed.
 */
export function setOfficeRoomAuthenticator(next: Authenticator | null): void {
  authenticator = next
}

let lastPositions = new LastPositionStore()

/**
 * Swaps the memory of where each account last was (issue #259). It is process-wide on purpose: the
 * office room is disposed when it empties, and the memory has to outlast it. Tests set a fresh one.
 */
export function setOfficeRoomLastPositions(next: LastPositionStore): void {
  lastPositions = next
}

/** What a position is checked against: the map's size and its `collisions` layer (issue #255). */
const movementRules: MovementRules = { colliders, mapWidth: mapSize.width, mapHeight: mapSize.height }

/** Chat flood guard (ADR D3): at most this many messages per session in each fixed window. */
const CHAT_RATE_LIMIT_MAX = 5
const CHAT_RATE_LIMIT_WINDOW_MS = 5000

/** Bounded reconnection grace period for an ungraceful disconnect (FR-005, FR-008, FR-009). */
const RECONNECTION_GRACE_PERIOD_SECONDS = 15

export class OfficeRoom extends Room<{ state: OfficeRoomState }> {
  private pool!: PoolManager
  /**
   * Skips the speed and wall checks of `updateState` (issue #255). Only the end-to-end tests set
   * it, because they place the avatar with a teleport hook; it must never be on in production.
   */
  private readonly allowTeleport = process.env.E2E_ALLOW_TELEPORT === 'true'
  private readonly reactionCooldown = new ReactionCooldown()
  private readonly chatRateLimiter = new RateLimiter(CHAT_RATE_LIMIT_MAX, CHAT_RATE_LIMIT_WINDOW_MS)

  onCreate(): void {
    this.setState(new OfficeRoomState())
    this.pool = new PoolManager(gameTables, {
      identity: (sessionId) => {
        const avatar = this.state.players.get(sessionId)
        return avatar ? { name: avatar.displayName, spriteType: avatar.spriteType, x: avatar.x, y: avatar.y, available: avatar.presence === 'available' } : undefined
      },
      send: (sessionId, event) => this.clients.find(client => client.sessionId === sessionId)?.send(POOL_EVENT, event),
    })
    this.onMessage(POOL_COMMAND, (client, message) => {
      this.pool.handle(client.sessionId, message)
      const avatar = this.state.players.get(client.sessionId)
      if (avatar && this.pool.isAttached(client.sessionId))
        avatar.motionState = 'idle'
    })
    this.setSimulationInterval(delta => this.pool.tick(delta), 1000 / 60)

    this.onClientMessage('updateState', (client, payload) => {
      const avatar = this.state.players.get(client.sessionId)
      if (!avatar) {
        return
      }

      if (avatar.presence === 'busy' || this.pool.isAttached(client.sessionId)) {
        return
      }

      if (!this.allowTeleport && !this.acceptMovement(client, avatar, payload)) {
        return
      }

      avatar.x = payload.x
      avatar.y = payload.y
      avatar.direction = payload.direction
      avatar.motionState = payload.motionState
    })

    this.onClientMessage('setPresence', (client, payload) => {
      const avatar = this.state.players.get(client.sessionId)
      if (!avatar) {
        return
      }

      avatar.presence = payload.presence
      if (payload.presence === 'busy')
        avatar.speaking = false
    })

    this.onClientMessage('setSpeaking', (client, payload) => {
      const avatar = this.state.players.get(client.sessionId)
      if (!avatar) {
        return
      }

      // A busy person publishes nothing, so there is nothing of theirs to be speaking.
      avatar.speaking = payload.speaking && avatar.presence !== 'busy'
    })

    /**
     * Generic point-to-point nudge (issue #157's "Say Hello"; a planned "chamar atenção" issue
     * reuses this same handler/schema with `kind: 'attention'` instead) — relays `kind` verbatim
     * to whichever client owns `targetSessionId`, so it's the *client* that decides what UI a
     * given `kind` gets, not this handler. Revalidates presence server-side on both ends rather
     * than trusting the client's own busy-hidden button, same guard style as `updateState`/
     * `setPresence` above: either side missing or busy is a silent no-op.
     */
    this.onClientMessage('interaction', (client, payload) => {
      const sender = this.state.players.get(client.sessionId)
      if (!sender || sender.presence === 'busy') {
        return
      }

      const target = this.state.players.get(payload.targetSessionId)
      if (!target || target.presence === 'busy') {
        return
      }

      const targetClient = this.clients.getById(payload.targetSessionId)
      if (!targetClient) {
        return
      }

      sendToClient(targetClient, 'interactionReceived', {
        kind: payload.kind,
        fromSessionId: client.sessionId,
        fromDisplayName: sender.displayName,
      })
    })

    this.onClientMessage('sendReaction', (client, payload) => {
      const sender = this.state.players.get(client.sessionId)
      if (!sender || sender.presence === 'busy') {
        return
      }

      if (!this.reactionCooldown.tryAcquire(client.sessionId)) {
        return
      }

      const message: OfficePayload<'reactionReceived'> = {
        fromSessionId: client.sessionId,
        codepoint: payload.codepoint,
      }
      this.broadcast('reactionReceived', message, { except: client })
    })

    this.onClientMessage('sendChatMessage', (client, payload) => {
      const sender = this.state.players.get(client.sessionId)
      if (!sender || sender.presence === 'busy') {
        return
      }

      // Every attempt counts, including the ones dropped below, so probing scopes does not dodge the limit.
      if (!this.chatRateLimiter.check(client.sessionId).allowed) {
        return
      }

      const recipients = this.chatRecipients(client, sender, payload)
      if (!recipients) {
        return
      }

      // The server sets everything but the text: id, sender identity and time are never taken from the client.
      const base = {
        id: randomUUID(),
        fromSessionId: client.sessionId,
        fromDisplayName: sender.displayName,
        text: payload.text,
        timestamp: Date.now(),
      }
      const message: OfficePayload<'chatMessageReceived'> = payload.scope === 'global'
        ? { ...base, scope: 'global' }
        : payload.scope === 'zone'
          ? { ...base, scope: 'zone', zoneId: payload.zoneId }
          : { ...base, scope: 'dm', targetSessionId: payload.targetSessionId }
      for (const recipient of recipients) {
        sendToClient(recipient, 'chatMessageReceived', message)
      }
    })
  }

  /**
   * Registers a handler for a client→server message of the office protocol. A payload that does not
   * match the message's schema is dropped silently, like any other malformed input.
   */
  private onClientMessage<N extends ToServerMessageName>(name: N, handler: (client: Client, payload: OfficePayload<N>) => void): void {
    this.onMessage(name, (client, message) => {
      const payload = parseOfficeMessage(name, message)
      if (payload !== undefined) {
        handler(client, payload)
      }
    })
  }

  /**
   * Who may join: only someone holding a valid, unexpired ticket for an existing account. Kept in
   * `onAuth` (not `onJoin`) so a rejection happens before any session or avatar exists, blocking
   * movement, presence and proximity audio/video in one place (the latter two depend on a real
   * `onJoin` having happened — see session-proof.ts). What it returns is `client.auth` and the
   * third argument of `onJoin`.
   */
  async onAuth(_client: Client, options: unknown): Promise<AuthenticatedUser | false> {
    const result = v.safeParse(officeJoinOptionsSchema, options)
    if (!result.success || !authenticator)
      return false

    return (await authenticator(result.output.ticket)) ?? false
  }

  onJoin(client: Client, options: unknown, auth: AuthenticatedUser): void {
    const { presence } = v.parse(officeJoinOptionsSchema, options)

    // One avatar per account (issue #232): a join from another tab or device replaces the earlier
    // one. The old avatar is dropped synchronously and its connection closed with a dedicated code,
    // instead of leaving both on the map until `onLeave`/the grace period catches up (issue #178).
    let replacedAt: Point | undefined
    for (const [existingSessionId, existingAvatar] of this.state.players.entries()) {
      if (existingAvatar.userId === auth.userId) {
        replacedAt = { x: existingAvatar.x, y: existingAvatar.y }
        this.state.players.delete(existingSessionId)
        this.clients.getById(existingSessionId)?.leave(CLOSE_CODE_SESSION_REPLACED)
        break
      }
    }

    const avatar = new AvatarSchema()
    avatar.displayName = auth.displayName
    avatar.spriteType = auth.spriteType
    avatar.presence = presence
    avatar.characterSelection = auth.characterSelection ? JSON.stringify(auth.characterSelection) : ''
    avatar.userId = auth.userId
    // The server chooses where a person starts and tells the client, which has no say in it.
    const { point: spawn, how } = this.startingPoint(auth.userId, replacedAt)
    console.warn(`kangeikai: ${auth.displayName} starts at (${Math.round(spawn.x)}, ${Math.round(spawn.y)}): ${how}`)
    avatar.x = spawn.x
    avatar.y = spawn.y

    this.state.players.set(client.sessionId, avatar)
    avatar.movement = newBudget(Date.now())
    sendToClient(client, 'spawn', spawn)

    // Lets /livekit-token (spec 003) confirm this identity really went through onJoin, instead
    // of accepting any identity/name unauthenticated (security review finding). Best-effort:
    // a missing SESSION_SIGNING_SECRET degrades to "no proximity audio/video" rather than
    // blocking the room join itself (FR-009's movement/presence independence).
    try {
      sendToClient(client, 'sessionProof', { proof: computeSessionProof(client.sessionId) })
    }
    catch (error) {
      console.warn('kangeikai: failed to send session proof (SESSION_SIGNING_SECRET missing?)', error)
    }
  }

  /**
   * Where a joining account starts (issues #254, #259): where it was the last time (the avatar it
   * just replaced, else what was remembered when it left), if that spot is still somewhere an
   * avatar can stand, and otherwise a point of the map's `respawn` layer. A remembered position is
   * checked again here, because the map may have changed since it was saved.
   */
  private startingPoint(userId: string, replacedAt: Point | undefined): { point: Point, how: string } {
    const before = replacedAt ?? lastPositions.recall(userId)
    if (before && isWalkable(before, movementRules))
      return { point: before, how: replacedAt ? 'where its other tab was' : 'where it left' }
    const how = before ? 'respawn (the remembered spot is not somewhere an avatar can stand)' : 'respawn (nothing remembered for this account)'
    return { point: resolveRespawnPoint(respawnAreas, { x: mapSize.width / 2, y: mapSize.height / 2 }), how }
  }

  /**
   * Checks a reported position against the map and the speed limit (issue #255). An impossible
   * one is not stored: the sender is told where to go back to (the last valid position) and
   * nobody else ever sees it. Nobody is kicked; a laggy client only gets pulled back a little.
   */
  private acceptMovement(client: Client, avatar: AvatarSchema, to: { x: number, y: number }): boolean {
    const now = Date.now()
    avatar.movement ??= newBudget(now)
    if (acceptMove(avatar.movement, { x: avatar.x, y: avatar.y }, to, movementRules, now)) {
      return true
    }

    sendToClient(client, 'correctPosition', { x: avatar.x, y: avatar.y })
    if (now - avatar.lastRejectLoggedAt > 5000) {
      avatar.lastRejectLoggedAt = now
      console.warn(`kangeikai: rejected an impossible movement of ${avatar.displayName} to (${to.x}, ${to.y}); sent back to (${avatar.x}, ${avatar.y})`)
    }
    return false
  }

  /**
   * Whether `sessionId`'s last-synced position is inside the given private zone — called by
   * `/livekit-token` via `matchMaker.remoteRoomCall` before minting a `private-<zoneId>` token
   * (issue #60/TASK #122), so a token is only ever granted to someone whose avatar has actually
   * walked there. A plain query, not a message: it never touches LiveKit credentials, and
   * `remoteRoomCall` works whether the caller is in this same process (today) or not.
   *
   * `x`/`y` are themselves still client-reported (`updateState` has no server-side movement
   * validation) — this only closes the "requested a token without ever syncing a matching
   * position at all" gap, not the broader trust model.
   */
  isPositionInZone(sessionId: string, zoneId: number): boolean {
    const avatar = this.state.players.get(sessionId)
    if (!avatar) {
      return false
    }
    return privateZoneAt(privateZones, avatar.x, avatar.y)?.id === zoneId
  }

  /**
   * Who receives a chat message, the sender included (the echo), or `null` when it must be dropped.
   * Only people who are `available` receive anything; a zone message needs the sender to be inside
   * that zone right now, judged by the server's own position and not by the `zoneId` claimed.
   */
  private chatRecipients(sender: Client, senderAvatar: AvatarSchema, payload: OfficePayload<'sendChatMessage'>): Client[] | null {
    const isAvailable = (client: Client): boolean => this.state.players.get(client.sessionId)?.presence === 'available'

    if (payload.scope === 'global') {
      return this.clients.filter(isAvailable)
    }

    if (payload.scope === 'zone') {
      const zoneId = privateZoneAt(privateZones, senderAvatar.x, senderAvatar.y)?.id
      if (zoneId === undefined || zoneId !== payload.zoneId) {
        return null
      }
      return this.clients.filter((client) => {
        const avatar = this.state.players.get(client.sessionId)
        return avatar?.presence === 'available' && privateZoneAt(privateZones, avatar.x, avatar.y)?.id === zoneId
      })
    }

    if (payload.targetSessionId === sender.sessionId) {
      return null
    }
    const target = this.clients.getById(payload.targetSessionId)
    if (!target || !isAvailable(target)) {
      return null
    }
    return [target, sender]
  }

  async onLeave(client: Client, code?: number): Promise<void> {
    const avatar = this.state.players.get(client.sessionId)
    // However the person left (a refresh, a closed tab, a dropped connection), remember where, so
    // the next join of this account starts there (issue #259).
    if (avatar)
      lastPositions.remember(avatar.userId, { x: avatar.x, y: avatar.y })
    this.state.players.delete(client.sessionId)
    this.reactionCooldown.clear(client.sessionId)
    this.chatRateLimiter.delete(client.sessionId)

    if (!avatar || code === CloseCode.CONSENTED) {
      this.pool.leave(client.sessionId)
      return
    }

    this.pool.drop(client.sessionId)
    try {
      await this.allowReconnection(client, RECONNECTION_GRACE_PERIOD_SECONDS)
      this.state.players.set(client.sessionId, avatar)
      this.pool.reconnect(client.sessionId)
    }
    catch {
      this.pool.leave(client.sessionId)
      // Grace period elapsed without reconnecting — session is already removed above, so this
      // finalizes as a full leave (FR-009) with no further action needed.
    }
  }

  onDispose(): void {
    this.reactionCooldown.clearAll()
    this.chatRateLimiter.clear()
    this.pool.dispose()
  }
}
