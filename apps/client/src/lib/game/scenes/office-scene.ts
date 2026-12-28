import type { CallPerson, CallSituation } from '$lib/av/call-tiles'
import type { MediaIntent } from '$lib/av/devices/media-intent'
import type { AvatarPosition } from '$lib/av/proximity-audio-controller'
import type { ActiveReaction } from '$lib/game/e2e-hook'
import type { HoverTarget } from '$lib/game/entities/avatar-hover'
import type { PathfindingGrid } from '$lib/game/map/pathfinding'
import type { InteractionReceivedPayload, ReactionReceivedPayload } from '$lib/network/room-connection'
import type { Place } from '$lib/people/place'
import type { AvatarDirection, AvatarMotionState, AvatarPresence, AvatarSpriteType, AvatarState, CharacterSelection, CollisionRect, GameTable, PrivateZone, TiledSpaceObject } from '@kangeikai/shared'
import avatarManIdleUrl from '$lib/assets/sprites/avatar-man-idle.png?url'
import avatarManWalkUrl from '$lib/assets/sprites/avatar-man-walk.png?url'
import avatarWomanIdleUrl from '$lib/assets/sprites/avatar-woman-idle.png?url'
import avatarWomanWalkUrl from '$lib/assets/sprites/avatar-woman-walk.png?url'
import { CallTiles } from '$lib/av/call-tiles'
import { deviceLostText } from '$lib/av/devices/device-status-text'
import { LocalAvSession } from '$lib/av/local-av-session'
import { snapshotRoom } from '$lib/av/room-snapshot'
import { screenShareGridState } from '$lib/av/screen-share-grid-state.svelte'
import { screenShareOverlayState } from '$lib/av/screen-share-overlay-state.svelte'
import { videoOverlayState } from '$lib/av/video-overlay-state.svelte'
import { buildCharacterManifest } from '$lib/character/character-pieces'
import { composeCharacterSheets, loadImageElement } from '$lib/character/compose-character'
import { BusyPresenceStore } from '$lib/entry/busy-presence-store'
import { attentionEffect } from '$lib/game/attention-effect'
import { clampedCameraCenter, clampZoom, fitToMapZoom } from '$lib/game/camera/camera-math'
import { registerE2eHook } from '$lib/game/e2e-hook'
import { Avatar, AVATAR_FRAME_RANGES, getSpriteAnimation, MOTION_STATE_ANIMATIONS } from '$lib/game/entities/avatar'
import { resolveHoverTargetPosition } from '$lib/game/entities/avatar-hover'
import { AvatarNameLabel } from '$lib/game/entities/avatar-name-label'
import { AvatarReaction } from '$lib/game/entities/avatar-reaction'
import { blocksOfficeInput, isTypingTarget, nextOverlayRefresh } from '$lib/game/games/game-input'
import { gameSessionState } from '$lib/game/games/game-session-state.svelte'
import { TableGlow } from '$lib/game/games/table-glow'
import { AutoWalkController } from '$lib/game/input/auto-walk-controller'
import { DoubleClickDetector } from '$lib/game/input/double-click-detector'
import { FollowController } from '$lib/game/input/follow-controller'
import { MovementController } from '$lib/game/input/movement-controller'
import { applyPositionCorrection } from '$lib/game/input/position-correction'
import { queueActiveMapLoad } from '$lib/game/map/active-map'
import { resolveApproachPoint } from '$lib/game/map/approach-point'
import { buildPathfindingGrid, findPath } from '$lib/game/map/pathfinding'
import { HoverDelay, spotlightTarget, zoneNameShown } from '$lib/game/map/zone-hover'
import { ZoneSpotlight } from '$lib/game/map/zone-spotlight'
import { RoomConnection } from '$lib/network/room-connection'
import { avatarProfileState } from '$lib/people/avatar-profile-state.svelte'
import { followState } from '$lib/people/follow-state.svelte'
import { placeOf, samePlace } from '$lib/people/place'
import { emojiFavoritesState } from '$lib/reactions/emoji-favorites-state.svelte'
import { reactionSlotFromKeyEvent } from '$lib/reactions/reaction-shortcuts'
import { attentionModalState } from '$lib/ui/attention-modal-state.svelte'
import { toastState } from '$lib/ui/toast-state.svelte'
import { feetHitbox, isValidCharacterSelection, privateZoneAt, ReactionCooldown, resolveGameTables, resolvePrivateZones, selectGameTable, tableContains } from '@kangeikai/shared'
import Phaser from 'phaser'

/** Emitted on `game.events` with the session's `MediaControls` once a room's media is applied: the first time, and again after every room switch (T017 — see +page.svelte). */
export const MEDIA_CONTROLS_READY_EVENT = 'mediacontrols-ready'

/** Emitted on `game.events` when local presence changes (busy unpublish / restore). */
export const LOCAL_PRESENCE_EVENT = 'local-presence'

/**
 * Emitted on `game.events` when the local screen-share track is unpublished for any reason
 * other than a room switch (own toggle, or the browser's native "Stop sharing" control) — see
 * `MediaControls`'s `onScreenShareEnded` callback, wired in `applyMediaControls`.
 */
export const SCREEN_SHARE_ENDED_EVENT = 'screen-share-ended'

/**
 * Emitted on `game.events` with the local participant's current `ConnectionQuality` (issue
 * #132) whenever `MediaControls`'s own LiveKit listener fires — including once immediately each
 * time it starts on a room (the first one and every `switchRoom`), not just on a genuine change.
 */
export const CONNECTION_QUALITY_CHANGED_EVENT = 'connection-quality-changed'

/**
 * Emitted on `game.events` when the Colyseus room join is rejected (most commonly a wrong/
 * missing access code, `OfficeRoom.onAuth`) — `+page.svelte` tears down the game and returns
 * to `EntryForm` on this event, since there's no meaningful in-game state to show otherwise.
 */
export const ROOM_JOIN_FAILED_EVENT = 'room-join-failed'

/**
 * Emitted on `game.events` once the Colyseus room join actually succeeds — `+page.svelte` uses
 * this (rather than assuming success the instant the game is constructed) to know when it's
 * safe to reveal the map, instead of it flashing visible during the connect attempt right
 * before a possible rejection (`ROOM_JOIN_FAILED_EVENT`).
 */
export const ROOM_JOINED_EVENT = 'room-joined'

/**
 * Emitted on `game.events` as soon as `RoomConnection` exists (before `connect()` resolves) —
 * `+page.svelte`'s members sidebar subscribes directly to the instance's event hooks rather
 * than going through this scene's per-frame loop.
 */
export const ROOM_CONNECTION_READY_EVENT = 'room-connection-ready'

/** Emitted on `game.events` when a "Say Hello" (issue #157) arrives for the local session. */
/**
 * Emitted once the map's zones are resolved, with the `PrivateZone[]`: the People list names a
 * person's place from them (#342).
 */
export const ZONES_READY_EVENT = 'zones-ready'

/**
 * Emitted with the `Place` the local avatar is in each time it changes (#342), not on
 * every step. Starts once the server has placed the avatar, so a start-up position is never named.
 */
export const LOCAL_PLACE_EVENT = 'local-place'

export const HELLO_RECEIVED_EVENT = 'hello-received'

/**
 * Emitted on `game.events` when a "chamar atenção" (issue #158) arrives for the local session —
 * only once the camera shake below has finished (`SHAKE_COMPLETE`), never simultaneously with
 * it (#158's grill: shake first, modal only after).
 */
export const ATTENTION_RECEIVED_EVENT = 'attention-received'

const KEY_TO_DIRECTION: Record<string, AvatarDirection> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
}

/** Either Shift key holds the sprint modifier. */
const SPRINT_KEYS = new Set(['ShiftLeft', 'ShiftRight'])

/** Accent color already used elsewhere in the app (e.g. entry-form.svelte's submit button). */
const WALK_TARGET_MARKER_COLOR = 0xE8A9C9
/** Same red as the busy indicator (avatar-name-label.ts) — reused for "not accessible" feedback. */
const INVALID_TARGET_MARKER_COLOR = 0xEF4444
const TARGET_MARKER_RADIUS_PX = 6
const INVALID_TARGET_MARKER_DURATION_MS = 300
/** "Go to" (issue #159) stops one tile short of the target's exact position, not on top of them — tiles are 32px. */
const GO_TO_STOP_DISTANCE_PX = 32
/** Shown for both an off-map click and an on-map click with no open route to it (#92) — from the user's point of view the result is the same. */
const PATH_UNREACHABLE_MESSAGE = 'Não é possível chegar até aí'

