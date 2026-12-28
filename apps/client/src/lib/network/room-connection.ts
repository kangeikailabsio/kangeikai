import type { MapSchema } from '@colyseus/schema'
import type { Room } from '@colyseus/sdk'
import type { PoolCommand, PoolEvent } from '@kangeikai/game-pool/protocol'
import type { AvatarDirection, AvatarMotionState, AvatarPresence, AvatarSpriteType, AvatarState, CharacterSelection, InteractionKind, OfficeJoinOptions, OfficePayload, Position } from '@kangeikai/shared'
import { PUBLIC_COLYSEUS_URL } from '$env/static/public'
import { listenToOfficeMessage } from '$lib/network/office-message-listener'
import { listenToPoolEvents } from '$lib/network/pool-event-listener'
import { Client, getStateCallbacks } from '@colyseus/sdk'
import { POOL_COMMAND } from '@kangeikai/game-pool/protocol'
import { CLOSE_CODE_SESSION_REPLACED, sendToServer } from '@kangeikai/shared'
import { PendingUpdateStateSender } from './pending-update-state-sender'

export type { InteractionKind, OfficeJoinOptions } from '@kangeikai/shared'
export type UpdateStatePayload = OfficePayload<'updateState'>
export type InteractionReceivedPayload = OfficePayload<'interactionReceived'>
export type ReactionReceivedPayload = OfficePayload<'reactionReceived'>
export type SendChatMessagePayload = OfficePayload<'sendChatMessage'>
export type ChatMessageReceivedPayload = OfficePayload<'chatMessageReceived'>

/** `replaced`: the same account joined from another tab or device, so the server closed this connection (issue #232). */
export type ConnectionState = 'connecting' | 'connected' | 'disconnected' | 'replaced'

type ConnectionStateListener = (state: ConnectionState) => void
type RemoteAvatarListener = (sessionId: string, avatar: AvatarState) => void
type RemoteAvatarRemoveListener = (sessionId: string) => void
type InteractionReceivedListener = (payload: InteractionReceivedPayload) => void
type ReactionReceivedListener = (payload: ReactionReceivedPayload) => void
type ChatMessageListener = (payload: ChatMessageReceivedPayload) => void

/** Baked in at build time (adapter-static/SPA — no server to read this at runtime) — see .env.example. */
const DEFAULT_SERVER_URL = PUBLIC_COLYSEUS_URL
/** How long to wait for the server's "sessionProof" message before giving up (see connect()). */
const SESSION_PROOF_TIMEOUT_MS = 5000

/**
 * The raw shape actually on the wire (`AvatarSchema`) — `characterSelection` is a JSON string
 * there (issue #171), not yet the parsed `CharacterSelection` object `AvatarState` exposes to
 * the rest of the client. `toAvatarSnapshot` is the boundary that converts one into the other.
 */
interface AvatarSchemaLike {
  displayName: string
  x: number
  y: number
  direction: AvatarDirection
  motionState: AvatarMotionState
  spriteType: AvatarSpriteType
  presence: AvatarPresence
  speaking: boolean
  characterSelection: string
}

interface OfficeRoomStateShape {
  players: MapSchema<AvatarSchemaLike>
}

/**
 * Minimal room-shape declaration for SDK type inference — deliberately not importing
 * apps/server's actual OfficeRoom/AvatarSchema (separate deployable apps; only
 * packages/shared is shared cross-app). The client decodes room state via Colyseus's
 * reflection handshake regardless of this compile-time annotation.
 */
interface OfficeRoomLike {
  state: OfficeRoomStateShape
  onJoin: (client: unknown, options?: OfficeJoinOptions) => unknown
}

/** Empty string (no selection) or malformed JSON both become `undefined` — never throws. */
function parseCharacterSelection(raw: string): CharacterSelection | undefined {
  if (!raw) {
    return undefined
  }
  try {
    return JSON.parse(raw) as CharacterSelection
  }
  catch {
    return undefined
  }
}