/**
 * "Follow" (issue #160) keeps this much distance from the followed avatar — a "companion" gap
 * rather than "Go to"'s one-time snapshot distance. Comfortably above `ARRIVAL_TOLERANCE_PX` so
 * the route settles instead of endlessly recalculating right at the stop line (see the issue's
 * risk note).
 */
const FOLLOW_STANDOFF_DISTANCE_PX = 40
/**
 * How far the followed avatar has to move (since the last recalculated route) before "Follow"
 * recomputes its path — recalculating on every frame the target so much as twitches would thrash
 * `findPath`/`setPath` for no visible benefit; this threshold keeps recalculation proportional to
 * actual movement instead.
 */
const FOLLOW_RETARGET_THRESHOLD_PX = 24

/**
 * "Chamar atenção" (issue #158) camera shake — moderate on purpose, well under Phaser's own
 * default intensity (0.05): noticeable without making the screen hard to read for the ~1/3
 * second it runs. The issue's own risk note flags this as needing visual calibration — adjust
 * if it ends up feeling too strong/too subtle once seen live.
 */
const ATTENTION_SHAKE_DURATION_MS = 350
const ATTENTION_SHAKE_INTENSITY = 0.015

/**
 * Pathfinding grid cell size (#92) — half a tile (tiles are 32px), giving routes room to fit
 * through doorways/gaps without the grid resolution itself being the limiting factor. Cheap at
 * this map's scale (tens of thousands of cells) either way; see pathfinding.ts.
 */
const PATHFINDING_CELL_SIZE_PX = 16

/** Frame width/height for every avatar spritesheet (768x64px, 32px-wide frames — see avatar.ts). */
const AVATAR_FRAME_SIZE = { frameWidth: 32, frameHeight: 64 }

/** Reuses the same accent color — both are "this is an avatar-related highlight" markers. */
const HOVER_RING_COLOR = WALK_TARGET_MARKER_COLOR
const HOVER_RING_STROKE_WIDTH = 2
/** Soft fill so the ring reads as a highlight glow without hiding the sprite art under it. */
const HOVER_RING_FILL_ALPHA = 0.15
/**
 * Radius of both the hover ring and its hit area — what you see is exactly what triggers it.
 */
const AVATAR_HOVER_RADIUS_PX = 36
/**
 * Shifts the ring/hit area down from the raw frame middle, toward the feet — a middle ground
 * between the frame's geometric center and `feetHitbox`'s bottom edge in avatar.ts
 * (`y + SPRITE_HEIGHT / 2`): fully anchoring at the feet needed a much bigger radius to avoid
 * clipping the head (the sprite is top-heavy — a wide hat over comparatively thin legs), which
 * read as too large; this keeps the ring compact while still leaning toward "stands in it"
 * rather than "centered on the torso".
 */
const AVATAR_VISUAL_CENTER_OFFSET_Y = 16

const AVATAR_SPRITE_TYPES: AvatarSpriteType[] = ['man', 'woman']

/**
 * Texture key for a spriteType+segment's spritesheet, e.g. "man-idle". Shared by all four
 * directions' animations, which each play a different frame range from the same sheet.
 * `'custom'` (issue #170) is the local player's Character Creator avatar — see
 * `getSpriteAnimation`'s doc comment in avatar.ts.
 */
function avatarTextureKey(spriteType: AvatarSpriteType | 'custom', segment: 'idle' | 'walk'): string {
  return `${spriteType}-${segment}`
}

/**
 * Texture key for a specific remote player's composed Character Creator sheet (issue #171).
 * Unlike the local player's single `'custom'` key, every remote session needs its own — each
 * one's composed sheet is different pixel content, so they can't share a texture/animation key
 * the way the static `man`/`woman` ones do.
 */
function remoteAvatarTextureKey(sessionId: string, segment: 'idle' | 'walk'): string {
  return `remote-${sessionId}-${segment}`
}

function remoteCustomAnimationKey(sessionId: string, motionState: AvatarMotionState, direction: AvatarDirection): string {
  return `remote-${sessionId}-${motionState}-${direction}`
}

/**
 * Native tile size (1 tile-px = 1 screen-px) — the starting zoom on load and the level scroll-
 * wheel zooming (#89) returns toward as you zoom back out, before hitting `minZoom`.
 */
const DEFAULT_ZOOM = 1

/** How much closer scroll-wheel zoom-in can get, relative to `DEFAULT_ZOOM` (#89). */
const MAX_ZOOM = DEFAULT_ZOOM * 2

/**
 * Multiplicative zoom-per-wheel-event factor: `zoom *= exp(-deltaY * WHEEL_ZOOM_SENSITIVITY)`.
 * Exponential (rather than a flat per-event step) keeps a wheel notch feeling like the same
 * proportional zoom change regardless of the current zoom level. Tuned so a typical mouse
 * wheel notch (~100px deltaY) changes zoom by roughly 10%; trackpads report smaller, more
 * frequent deltas and so zoom more smoothly per physical scroll gesture.
 */
const WHEEL_ZOOM_SENSITIVITY = 0.001

/** Duration of the eased `camera.zoomTo` tween triggered by each wheel event (#89). */
const ZOOM_TWEEN_DURATION_MS = 150

interface RemoteAvatarEntry {
  /** `x`/`y` hold the latest raw position received over the network (the interpolation target). */
  avatar: Avatar
  view: Phaser.GameObjects.Sprite
  nameLabel: AvatarNameLabel
  reaction: AvatarReaction
  presence: AvatarPresence
  /** Otherwise only readable through `nameLabel` (no getter) — issue #141's pending video-overlay placeholders need it directly. */
  displayName: string
  /** Currently rendered position — eased toward `avatar.x/y` each frame, see `updateRemoteAvatarViews`. */
  renderX: number
  renderY: number
  /**
   * True once this session's Character Creator textures/animations have been registered
   * (issue #171's `applyRemoteCharacterAppearance`) — false while that composition is still in
   * flight, or if the avatar has no `characterSelection` at all, in which case it just renders
   * from `spriteType` like before. Drives both which animation key to play and whether
   * `removeRemoteAvatar` has per-session textures/animations to clean up.
   */
  hasCustomAppearance: boolean
}

/**
 * Exponential-smoothing time constant (seconds) for remote avatar rendering (T026): network
 * updates land in discrete ~50ms steps (`room-connection.ts`'s `SEND_INTERVAL_MS`), but
 * `view.setPosition` used to snap straight to each one, visibly "stepping" on other clients'
 * screens. Easing the rendered position toward the latest received one each frame — instead of
 * jumping to it — smooths that out; the local player is unaffected (fully client-predicted,
 * see `update()`). Distance-based logic (proximity/zone/video ordering) still reads `avatar.x/y`
 * directly, so it always sees the true, un-eased network position.
 */
const REMOTE_AVATAR_SMOOTHING_TAU_SECONDS = 0.08

/**
 * Passed via `game.scene.add('office', OfficeScene, true, data)` — the signed-in person's
 * confirmed profile from the entry form, plus the ticket to join with (issue #232).
 */
export interface OfficeSceneData {
  displayName: string
  spriteType: AvatarSpriteType
  /**
   * Short-lived pass for this join (`POST /api/session-ticket`), checked server-side in
   * `OfficeRoom.onAuth` (issue #232). Who the person is comes from the account behind it.
   */
  ticket: string
  /**
   * The Character Creator's composed idle/walk sheets (issue #167/#168), if the account has one —
   * `undefined` for a profile saved before the creator existed. Renders the *local* avatar
   * (issue #170).
   */
  customAvatarSheets?: { idle: string, walk: string }
  /**
   * Whether to enter with the microphone and camera on: what the switches on the entry screen
   * said (issue #246).
   */
  initialMedia: MediaIntent
}

export class OfficeScene extends Phaser.Scene {
  private gameTables: GameTable[] = []
  private tableGlows = new Map<string, TableGlow>()
  private gameWasOpen = false
  /** Next frame time the video-strip view models may be rebuilt (see `nextOverlayRefresh`). */
  private overlayRefreshDueAt = 0

  private officeInputBlocked(): boolean {
    return blocksOfficeInput({
      gameOpen: gameSessionState.open,
      screenShareOpen: screenShareOverlayState.expanded,
      attentionOpen: attentionModalState.open,
      kickNotice: Boolean(gameSessionState.kickNotice),
      screenSharePopoverOpen: screenShareOverlayState.popoverOpen,
      dialogOpen: typeof document !== 'undefined' && document.querySelector('dialog[open]') !== null,
      busy: this.presence === 'busy',
      typing: isTypingTarget(document.activeElement),
    })
  }

  private hoveredGameTable(): GameTable | undefined {
    const pointer = this.input.activePointer
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
    return this.gameTables.find(table => tableContains(table, point.x, point.y))
  }

  private openGameTable(table: GameTable): void {
    this.stopFollow()
    this.movementController.clear()
    this.autoWalkController.cancel()
    this.clearWalkTargetMarker()
    avatarProfileState.close()
    this.roomConnection.sendState({ x: this.avatar.x, y: this.avatar.y, direction: this.avatar.direction, motionState: 'idle' })
    gameSessionState.openTable(table.id)
  }

  private updateGameInteraction(): void {
    const hovered = this.hoveredGameTable()
    const nearby = selectGameTable(this.gameTables, this.avatar.x, this.avatar.y, hovered?.id)
    const highlighted = !this.officeInputBlocked() && hovered?.id === nearby?.id ? nearby?.id : undefined
    for (const [id, glow] of this.tableGlows)
      glow.setActive(id === highlighted)
  }

  private readonly movementController = new MovementController()
  private readonly autoWalkController = new AutoWalkController()
  private readonly followController = new FollowController()
  private readonly doubleClickDetector = new DoubleClickDetector()
  private walkTargetMarker: Phaser.GameObjects.Arc | undefined
  private hoveredTarget: HoverTarget | undefined
  private hoverRing: Phaser.GameObjects.Arc | undefined
  private readonly busyPresenceStore = new BusyPresenceStore()
  private readonly roomConnection = new RoomConnection()
  private readonly avSession = new LocalAvSession({
    identity: () => {
      const { sessionId, sessionProof } = this.roomConnection
      return sessionId ? { identity: sessionId, name: this.displayName, proof: sessionProof ?? '' } : undefined
    },
    getPresence: () => this.presence,
    flushPosition: () => this.roomConnection.flushPendingState(),
    events: {
      onMediaReady: controls => this.game.events.emit(MEDIA_CONTROLS_READY_EVENT, controls),
      onPresenceApplied: presence => this.game.events.emit(LOCAL_PRESENCE_EVENT, presence),
      onScreenShareEnded: () => this.game.events.emit(SCREEN_SHARE_ENDED_EVENT),
      onConnectionQualityChanged: quality => this.game.events.emit(CONNECTION_QUALITY_CHANGED_EVENT, quality),
      onScreenShareHandoffFailed: () => toastState.show('Couldn\'t continue screen share — try sharing again'),
      onPrivateRoomConnect: () => this.callTiles.reset(),
      onDeviceLost: kind => toastState.show(deviceLostText(kind)),
      onSpeakingChanged: (speaking) => {
        this.avatarNameLabel.setSpeaking(speaking)
        this.roomConnection.sendSpeaking(speaking)
      },
    },
  })

  private readonly remoteAvatars = new Map<string, RemoteAvatarEntry>()
  private avatar!: Avatar
  private avatarView!: Phaser.GameObjects.Sprite
  private avatarNameLabel!: AvatarNameLabel
  private avatarReaction!: AvatarReaction
  private readonly reactionCooldown = new ReactionCooldown()
  private unsubscribeReactionReceived: (() => void) | undefined
  private mapWidthPx = 0
  private mapHeightPx = 0
  /** The map's `collisions` layer, read once in `create()` — also passed to `findPath` for its exact-goal-point check (#92). */
  private colliders: readonly CollisionRect[] = []
  /** Built once from `colliders` in `create()` (#92) — see pathfinding.ts. */
  private pathfindingGrid!: PathfindingGrid
  /**
   * The zoom `handleWheel`/`handleResize` are steering the camera toward (#89) — read back on
   * resize instead of `camera.zoom` since a `zoomTo` tween may still be mid-flight.
   */
  private targetZoom = DEFAULT_ZOOM
  /** Recomputed on `create()`/resize from the current viewport — see `resolveMinZoom` (#89). */
  private minZoom = DEFAULT_ZOOM
  private mapKey!: string
  private displayName!: string
  private spriteType!: AvatarSpriteType
  /** Set from `OfficeSceneData.customAvatarSheets` — see `localVisualKey()`. */
  private customAvatarSheets: { idle: string, walk: string } | undefined
  /** Computed once — reused by `applyRemoteCharacterAppearance` to sanity-check a remote selection before composing it. */
  private readonly characterManifest = buildCharacterManifest()
  private ticket!: string
  private initialMedia!: MediaIntent
  private presence: AvatarPresence = 'available'
  /** Tracks the screen-share overlay's previous open state, to edge-trigger `movementController.clear()` (#100) only on the transition into it, not every frame it stays open. */
  private wasScreenShareOverlayExpanded = false
  /** Same edge-trigger care as `wasScreenShareOverlayExpanded`, for the "chamar atenção" (#158) blocking modal. */
  private wasAttentionModalOpen = false
  /** Same edge-trigger care, for focus entering an input or textarea (the chat composer): a key held while focus moves there must not keep the avatar walking. */
  private wasTyping = false
  /** The `spaces` layer's `private: true` objects, read once in `create()` (issue #151's spotlight needs the same zones `PrivateRoomController` already gets). */
  private privateZones: readonly PrivateZone[] = []
  private zoneSpotlight!: ZoneSpotlight
  private readonly zoneHoverDelay = new HoverDelay()
  /** Set once the server has placed the local avatar (so its position means something), then the place last reported. */
  private placed = false
  private reportedPlace: Place | undefined
  /** Whether the mouse is over the game canvas: the pointer keeps its last position when it goes onto the HUD, so the position alone says nothing. */
  private pointerOverCanvas = false
  private readonly callTiles = new CallTiles()

  constructor() {
    super('office')
  }

  init(data: OfficeSceneData): void {
    this.displayName = data.displayName
    this.spriteType = data.spriteType
    this.customAvatarSheets = data.customAvatarSheets
    this.ticket = data.ticket
    this.initialMedia = data.initialMedia
  }

  preload(): void {
    this.mapKey = queueActiveMapLoad(this).key

    this.load.spritesheet(avatarTextureKey('man', 'idle'), avatarManIdleUrl, AVATAR_FRAME_SIZE)
    this.load.spritesheet(avatarTextureKey('man', 'walk'), avatarManWalkUrl, AVATAR_FRAME_SIZE)
    this.load.spritesheet(avatarTextureKey('woman', 'idle'), avatarWomanIdleUrl, AVATAR_FRAME_SIZE)
    this.load.spritesheet(avatarTextureKey('woman', 'walk'), avatarWomanWalkUrl, AVATAR_FRAME_SIZE)

    // The composed sheets are already-decoded data URLs (issue #167), not files on disk — Phaser's
    // loader accepts a data: URL here exactly like a real one, so this needs no different loading
    // mechanism from the four static sheets above.
    if (this.customAvatarSheets) {
      this.load.spritesheet(avatarTextureKey('custom', 'idle'), this.customAvatarSheets.idle, AVATAR_FRAME_SIZE)
      this.load.spritesheet(avatarTextureKey('custom', 'walk'), this.customAvatarSheets.walk, AVATAR_FRAME_SIZE)
    }
  }

  /** Which texture/animation key the *local* avatar's sprite should use — the Character Creator's `custom` sheets when the account has one, else the static `spriteType` sheets (issue #170). */
  private localVisualKey(): AvatarSpriteType | 'custom' {
    return this.customAvatarSheets ? 'custom' : this.spriteType
  }