function toAvatarSnapshot(avatar: AvatarSchemaLike): AvatarState {
  return {
    displayName: avatar.displayName,
    x: avatar.x,
    y: avatar.y,
    direction: avatar.direction,
    motionState: avatar.motionState,
    spriteType: avatar.spriteType,
    presence: avatar.presence,
    speaking: avatar.speaking,
    characterSelection: parseCharacterSelection(avatar.characterSelection),
  }
}

/**
 * Connects to the single shared "office" room, throttles/sends the local avatar's state, and
 * exposes both connection-state and remote-avatar events.
 *
 * Automatic reconnection on an ungraceful drop (FR-008) is handled by `@colyseus/sdk`'s
 * `Room` itself (per research.md's decision to rely on Colyseus's built-in mechanism rather
 * than custom reconnect code): on an abnormal close it retries with backoff behind the
 * scenes, reusing the same `Room` instance/session — `onDrop`/`onReconnect` below only
 * surface that as connection-state events; `onLeave` only fires for a genuine leave (a
 * consented disconnect, or the retries giving up once the server's reconnection grace period
 * elapses, per FR-009).
 */
export class RoomConnection {
  private readonly client: Client
  private room: Room<OfficeRoomLike, OfficeRoomStateShape> | undefined

  private readonly connectionListeners = new Set<ConnectionStateListener>()
  private readonly poolListeners = new Set<(event: PoolEvent) => void>()

  onPoolEvent(listener: (event: PoolEvent) => void): () => void {
    this.poolListeners.add(listener)
    return () => {
      this.poolListeners.delete(listener)
    }
  }

  sendPool(command: PoolCommand): void {
    this.room?.send(POOL_COMMAND, command)
  }

  private readonly remoteAddListeners = new Set<RemoteAvatarListener>()
  private readonly remoteChangeListeners = new Set<RemoteAvatarListener>()
  private readonly remoteRemoveListeners = new Set<RemoteAvatarRemoveListener>()
  private readonly interactionReceivedListeners = new Set<InteractionReceivedListener>()
  private readonly reactionReceivedListeners = new Set<ReactionReceivedListener>()
  private readonly chatMessageListeners = new Set<ChatMessageListener>()
  private readonly correctPositionListeners = new Set<(position: Position) => void>()

  private readonly stateSender = new PendingUpdateStateSender(payload => this.room && sendToServer(this.room, 'updateState', payload))
  private proof: string | undefined
  private spawn: Position | undefined
  private speaking = false

  constructor(serverUrl: string = DEFAULT_SERVER_URL) {
    this.client = new Client(serverUrl)
  }

  /**
   * The local participant's Colyseus session id, once connected — MUST be used as the
   * LiveKit `identity` when requesting a proximity token (contracts/livekit-token-endpoint.md
   * "Stability" section, spec 003).
   */
  /** Where the server placed this person on joining (issue #254); `undefined` until it says, or if it never does. */
  get spawnPoint(): Position | undefined {
    return this.spawn
  }

  get sessionId(): string | undefined {
    return this.room?.sessionId
  }

  /**
   * Proves `sessionId` came from `OfficeRoom.onJoin` — MUST be sent as `proof` in the
   * `/livekit-token` request (contracts/livekit-token-endpoint.md), which rejects a token
   * request otherwise (security review finding: it used to accept any identity unverified).
   * `undefined` until the server's "sessionProof" message arrives (or if it never does —
   * e.g. `SESSION_SIGNING_SECRET` unset server-side — in which case proximity audio/video
   * simply fails to connect, per FR-009's independence from movement/presence).
   */
  get sessionProof(): string | undefined {
    return this.proof
  }

  onConnectionStateChange(listener: ConnectionStateListener): () => void {
    this.connectionListeners.add(listener)
    return () => this.connectionListeners.delete(listener)
  }

  /** Fires once per remote participant already present or newly joining (excludes self). */
  onRemoteAvatarAdd(listener: RemoteAvatarListener): () => void {
    this.remoteAddListeners.add(listener)
    return () => this.remoteAddListeners.delete(listener)
  }

  /** Fires whenever a remote participant's avatar state changes. */
  onRemoteAvatarChange(listener: RemoteAvatarListener): () => void {
    this.remoteChangeListeners.add(listener)
    return () => this.remoteChangeListeners.delete(listener)
  }