  create(): void {
    const map = this.make.tilemap({ key: this.mapKey })

    // map.addTilesetImage() looks up a tileset by name and only binds the image to the
    // FIRST match, which silently leaves any later same-named tileset entry's tiles
    // textureless (this bit welcome.tmj in the past — two tileset entries both named
    // "Room_Builder_32x32", same source image, two separate gid ranges). Bind every
    // tileset entry's image directly instead; layer creation resolves each tile's
    // tileset by gid range, not by name, so this is safe even with duplicate names.
    for (const tileset of map.tilesets) {
      tileset.setImage(this.textures.get(tileset.name))
    }

    for (const layerData of map.layers) {
      map.createLayer(layerData.name, map.tilesets, 0, 0)
    }

    this.mapWidthPx = map.widthInPixels
    this.mapHeightPx = map.heightInPixels
    this.minZoom = this.resolveMinZoom(this.cameras.main.width, this.cameras.main.height)
    this.targetZoom = DEFAULT_ZOOM
    this.cameras.main.setZoom(this.targetZoom)

    // The "spaces" object layer's `private: true` objects — each one an isolated conversation
    // room, not an ambient-volume zone (spec 004's private-room refactor).
    const spaceObjects = (map.getObjectLayer('spaces')?.objects ?? []) as TiledSpaceObject[]
    this.privateZones = resolvePrivateZones(spaceObjects)
    this.avSession.setZones(this.privateZones)
    this.game.events.emit(ZONES_READY_EVENT, this.privateZones)
    this.gameTables = resolveGameTables(map.getObjectLayer('games')?.objects ?? [])
    for (const table of this.gameTables) {
      const layer = map.layers.find(layer => layer.name.endsWith(`/${table.id}/table`))?.tilemapLayer
      if (layer)
        this.tableGlows.set(table.id, new TableGlow(this, layer, table))
    }
    const disconnectGameSession = gameSessionState.connect(this.roomConnection)
    const removeGameErrors = this.roomConnection.onPoolEvent((event) => {
      if (event.kind === 'error' && !gameSessionState.open)
        toastState.show(event.message)
    })

    this.zoneSpotlight = new ZoneSpotlight(this, this.mapWidthPx, this.mapHeightPx)

    // Only add 'custom' to the list actually animated if its textures were loaded in preload()
    // (this.customAvatarSheets set) — generateFrameNumbers would fail against a texture that
    // was never registered.
    const visualKeysToAnimate: readonly (AvatarSpriteType | 'custom')[] = this.customAvatarSheets
      ? [...AVATAR_SPRITE_TYPES, 'custom']
      : AVATAR_SPRITE_TYPES

    for (const spriteType of visualKeysToAnimate) {
      for (const motionState of Object.keys(MOTION_STATE_ANIMATIONS) as AvatarMotionState[]) {
        const { textureSegment, frameRate } = MOTION_STATE_ANIMATIONS[motionState]
        const textureKey = avatarTextureKey(spriteType, textureSegment)
        for (const direction of Object.keys(AVATAR_FRAME_RANGES) as AvatarDirection[]) {
          this.anims.create({
            key: getSpriteAnimation(spriteType, motionState, direction).key,
            frames: this.anims.generateFrameNumbers(textureKey, AVATAR_FRAME_RANGES[direction]),
            frameRate,
            repeat: -1,
          })
        }
      }
    }

    // Where the avatar really starts is up to the server (issue #254), which draws it from the map's
    // `respawn` layer and says so on joining. Until then the map's center holds the place; the entry
    // screen covers the map while the join is pending, so nobody sees the avatar move.
    const spawnPoint = { x: this.mapWidthPx / 2, y: this.mapHeightPx / 2 }

    this.avatar = new Avatar(spawnPoint.x, spawnPoint.y, this.spriteType, this.mapWidthPx, this.mapHeightPx)

    // The "collisions" object layer's rectangles block the local avatar's movement — every
    // object counts, regardless of name, since none carry a distinguishing custom property.
    const collisionObjects = (map.getObjectLayer('collisions')?.objects ?? []).map(object => ({
      x: object.x ?? 0,
      y: object.y ?? 0,
      width: object.width ?? 0,
      height: object.height ?? 0,
    }))
    this.avatar.setColliders(collisionObjects)
    this.colliders = collisionObjects
    this.pathfindingGrid = buildPathfindingGrid(
      collisionObjects,
      this.mapWidthPx,
      this.mapHeightPx,
      PATHFINDING_CELL_SIZE_PX,
      feetHitbox,
    )

    this.avatarView = this.add.sprite(this.avatar.x, this.avatar.y, avatarTextureKey(this.localVisualKey(), 'idle'))
    this.avatarView.anims.play(getSpriteAnimation(this.localVisualKey(), this.avatar.motionState, this.avatar.direction).key)
    this.makeAvatarHoverable(this.avatarView, 'local')
    this.avatarNameLabel = new AvatarNameLabel(this, this.avatar.x, this.avatar.y, 'You')
    this.avatarReaction = new AvatarReaction(this, this.avatar.x, this.avatar.y)

    this.input.keyboard?.on('keydown', this.handleKeyDown, this)
    this.input.keyboard?.on('keyup', this.handleKeyUp, this)
    this.input.on('pointerdown', this.handlePointerDown, this)
    this.input.on('pointermove', this.handlePointerOverCanvas)
    this.input.on('gameout', this.handlePointerLeftCanvas)
    this.input.on('wheel', this.handleWheel, this)
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this)
    this.game.events.on(Phaser.Core.Events.BLUR, this.handleBlur, this)

    // No onRemoteAvatarAdd wiring here: `state.x/y` at add-time is still the server's spawn
    // placeholder (issue #143), not the joining player's real (client-resolved) respawn point.
    // updateRemoteAvatar's fallback below spawns the avatar on the first real position update
    // instead, so it never renders at the placeholder.
    this.roomConnection.onRemoteAvatarChange((sessionId, state) => this.updateRemoteAvatar(sessionId, state))
    this.roomConnection.onRemoteAvatarRemove(sessionId => this.removeRemoteAvatar(sessionId))
    this.roomConnection.onInteractionReceived(payload => this.handleInteractionReceived(payload))
    this.unsubscribeReactionReceived = this.roomConnection.onReactionReceived(payload => this.handleReactionReceived(payload))
    this.roomConnection.onCorrectPosition(position => applyPositionCorrection(this.avatar, this.autoWalkController, position))
    this.game.events.emit(ROOM_CONNECTION_READY_EVENT, this.roomConnection)
    this.presence = this.busyPresenceStore.load()
    this.avatarNameLabel.setPresence(this.presence)
    this.roomConnection.connect({
      ticket: this.ticket,
      presence: this.presence,
    })
      .then(() => {
        const spawn = this.roomConnection.spawnPoint
        if (spawn) {
          this.avatar.x = spawn.x
          this.avatar.y = spawn.y
        }
        this.placed = true
        this.game.events.emit(ROOM_JOINED_EVENT)
        this.avSession.connect(this.initialMedia)
      })
      .catch((error: unknown) => {
        console.warn('kangeikai: failed to connect to the shared room', error)
        this.game.events.emit(ROOM_JOIN_FAILED_EVENT)
      })