  /** Fires when a remote participant disappears (leave, or reconnection grace period). */
  onRemoteAvatarRemove(listener: RemoteAvatarRemoveListener): () => void {
    this.remoteRemoveListeners.add(listener)
    return () => this.remoteRemoveListeners.delete(listener)
  }

  /** Fires whenever the server relays a point-to-point interaction (issue #157's "Say Hello") addressed to the local session. */
  onInteractionReceived(listener: InteractionReceivedListener): () => void {
    this.interactionReceivedListeners.add(listener)
    return () => this.interactionReceivedListeners.delete(listener)
  }

  /** Fires whenever another participant in the room triggers an ephemeral emoji reaction. */
  onReactionReceived(listener: ReactionReceivedListener): () => void {
    this.reactionReceivedListeners.add(listener)
    return () => this.reactionReceivedListeners.delete(listener)
  }

  /** Fires for every chat message the server delivers to this person, their own included (the echo). */
  onChatMessageReceived(listener: ChatMessageListener): () => void {
    this.chatMessageListeners.add(listener)
    return () => this.chatMessageListeners.delete(listener)
  }

  /** The server refused a movement and says where to go back to (issue #255). */
  onCorrectPosition(listener: (position: Position) => void): () => void {
    this.correctPositionListeners.add(listener)
    return () => this.correctPositionListeners.delete(listener)
  }

  async connect(options: OfficeJoinOptions): Promise<void> {
    this.emitConnectionState('connecting')
    try {
      const room = await this.client.joinOrCreate<OfficeRoomLike>('office', options)
      this.room = room
      listenToPoolEvents(room, event => this.poolListeners.forEach(listener => listener(event)))
      room.onLeave(code => this.emitConnectionState(code === CLOSE_CODE_SESSION_REPLACED ? 'replaced' : 'disconnected'))
      room.onDrop(() => this.emitConnectionState('connecting'))
      room.onReconnect(() => {
        this.emitConnectionState('connected')
        // A change sent while the connection was down was lost.
        this.sendSpeaking(this.speaking)
      })
      this.bindRemoteAvatarEvents(room)
      this.bindInteractionEvents(room)
      this.bindReactionEvents(room)
      this.bindChatEvents(room)
      // Same tick as the join, like the session proof: registered before anything can be missed.
      listenToOfficeMessage(room, 'spawn', (position) => {
        this.spawn = position
      })
      listenToOfficeMessage(room, 'correctPosition', (position) => {
        for (const listener of this.correctPositionListeners)
          listener(position)
      })
      await this.awaitSessionProof(room)
      this.emitConnectionState('connected')
    }
    catch (error) {
      this.emitConnectionState('disconnected')
      throw error
    }
  }

  /**
   * Waits briefly for the server's "sessionProof" message (sent synchronously from
   * `OfficeRoom.onJoin`, so it's expected almost immediately). Times out rather than hanging
   * forever if it never arrives, so a misconfigured server degrades to "no proximity audio/
   * video" instead of blocking movement/presence sync from ever reporting "connected".
   */
  private awaitSessionProof(room: Room<OfficeRoomLike, OfficeRoomStateShape>): Promise<void> {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        console.warn('kangeikai: no session proof received from server (SESSION_SIGNING_SECRET missing?)')
        resolve()
      }, SESSION_PROOF_TIMEOUT_MS)

      listenToOfficeMessage(room, 'sessionProof', (payload) => {
        clearTimeout(timeout)
        this.proof = payload.proof
        resolve()
      })
    })
  }

  disconnect(): void {
    this.stateSender.reset()
    void this.room?.leave()
    this.room = undefined
  }

  /**
   * Sends the local avatar's state if it changed since the last send, throttled to
   * SEND_INTERVAL_MS. A trailing send is scheduled when throttled so the final state right
   * before movement stops is never dropped.
   */
  sendState(payload: UpdateStatePayload): void {
    if (!this.room) {
      return
    }
    this.stateSender.submit(payload)
  }

  /**
   * Sends a still-pending (throttled) position update immediately instead of waiting for the
   * trailing timer — MUST be called before requesting a private-room LiveKit token (issue #134):
   * the server's private-zone check reads the last position it received via `updateState`, so an
   * HTTP token request racing ahead of a throttled position send can be checked against a stale,
   * "not yet in the zone" position and get rejected.
   */
  flushPendingState(): void {
    this.stateSender.flushPending()
  }

  /** Tells the others whether this person is speaking (issue #185); kept to say again after a reconnect. */
  sendSpeaking(speaking: boolean): void {
    this.speaking = speaking
    if (this.room)
      sendToServer(this.room, 'setSpeaking', { speaking })
  }

  sendPresence(presence: AvatarPresence): void {
    if (this.room)
      sendToServer(this.room, 'setPresence', { presence })
  }

  /** Sends a point-to-point interaction (issue #157's "Say Hello") to `targetSessionId` — the server revalidates both sides' presence before relaying it, so this is a no-op rather than a client-side guarantee. */
  sendInteraction(kind: InteractionKind, targetSessionId: string): void {
    if (this.room)
      sendToServer(this.room, 'interaction', { kind, targetSessionId })
  }

  /** Sends an ephemeral emoji reaction to the room; the server validates presence, format, and cooldown. */
  sendReaction(codepoint: string): void {
    if (this.room)
      sendToServer(this.room, 'sendReaction', { codepoint })
  }

  /**
   * Asks the server to deliver a chat message. Nothing is shown until the server echoes it back
   * (`onChatMessageReceived`): the server decides who may talk to whom, so there is no optimistic append.
   * A zone message first sends the still-pending position (as for the LiveKit token, issue #134): the
   * server checks the zone against the last position it received, so a message sent right after
   * entering the zone could otherwise be judged against a stale one and dropped.
   */
  sendChatMessage(payload: SendChatMessagePayload): void {
    if (!this.room)
      return
    if (payload.scope === 'zone')
      this.flushPendingState()
    sendToServer(this.room, 'sendChatMessage', payload)
  }

  private bindRemoteAvatarEvents(room: Room<OfficeRoomLike, OfficeRoomStateShape>): void {
    const callbacks = getStateCallbacks(room)

    callbacks(room.state).players.onAdd((avatar, sessionId) => {
      if (sessionId === room.sessionId) {
        return
      }
      this.emitRemoteAvatar(this.remoteAddListeners, sessionId, avatar)
      callbacks(avatar).onChange(() => this.emitRemoteAvatar(this.remoteChangeListeners, sessionId, avatar))
    })

    callbacks(room.state).players.onRemove((_avatar, sessionId) => {
      if (sessionId === room.sessionId) {
        return
      }
      for (const listener of this.remoteRemoveListeners) {
        listener(sessionId)
      }
    })
  }

  private bindInteractionEvents(room: Room<OfficeRoomLike, OfficeRoomStateShape>): void {
    listenToOfficeMessage(room, 'interactionReceived', (payload) => {
      for (const listener of this.interactionReceivedListeners) {
        listener(payload)
      }
    })
  }

  private bindReactionEvents(room: Room<OfficeRoomLike, OfficeRoomStateShape>): void {
    listenToOfficeMessage(room, 'reactionReceived', (payload) => {
      for (const listener of this.reactionReceivedListeners) {
        listener(payload)
      }
    })
  }

  private bindChatEvents(room: Room<OfficeRoomLike, OfficeRoomStateShape>): void {
    listenToOfficeMessage(room, 'chatMessageReceived', (payload) => {
      for (const listener of this.chatMessageListeners) {
        listener(payload)
      }
    })
  }

  private emitRemoteAvatar(listeners: Set<RemoteAvatarListener>, sessionId: string, avatar: AvatarSchemaLike): void {
    const snapshot = toAvatarSnapshot(avatar)
    for (const listener of listeners) {
      listener(sessionId, snapshot)
    }
  }

  private emitConnectionState(state: ConnectionState): void {
    for (const listener of this.connectionListeners) {
      listener(state)
    }
  }
}