    videoOverlayState.setRetryHandler(() => this.retryPrivateRoomConnection())
    // End-to-end tests only (issue #227): lets them place the avatar without walking there.
    const unregisterE2eHook = import.meta.env.VITE_E2E === 'true'
      ? registerE2eHook({
          teleport: (x, y) => {
            this.avatar.x = x
            this.avatar.y = y
          },
          position: () => ({ x: this.avatar.x, y: this.avatar.y }),
          activeRoom: () => (this.avSession.privateRoom ? 'private' : 'office'),
          toast: message => toastState.show(message),
          spotlightZone: () => this.zoneSpotlight.targetLabel,
          zoneName: () => this.zoneSpotlight.shownName,
          zonePoint: label => this.zonePagePoint(label),
          speakingNames: () => this.speakingNames(),
          activeReactions: () => this.activeReactions(),
        })
      : undefined

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unregisterE2eHook?.()
      this.unsubscribeReactionReceived?.()
      this.unsubscribeReactionReceived = undefined
      this.reactionCooldown.clearAll()
      this.avatarReaction.destroy()
      for (const entry of this.remoteAvatars.values()) {
        entry.reaction.destroy()
      }
      this.tableGlows.forEach(glow => glow.destroy())
      this.tableGlows.clear()
      disconnectGameSession()
      removeGameErrors()
      this.input.keyboard?.off('keydown', this.handleKeyDown, this)
      this.input.keyboard?.off('keyup', this.handleKeyUp, this)
      this.input.off('pointerdown', this.handlePointerDown, this)
      this.input.off('pointermove', this.handlePointerOverCanvas)
      this.input.off('gameout', this.handlePointerLeftCanvas)
      this.input.off('wheel', this.handleWheel, this)
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this)
      this.game.events.off(Phaser.Core.Events.BLUR, this.handleBlur, this)
      this.roomConnection.disconnect()
      this.avSession.disconnect()
      videoOverlayState.setRetryHandler(null)
      videoOverlayState.set([])
    })
  }

  async toggleBusyPresence(): Promise<void> {
    await this.setLocalPresence(this.presence === 'busy' ? 'available' : 'busy')
  }

  /**
   * Single source of truth for local busy toggles (keyboard + HUD): updates local state, sends
   * presence to Colyseus, persists the per-tab choice, applies media busy suppression, then
   * notifies the page. Refuses to enter busy while screen sharing (#105) — busy would otherwise
   * leave the screen-share track published behind the AV isolation it promises.
   */
  async setLocalPresence(presence: AvatarPresence): Promise<void> {
    if (presence === this.presence) {
      return
    }
    if (this.avSession.isBusyBlocked(presence)) {
      toastState.show('Stop sharing your screen to go Busy')
      return
    }
    this.presence = presence
    // Ahead of the media awaits below: the nameplate should never wait on LiveKit to reflect
    // a toggle the person just made.
    this.avatarNameLabel.setPresence(presence)
    if (presence === 'busy') {
      this.movementController.clear()
    }
    this.roomConnection.sendPresence(presence)
    this.busyPresenceStore.save(presence)
    await this.avSession.setBusy(presence === 'busy')
    this.game.events.emit(LOCAL_PRESENCE_EVENT, presence)
  }

  /**
   * "Say Hello" (issue #157) — sends a lightweight point-to-point nudge to `targetSessionId`.
   * No local busy/existence check here: `avatar-profile-panel.svelte` already hides the button
   * while the viewed person is busy, and the server is the actual source of truth either way
   * (revalidates both sides' presence before relaying, per the issue's grill). Shows the
   * sender's own transient confirmation toast immediately — optimistic, since there's no
   * ack/nack from the server either way for this fire-and-forget message.
   */
  sendHello(targetSessionId: string): void {
    this.roomConnection.sendInteraction('hello', targetSessionId)
    toastState.show('Hello sent')
  }

  /** "Chamar atenção" (issue #158) — same shape as `sendHello`, just a different `kind`. */
  sendAttention(targetSessionId: string): void {
    this.roomConnection.sendInteraction('attention', targetSessionId)
    toastState.show('Attention sent')
  }

  /** Triggers an ephemeral emoji reaction from the UI tray or picker, respecting busy/cooldown. */
  reactWithEmoji(codepoint: string): void {
    this.triggerLocalReaction(codepoint)
  }

  /**
   * `'hello'` (#157) surfaces immediately. `'attention'` (#158) shakes the camera first and only
   * emits once the shake finishes (`SHAKE_COMPLETE`, `once` not `on` — a single shake per
   * interaction) — shake-then-modal, never simultaneous, per #158's grill.
   */
  private handleInteractionReceived(payload: InteractionReceivedPayload): void {
    if (payload.kind === 'hello') {
      this.game.events.emit(HELLO_RECEIVED_EVENT, payload)
      return
    }

    // Reduced motion: no shake, so the modal (which carries a still highlight) comes straight away.
    if (attentionEffect({ reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches }) === 'highlight') {
      this.game.events.emit(ATTENTION_RECEIVED_EVENT, payload)
      return
    }

    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.SHAKE_COMPLETE, () => {
      this.game.events.emit(ATTENTION_RECEIVED_EVENT, payload)
    })
    this.cameras.main.shake(ATTENTION_SHAKE_DURATION_MS, ATTENTION_SHAKE_INTENSITY)
  }

  /** The error tile's "Try again" button (issue #225): the session lifts the block on the failed zone and the next frame reconnects. */
  private retryPrivateRoomConnection(): void {
    this.avSession.retry()
  }

  update(time: number, delta: number): void {
    const gameOpen = gameSessionState.open
    if (gameOpen || this.gameWasOpen) {
      this.movementController.clear()
      this.autoWalkController.cancel()
      this.clearWalkTargetMarker()
    }
    if (gameOpen !== this.gameWasOpen) {
      // Render off, logic on: `SceneManager.render` gates on `visible` while `update` keeps stepping
      // every active scene, so proximity audio/video and private-room logic carry on while the 82
      // flattened tile layers stop being culled and re-tessellated behind a full-screen overlay.
      this.scene.setVisible(!gameOpen)
    }
    this.gameWasOpen = gameOpen
    const overlayRefresh = nextOverlayRefresh(time, this.overlayRefreshDueAt, gameOpen)
    this.overlayRefreshDueAt = overlayRefresh.dueAt
    const refreshOverlay = overlayRefresh.refresh
    const screenShareOverlayOpen = screenShareOverlayState.expanded
    if (screenShareOverlayOpen && !this.wasScreenShareOverlayExpanded) {
      // Same care as setLocalPresence's busy transition: cancel whatever's already pressed so
      // the avatar doesn't keep sliding for a frame before the block below takes effect.
      this.movementController.clear()
    }
    this.wasScreenShareOverlayExpanded = screenShareOverlayOpen

    const attentionModalOpen = attentionModalState.open
    if (attentionModalOpen && !this.wasAttentionModalOpen) {
      this.movementController.clear()
      this.autoWalkController.cancel()
      this.clearWalkTargetMarker()
    }
    this.wasAttentionModalOpen = attentionModalOpen

    const typing = isTypingTarget(document.activeElement)
    if (typing && !this.wasTyping)
      this.movementController.clear()
    this.wasTyping = typing

    const manualIntent = this.officeInputBlocked()
      ? { direction: null, sprint: false }
      : this.movementController.getIntent()

    let intent = manualIntent
    if (manualIntent.direction) {
      // A manual key always wins over an in-progress auto-walk, "Follow" included (#160 DoD).
      this.autoWalkController.cancel()
      this.clearWalkTargetMarker()
      this.stopFollow()
    }
    else if (this.autoWalkController.active && !this.officeInputBlocked()) {
      intent = this.autoWalkController.getIntent(this.avatar.x, this.avatar.y)
      if (!this.autoWalkController.active) {
        // Arrived this frame.
        this.clearWalkTargetMarker()
      }
    }

    const previousX = this.avatar.x
    const previousY = this.avatar.y
    this.avatar.update(intent, delta / 1000)

    if (this.autoWalkController.active && this.avatar.x === previousX && this.avatar.y === previousY) {
      // A step was blocked by a collider — stop trying rather than animate against it forever.
      // Should be effectively unreachable now that the path itself is computed against the exact
      // same collision check (#92's pathfindingGrid), but kept as a safety net for grid-cell-
      // boundary edge cases; same "not accessible" feedback as a click that was rejected upfront.
      this.autoWalkController.cancel()
      this.clearWalkTargetMarker()
      toastState.show(PATH_UNREACHABLE_MESSAGE)
    }

    this.updateFollow()

    this.avatarView.setPosition(this.avatar.x, this.avatar.y)
    this.avatarNameLabel.setPosition(this.avatar.x, this.avatar.y)
    this.avatarReaction.setPosition(this.avatar.x, this.avatar.y)
    this.avatarReaction.update(this.time.now)

    const animation = getSpriteAnimation(this.localVisualKey(), this.avatar.motionState, this.avatar.direction)
    if (this.avatarView.anims.currentAnim?.key !== animation.key) {
      this.avatarView.anims.play(animation.key)
    }

    this.updatePrivateZoneSpotlight()

    const camera = this.cameras.main
    const centerX = clampedCameraCenter(this.avatar.x, camera.width / camera.zoom, this.mapWidthPx)
    const centerY = clampedCameraCenter(this.avatar.y, camera.height / camera.zoom, this.mapHeightPx)
    camera.centerOn(centerX, centerY)

    this.roomConnection.sendState({
      x: this.avatar.x,
      y: this.avatar.y,
      direction: this.avatar.direction,
      motionState: this.avatar.motionState,
    })

    const localPosition = { x: this.avatar.x, y: this.avatar.y, presence: this.presence }
    const remotePositions = this.remoteAvatarPositions()

    this.avSession.update(localPosition, remotePositions)

    if (refreshOverlay)
      this.refreshCallTiles(time)

    this.updateRemoteAvatarViews(delta / 1000)
    this.updateHoverRing()
    this.updateGameInteraction()
  }

  /**
   * Eases each remote avatar's rendered position toward its latest network-received
   * `avatar.x/y` instead of snapping to it, smoothing the ~50ms-stepped updates into
   * continuous motion (T026).
   */
  /**
   * The spotlight follows the zone under the mouse once it has settled there (issue #337), else the
   * zone the local avatar is in (issue #151); `ZoneSpotlight` only acts on a change. The name shows only
   * for a zone the avatar is not in.
   */
  private updatePrivateZoneSpotlight(): void {
    const own = privateZoneAt(this.privateZones, this.avatar.x, this.avatar.y)
    const hovered = this.zoneHoverDelay.update(this.zoneUnderMouse(), this.time.now)
    const target = spotlightTarget({ hovered, own })
    this.zoneSpotlight.setTarget(target, zoneNameShown({ target, own }))
    this.reportLocalPlace()
  }

  /** Tells the People list where the local avatar is, when that changes (#342). */
  private reportLocalPlace(): void {
    if (!this.placed)
      return
    const place = placeOf(this.privateZones, this.avatar)
    if (samePlace(place, this.reportedPlace))
      return
    this.reportedPlace = place
    this.game.events.emit(LOCAL_PLACE_EVENT, place)
  }

  /** The names of the people whose avatar is showing a speech bubble (end-to-end tests only). */
  private speakingNames(): string[] {
    const remote = [...this.remoteAvatars.values()].filter(entry => entry.nameLabel.speaking).map(entry => entry.displayName)
    return this.avatarNameLabel.speaking ? [this.displayName, ...remote] : remote
  }

  /** Participant names and codepoints currently showing a reaction over their avatar (end-to-end tests only). */
  private activeReactions(): ActiveReaction[] {
    const active: ActiveReaction[] = []
    if (this.avatarReaction.activeCodepoint) {
      active.push({ name: this.displayName, codepoint: this.avatarReaction.activeCodepoint })
    }
    for (const entry of this.remoteAvatars.values()) {
      if (entry.reaction.activeCodepoint) {
        active.push({ name: entry.displayName, codepoint: entry.reaction.activeCodepoint })
      }
    }
    return active
  }

  private triggerLocalReaction(codepoint: string): void {
    if (this.presence === 'busy' || !this.reactionCooldown.tryAcquire('local')) {
      return
    }
    this.avatarReaction.show(codepoint, this.time.now)
    this.roomConnection.sendReaction(codepoint)
  }

  private handleReactionReceived(payload: ReactionReceivedPayload): void {
    const entry = this.remoteAvatars.get(payload.fromSessionId)
    if (!entry) {
      return
    }
    entry.reaction.show(payload.codepoint, this.time.now)
  }

  /** Where on the page the centre of the zone with this label is (end-to-end tests only: a canvas has nothing to find it by). */
  private zonePagePoint(label: string): { x: number, y: number } | undefined {
    const zone = this.privateZones.find(candidate => candidate.label === label)
    if (!zone)
      return undefined
    const camera = this.cameras.main
    const gameX = (zone.x + zone.width / 2 - camera.worldView.x) * camera.zoom
    const gameY = (zone.y + zone.height / 2 - camera.worldView.y) * camera.zoom
    const { canvasBounds, displayScale } = this.scale
    return { x: canvasBounds.x + gameX / displayScale.x, y: canvasBounds.y + gameY / displayScale.y }
  }

  /** The zone under the mouse, unless an avatar or a game table has the hover, or the office takes no input. */
  private zoneUnderMouse(): PrivateZone | null {
    if (!this.pointerOverCanvas || this.officeInputBlocked() || this.hoveredTarget || this.hoveredGameTable())
      return null
    const pointer = this.input.activePointer
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
    return privateZoneAt(this.privateZones, point.x, point.y)
  }

  private readonly handlePointerOverCanvas = (): void => {
    this.pointerOverCanvas = true
  }

  private readonly handlePointerLeftCanvas = (): void => {
    this.pointerOverCanvas = false
  }

  private updateRemoteAvatarViews(deltaSeconds: number): void {
    const factor = 1 - Math.exp(-deltaSeconds / REMOTE_AVATAR_SMOOTHING_TAU_SECONDS)

    for (const entry of this.remoteAvatars.values()) {
      entry.renderX += (entry.avatar.x - entry.renderX) * factor
      entry.renderY += (entry.avatar.y - entry.renderY) * factor
      entry.view.setPosition(entry.renderX, entry.renderY)
      entry.nameLabel.setPosition(entry.renderX, entry.renderY)
      entry.reaction.setPosition(entry.renderX, entry.renderY)
      entry.reaction.update(this.time.now)
    }
  }

  private remoteAvatarPositions(): ReadonlyMap<string, AvatarPosition> {
    const positions = new Map<string, AvatarPosition>()
    for (const [sessionId, entry] of this.remoteAvatars) {
      positions.set(sessionId, { x: entry.avatar.x, y: entry.avatar.y, presence: entry.presence })
    }
    return positions
  }

  /**
   * Redraws the call strip and the screen-share grid (T015/T016, #99, #100). Which tiles show is
   * `CallTiles`' call; this only says where the person is (the office, a private room, or a private
   * room that failed to connect), hands over what the scene knows, and writes the result.
   */
  private refreshCallTiles(now: number): void {
    const { privateRoom, connectError, nearbySessionIds, officeRoom, zoneOccupantSessionIds, mediaConnecting } = this.avSession
    let situation: CallSituation
    if (privateRoom)
      situation = { kind: 'private', room: snapshotRoom(privateRoom), occupants: zoneOccupantSessionIds }
    else if (connectError)
      situation = { kind: 'error', occupants: zoneOccupantSessionIds, retrying: connectError.retrying }
    else
      situation = { kind: 'office', room: snapshotRoom(officeRoom), nearby: nearbySessionIds }

    const { strip, grid } = this.callTiles.compute({
      situation,
      localBusy: this.presence === 'busy',
      localSessionId: this.roomConnection.sessionId ?? 'local',
      localName: this.displayName,
      mediaConnecting,
      people: this.callPeople(),
      now,
    })
    videoOverlayState.set(strip)
    screenShareGridState.set(grid)
  }

  /** Everyone else on the map, with the distance the strip sorts them by (Euclidean, in map pixels). */
  private callPeople(): ReadonlyMap<string, CallPerson> {
    const people = new Map<string, CallPerson>()
    for (const [sessionId, entry] of this.remoteAvatars) {
      people.set(sessionId, {
        displayName: entry.displayName,
        presence: entry.presence,
        distance: Math.hypot(entry.avatar.x - this.avatar.x, entry.avatar.y - this.avatar.y),
      })
    }
    return people
  }

  private spawnRemoteAvatar(sessionId: string, state: AvatarState): void {
    const avatar = new Avatar(state.x, state.y, state.spriteType, this.mapWidthPx, this.mapHeightPx)
    avatar.direction = state.direction
    avatar.motionState = state.motionState

    const view = this.add.sprite(avatar.x, avatar.y, avatarTextureKey(avatar.spriteType, 'idle'))
    view.anims.play(getSpriteAnimation(avatar.spriteType, avatar.motionState, avatar.direction).key)
    this.makeAvatarHoverable(view, sessionId)
    const nameLabel = new AvatarNameLabel(this, avatar.x, avatar.y, state.displayName)
    nameLabel.setPresence(state.presence)
    nameLabel.setSpeaking(state.speaking ?? false)
    const reaction = new AvatarReaction(this, avatar.x, avatar.y)

    this.remoteAvatars.set(sessionId, { avatar, view, nameLabel, reaction, presence: state.presence, displayName: state.displayName, renderX: avatar.x, renderY: avatar.y, hasCustomAppearance: false })

    // Fire-and-forget: starts out looking like a plain spriteType avatar (above) and swaps to
    // the composed appearance once ready, rather than blocking the avatar's first appearance on
    // it. `characterSelection` is only ever set at join (issue #171's deliberate scope), so this
    // only needs to run once here, never from updateRemoteAvatar.
    if (state.characterSelection) {
      void this.applyRemoteCharacterAppearance(sessionId, state.characterSelection)
    }
  }

  /**
   * Composes a remote player's Character Creator selection (issue #171) and swaps their sprite
   * over to it — the same engine (#167) the local player's own creator uses, just fed a
   * selection that arrived over the network instead of the local guest profile. Re-checks
   * `remoteAvatars` after every await: the player may have already left by the time composition
   * finishes, and every check below bails out rather than registering orphaned textures.
   */
  private async applyRemoteCharacterAppearance(sessionId: string, selection: CharacterSelection): Promise<void> {
    if (!isValidCharacterSelection(selection, this.characterManifest)) {
      return
    }

    const sheets = await composeCharacterSheets(selection)
    if (!this.remoteAvatars.has(sessionId)) {
      return
    }

    const [idleImage, walkImage] = await Promise.all([loadImageElement(sheets.idle), loadImageElement(sheets.walk)])
    const entry = this.remoteAvatars.get(sessionId)
    if (!entry) {
      return
    }

    this.textures.addSpriteSheet(remoteAvatarTextureKey(sessionId, 'idle'), idleImage, AVATAR_FRAME_SIZE)
    this.textures.addSpriteSheet(remoteAvatarTextureKey(sessionId, 'walk'), walkImage, AVATAR_FRAME_SIZE)

    for (const motionState of Object.keys(MOTION_STATE_ANIMATIONS) as AvatarMotionState[]) {
      const { textureSegment, frameRate } = MOTION_STATE_ANIMATIONS[motionState]
      const textureKey = remoteAvatarTextureKey(sessionId, textureSegment)
      for (const direction of Object.keys(AVATAR_FRAME_RANGES) as AvatarDirection[]) {
        this.anims.create({
          key: remoteCustomAnimationKey(sessionId, motionState, direction),
          frames: this.anims.generateFrameNumbers(textureKey, AVATAR_FRAME_RANGES[direction]),
          frameRate,
          repeat: -1,
        })
      }
    }

    entry.hasCustomAppearance = true
    entry.view.anims.play(remoteCustomAnimationKey(sessionId, entry.avatar.motionState, entry.avatar.direction))
  }

  private updateRemoteAvatar(sessionId: string, state: AvatarState): void {
    const entry = this.remoteAvatars.get(sessionId)
    if (!entry) {
      this.spawnRemoteAvatar(sessionId, state)
      return
    }

    // Only the interpolation target (avatar.x/y) moves here — the rendered `view` position is
    // eased toward it every frame in `updateRemoteAvatarViews`, not snapped to it here.
    entry.avatar.x = state.x
    entry.avatar.y = state.y
    entry.avatar.direction = state.direction
    entry.avatar.motionState = state.motionState
    entry.presence = state.presence
    entry.nameLabel.setPresence(state.presence)
    entry.nameLabel.setSpeaking(state.speaking ?? false)

    const animationKey = entry.hasCustomAppearance
      ? remoteCustomAnimationKey(sessionId, state.motionState, state.direction)
      : getSpriteAnimation(state.spriteType, state.motionState, state.direction).key
    if (entry.view.anims.currentAnim?.key !== animationKey) {
      entry.view.anims.play(animationKey)
    }
  }

  private removeRemoteAvatar(sessionId: string): void {
    const entry = this.remoteAvatars.get(sessionId)
    entry?.view.destroy()
    entry?.nameLabel.destroy()
    entry?.reaction.destroy()
    if (entry?.hasCustomAppearance) {
      for (const motionState of Object.keys(MOTION_STATE_ANIMATIONS) as AvatarMotionState[]) {
        for (const direction of Object.keys(AVATAR_FRAME_RANGES) as AvatarDirection[]) {
          this.anims.remove(remoteCustomAnimationKey(sessionId, motionState, direction))
        }
      }
      this.textures.remove(remoteAvatarTextureKey(sessionId, 'idle'))
      this.textures.remove(remoteAvatarTextureKey(sessionId, 'walk'))
    }
    this.remoteAvatars.delete(sessionId)
    if (this.hoveredTarget === sessionId) {
      this.hoveredTarget = undefined
    }
    if (this.followController.targetSessionId === sessionId) {
      this.stopFollow()
    }
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (gameSessionState.open || screenShareOverlayState.expanded || attentionModalState.open || isTypingTarget(event.target))
      return
    if (event.code === 'KeyX') {
      if (!event.repeat && this.presence !== 'busy') {
        const table = selectGameTable(this.gameTables, this.avatar.x, this.avatar.y, this.hoveredGameTable()?.id)
        if (table)
          this.openGameTable(table)
      }
      return
    }
    if (event.code === 'KeyB') {
      if (!event.repeat) {
        void this.toggleBusyPresence()
      }
      return
    }

    const reactionSlot = reactionSlotFromKeyEvent(event)
    if (reactionSlot !== undefined) {
      if (this.officeInputBlocked() || isTypingTarget(event.target)) {
        return
      }
      const codepoint = emojiFavoritesState.getSlot(reactionSlot)
      if (codepoint) {
        this.triggerLocalReaction(codepoint)
      }
      return
    }

    if (SPRINT_KEYS.has(event.code)) {
      this.movementController.pressSprint()
      return
    }
    const direction = KEY_TO_DIRECTION[event.code]
    if (direction) {
      this.movementController.press(direction)
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (SPRINT_KEYS.has(event.code)) {
      this.movementController.releaseSprint()
      return
    }
    const direction = KEY_TO_DIRECTION[event.code]
    if (direction) {
      this.movementController.release(direction)
    }
  }

  private handleBlur(): void {
    this.movementController.clear()
  }

  /**
   * Scroll-wheel zoom (#89): scales `targetZoom` by an exponential factor of the wheel's deltaY,
   * so each physical scroll gesture reads as the same proportional zoom change regardless of the
   * current zoom level, then tweens the camera toward the clamped result. Always anchored on the
   * avatar rather than the cursor: `update()`'s `camera.centerOn` call already re-centers on it
   * every frame at any zoom, so no separate anchor math is needed here.
   */
  private handleWheel(_pointer: Phaser.Input.Pointer, _currentlyOver: Phaser.GameObjects.GameObject[], _deltaX: number, deltaY: number): void {
    if (this.officeInputBlocked())
      return
    const factor = Math.exp(-deltaY * WHEEL_ZOOM_SENSITIVITY)
    this.targetZoom = clampZoom(this.targetZoom * factor, this.minZoom, MAX_ZOOM)
    this.cameras.main.zoomTo(this.targetZoom, ZOOM_TWEEN_DURATION_MS)
  }

  /**
   * The zoom at which the whole map fits the viewport (#89) — the floor for scroll-wheel zoom-
   * out, so the user can never zoom out further than "see everything." Clamped to never exceed
   * `DEFAULT_ZOOM`: on a viewport large enough relative to a small map, fitting the whole map
   * would otherwise require zooming *in* past the default, which would put the default (kept as
   * the always-valid starting point) outside the allowed `[minZoom, MAX_ZOOM]` range.
   */
  private resolveMinZoom(viewportWidth: number, viewportHeight: number): number {
    return Math.min(fitToMapZoom(viewportWidth, viewportHeight, this.mapWidthPx, this.mapHeightPx), DEFAULT_ZOOM)
  }

  /**
   * Browser window resize (#89): recomputes `minZoom` for the new viewport. If the camera was
   * sitting exactly at the previous fit-to-map minimum, re-snaps to the new one so the whole map
   * stays visible and centered; otherwise the user's chosen zoom is left alone, only reclamped
   * back into range in case the new minimum now exceeds it.
   */
  private handleResize(): void {
    const camera = this.cameras.main
    const wasAtMinZoom = this.targetZoom === this.minZoom
    this.minZoom = this.resolveMinZoom(camera.width, camera.height)
    this.targetZoom = wasAtMinZoom ? this.minZoom : clampZoom(this.targetZoom, this.minZoom, MAX_ZOOM)
    camera.setZoom(this.targetZoom)
  }

  /**
   * Double-click-to-walk (FR click-to-move): a double-click landing within the map's pixel
   * bounds routes the avatar there around any obstacles in the way (#92's pathfindingGrid) —
   * outside those bounds (the letterboxed margin shown when the viewport shows more than the
   * map, e.g. at the minimum zoom), or on an in-bounds point with no open route to it at all
   * (walled off), shows the same "not accessible" feedback instead. No presence check here:
   * `BusyOverlay`'s full-screen, pointer-events:auto div already intercepts the click before it
   * reaches this canvas.
   *
   * A single (non-double) click reuses `hoveredTarget` — already tracked continuously by
   * `makeAvatarHoverable`'s `pointerover`/`pointerout` — rather than a separate per-sprite click
   * listener: the pointer is necessarily over the avatar at click time, so this is equivalent
   * and avoids the two-listeners-for-one-click ordering questions a sprite-level handler would
   * raise. Opens the avatar profile panel (issue #127) when the click landed on an avatar,
   * closes it otherwise (single click elsewhere on the map = "click outside" the panel). A
   * double-click still walks there regardless — including on an avatar, deliberately not an
   * exception (#127's grill): the first click of that pair still opens/updates the panel (this
   * runs before the `isDoubleClick` check returns early below), the second one just also walks.
   */
  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.officeInputBlocked() || !pointer.leftButtonDown())
      return
    const hovered = this.hoveredGameTable()
    if (hovered && selectGameTable([hovered], this.avatar.x, this.avatar.y)) {
      this.openGameTable(hovered)
      return
    }

    if (this.presence === 'busy')
      return
    const isDoubleClick = this.doubleClickDetector.registerClick({ x: pointer.x, y: pointer.y }, this.time.now)
    if (!isDoubleClick) {
      if (this.hoveredTarget) {
        avatarProfileState.open(this.hoveredTarget)
      }
      else {
        avatarProfileState.close()
      }
      return
    }

    const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
    if (worldPoint.x < 0 || worldPoint.x > this.mapWidthPx || worldPoint.y < 0 || worldPoint.y > this.mapHeightPx) {
      this.showUnreachableTargetFeedback(worldPoint)
      return
    }

    this.walkTo(worldPoint.x, worldPoint.y)
  }

  /**
   * Shared by click-to-move (`handlePointerDown`), the "Go to" profile-panel button (#159), and
   * "Follow" (#160) — pathfinds from the current position to `(x, y)` and starts the walk, or
   * shows the same "unreachable" feedback either way if there's no route.
   *
   * `showGroundMarker` is `false` only for "Follow"'s own repeated recalculations — a pink dot
   * re-appearing on the ground every time the route retargets (several times a second while the
   * followed avatar moves) read as visual clutter rather than useful feedback, unlike a single
   * deliberate "Go to"/click-to-move target. The "unreachable" toast still fires either way
   * (still useful information), just without the red ground flash.
   */
  private walkTo(x: number, y: number, showGroundMarker = true): void {
    const path = findPath(this.pathfindingGrid, this.colliders, feetHitbox, { x: this.avatar.x, y: this.avatar.y }, { x, y })
    if (!path) {
      if (showGroundMarker) {
        this.showUnreachableTargetFeedback({ x, y })
      }
      else {
        toastState.show(PATH_UNREACHABLE_MESSAGE)
      }
      return
    }

    this.autoWalkController.setPath(path)
    if (showGroundMarker) {
      this.showWalkTargetMarker({ x, y })
    }
    else {
      this.clearWalkTargetMarker()
    }
  }

  /**
   * "Go to" (issue #159) — walks to wherever `sessionId`'s avatar currently is, as a one-time
   * snapshot: if they move after this is called, the walk does not retarget (that's "Follow",
   * `toggleFollowAvatar` below, #160). A no-op if the session isn't a known remote avatar
   * (already left, or a stale panel reference).
   *
   * Stops `GO_TO_STOP_DISTANCE_PX` short of their exact position — along the straight line from
   * the local avatar's current spot, not their exact tile — so the two avatars don't end up
   * stacked on top of each other. Already within that distance: a no-op, nothing to walk toward.
   */
  walkToAvatar(sessionId: string): void {
    if (this.officeInputBlocked())
      return
    const target = this.remoteAvatars.get(sessionId)
    if (!target) {
      return
    }

    const point = resolveApproachPoint({ x: this.avatar.x, y: this.avatar.y }, { x: target.avatar.x, y: target.avatar.y }, GO_TO_STOP_DISTANCE_PX)
    if (!point) {
      return
    }
    this.walkTo(point.x, point.y)
  }

  /**
   * "Follow"/"Stop following" (issue #160) — starting a follow on someone new replaces whatever
   * was previously followed (only one active at a time, per the issue's grill), including calling
   * this again on the exact same sessionId, which toggles it off (mirrors the panel button's
   * "Follow" → "Stop following" label flip).
   */
  toggleFollowAvatar(sessionId: string): void {
    if (this.followController.targetSessionId === sessionId) {
      this.stopFollow()
      return
    }
    this.startFollow(sessionId)
  }

  private startFollow(sessionId: string): void {
    if (this.officeInputBlocked())
      return
    this.followController.start(sessionId)
    followState.start(sessionId)
    // Route toward the target's current position immediately, rather than waiting for it to
    // move past FOLLOW_RETARGET_THRESHOLD_PX first.
    this.recalculateFollowRoute()
  }

  private stopFollow(): void {
    if (!this.followController.active) {
      return
    }
    this.followController.stop()
    followState.stop()
    this.autoWalkController.cancel()
    this.clearWalkTargetMarker()
  }

  /**
   * Called every frame: re-walks toward the followed avatar's current position once it's moved
   * past `FOLLOW_RETARGET_THRESHOLD_PX` since the last recalculation (not every frame — see the
   * constant's comment) and auto-cancels if the target has left the room (#160 DoD).
   */
  private updateFollow(): void {
    if (this.officeInputBlocked())
      return
    if (!this.followController.active) {
      return
    }
    const sessionId = this.followController.targetSessionId
    const target = sessionId ? this.remoteAvatars.get(sessionId) : undefined
    if (!target) {
      this.stopFollow()
      return
    }

    const targetPosition = { x: target.avatar.x, y: target.avatar.y }
    if (this.followController.shouldRecalculate(targetPosition, FOLLOW_RETARGET_THRESHOLD_PX)) {
      this.recalculateFollowRoute()
    }
  }

  /**
   * Aims at a point `FOLLOW_STANDOFF_DISTANCE_PX` from the followed avatar's current position
   * (not the exact tile, so the two avatars never stack) and records that position as the new
   * recalculation baseline, regardless of whether a route was actually walked — an already-close-
   * enough target (`resolveApproachPoint` returning `null`) still counts as "recalculated", or
   * the very next frame would immediately trigger another recalculation for the same position.
   */
  private recalculateFollowRoute(): void {
    const sessionId = this.followController.targetSessionId
    const target = sessionId ? this.remoteAvatars.get(sessionId) : undefined
    if (!target) {
      return
    }

    const targetPosition = { x: target.avatar.x, y: target.avatar.y }
    this.followController.recalculated(targetPosition)

    const point = resolveApproachPoint({ x: this.avatar.x, y: this.avatar.y }, targetPosition, FOLLOW_STANDOFF_DISTANCE_PX)
    if (!point) {
      // Already close enough — don't keep chasing the exact tile.
      this.autoWalkController.cancel()
      this.clearWalkTargetMarker()
      return
    }
    this.walkTo(point.x, point.y, false)
  }

  private showWalkTargetMarker(point: { x: number, y: number }): void {
    this.clearWalkTargetMarker()
    this.walkTargetMarker = this.add.circle(point.x, point.y, TARGET_MARKER_RADIUS_PX, WALK_TARGET_MARKER_COLOR, 0.9)
      .setStrokeStyle(2, WALK_TARGET_MARKER_COLOR)
  }

  private clearWalkTargetMarker(): void {
    this.walkTargetMarker?.destroy()
    this.walkTargetMarker = undefined
  }

  /** Off-map click, or an in-bounds one with no open route to it (#92) — same red flash + toast either way. */
  private showUnreachableTargetFeedback(point: { x: number, y: number }): void {
    const marker = this.add.circle(point.x, point.y, TARGET_MARKER_RADIUS_PX, INVALID_TARGET_MARKER_COLOR, 0.9)
    this.time.delayedCall(INVALID_TARGET_MARKER_DURATION_MS, () => marker.destroy())
    toastState.show(PATH_UNREACHABLE_MESSAGE)
  }

  /**
   * Cosmetic only, no click behavior attached — `pointerover`/`pointerout` are separate event
   * types from `pointerdown`, so this doesn't affect click-to-move's hit-testing at all. The
   * circular hit area is centered on the character's visual center (in frame-space, independent
   * of the sprite's origin), matching where the visual ring is drawn.
   */
  private makeAvatarHoverable(view: Phaser.GameObjects.Sprite, target: HoverTarget): void {
    const hitArea = new Phaser.Geom.Circle(
      AVATAR_FRAME_SIZE.frameWidth / 2,
      AVATAR_FRAME_SIZE.frameHeight / 2 + AVATAR_VISUAL_CENTER_OFFSET_Y,
      AVATAR_HOVER_RADIUS_PX,
    )
    view.setInteractive(hitArea, Phaser.Geom.Circle.Contains)
    view.on('pointerover', () => {
      this.hoveredTarget = target
    })
    view.on('pointerout', () => {
      if (this.hoveredTarget === target) {
        this.hoveredTarget = undefined
      }
    })
  }

  /** Follows the hovered avatar (local or remote) each frame, since it may be walking. */
  private updateHoverRing(): void {
    const remotePositions = new Map(
      [...this.remoteAvatars].map(([sessionId, entry]) => [sessionId, { x: entry.renderX, y: entry.renderY }] as const),
    )
    const position = resolveHoverTargetPosition(this.hoveredTarget, { x: this.avatar.x, y: this.avatar.y }, remotePositions)

    if (!position) {
      this.hoverRing?.destroy()
      this.hoverRing = undefined
      return
    }

    const centerY = position.y + AVATAR_VISUAL_CENTER_OFFSET_Y

    if (!this.hoverRing) {
      this.hoverRing = this.add.circle(position.x, centerY, AVATAR_HOVER_RADIUS_PX, HOVER_RING_COLOR, HOVER_RING_FILL_ALPHA)
        .setStrokeStyle(HOVER_RING_STROKE_WIDTH, HOVER_RING_COLOR)
    }
    this.hoverRing.setPosition(position.x, centerY)
  }
}
