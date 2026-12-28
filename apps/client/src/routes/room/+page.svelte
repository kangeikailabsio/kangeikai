<script lang='ts'>
  import type { AccountUser } from '$lib/account/account-profile'
  import type { DeviceKind } from '$lib/av/devices/device-choice-store'
  import type { MediaFailureKind } from '$lib/av/devices/device-error'
  import type { MediaIntent } from '$lib/av/devices/media-intent'
  import type { MediaControls } from '$lib/av/media-controls'
  import type { ScreenShareQualityTier } from '$lib/av/screen-share-quality'
  import type { Profile } from '$lib/entry/profile-schema'
  import type { ConnectionState, InteractionReceivedPayload, RoomConnection } from '$lib/network/room-connection'
  import type { Place } from '$lib/people/place'
  import type { AvatarPresence, PrivateZone } from '@kangeikai/shared'
  import { goto } from '$app/navigation'
  import { AccountApiError, createAccountApi, describeAccountError } from '$lib/account/account-api'
  import { profileFieldsFromUser, profileUpdateBody } from '$lib/account/account-profile'
  import { AUTH_URL, authClient } from '$lib/auth/auth-client'
  import { SIGN_IN_PATH } from '$lib/auth/auth-routes'
  import AvatarVideoOverlay from '$lib/av/avatar-video-overlay.svelte'
  import BusyBanner from '$lib/av/busy-banner.svelte'
  import BusyOverlay from '$lib/av/busy-overlay.svelte'
  import ConnectionQualityIndicator from '$lib/av/connection-quality-indicator.svelte'
  import { DeviceChoiceStore } from '$lib/av/devices/device-choice-store'
  import { isAudioOutputSupported } from '$lib/av/devices/device-list'
  import { chooseDevice } from '$lib/av/devices/device-menu-model'
  import DeviceSplitButton from '$lib/av/devices/device-split-button.svelte'
  import { screenShareOverlayState } from '$lib/av/screen-share-overlay-state.svelte'
  import ScreenShareOverlay from '$lib/av/screen-share-overlay.svelte'
  import ScreenShareQualityPopover from '$lib/av/screen-share-quality-popover.svelte'
  import { ScreenShareQualityStore } from '$lib/av/screen-share-quality-store'
  import { composeCharacterSheets } from '$lib/character/compose-character'
  import { chatState } from '$lib/chat/chat-state.svelte'
  import EntryForm from '$lib/entry/entry-form.svelte'
  import FpsDisplay from '$lib/game/fps-display.svelte'
  import { gameSessionState } from '$lib/game/games/game-session-state.svelte'
  import PoolKickModal from '$lib/game/games/pool-kick-modal.svelte'
  import PoolOverlay from '$lib/game/games/pool-overlay.svelte'
  import { ATTENTION_RECEIVED_EVENT, CONNECTION_QUALITY_CHANGED_EVENT, HELLO_RECEIVED_EVENT, LOCAL_PLACE_EVENT, LOCAL_PRESENCE_EVENT, MEDIA_CONTROLS_READY_EVENT, OfficeScene, ROOM_CONNECTION_READY_EVENT, ROOM_JOIN_FAILED_EVENT, ROOM_JOINED_EVENT, SCREEN_SHARE_ENDED_EVENT, ZONES_READY_EVENT } from '$lib/game/scenes/office-scene'
  import ConnectionStatusBanner from '$lib/network/connection-status-banner.svelte'
  import AvatarProfilePanel from '$lib/people/avatar-profile-panel.svelte'
  import { avatarProfileState } from '$lib/people/avatar-profile-state.svelte'
  import FollowIndicator from '$lib/people/follow-indicator.svelte'
  import { followState } from '$lib/people/follow-state.svelte'
  import MembersSidebar from '$lib/people/members-sidebar.svelte'
  import { rosterState } from '$lib/people/roster-state.svelte'
  import EmojiPickerDialog from '$lib/reactions/emoji-picker-dialog.svelte'
  import EmojiReactionControl from '$lib/reactions/emoji-reaction-control.svelte'
  import { reactionUiState } from '$lib/reactions/reaction-ui-state.svelte'
  import { attentionModalState } from '$lib/ui/attention-modal-state.svelte'
  import AttentionModal from '$lib/ui/attention-modal.svelte'
  import { isDesktopNow } from '$lib/ui/desktop-only'
  import DesktopOnlyNotice from '$lib/ui/desktop-only-notice.svelte'
  import { greetingText } from '$lib/ui/greeting'
  import { greetingState } from '$lib/ui/greeting-state.svelte'
  import Greeting from '$lib/ui/greeting.svelte'
  import { helloToastState } from '$lib/ui/hello-toast-state.svelte'
  import HelloToast from '$lib/ui/hello-toast.svelte'
  import { playNotificationSound } from '$lib/ui/notification-sound'
  import PixelIcon from '$lib/ui/pixel-icon.svelte'
  import { roomTitle } from '$lib/ui/room-title'
  import Spinner from '$lib/ui/spinner.svelte'
  import { toastState } from '$lib/ui/toast-state.svelte'
  import Toast from '$lib/ui/toast.svelte'
  import { ConnectionQuality } from 'livekit-client'
  import Phaser from 'phaser'
  import { onDestroy, onMount } from 'svelte'

  let gameContainer: HTMLDivElement | undefined = $state()
  // $state so FpsDisplay (issue #130), passed this by reference, re-renders correctly if it
  // ever changes while mounted — not just relying on the {#if activeProfile && !connecting} block
  // remounting at exactly the right time.
  let game: Phaser.Game | undefined = $state()

  const accountApi = createAccountApi(AUTH_URL)
  const screenShareQualityStore = new ScreenShareQualityStore()
  const deviceChoiceStore = new DeviceChoiceStore()
  // Where sound plays can only be chosen in some browsers (issue #299).
  const audioOutputSupported = isAudioOutputSupported()

  // The signed-in account's name and avatar, which pre-fill the entry form (issue #232). `checking`
  // until the session is known; `unreachable` when the server could not be asked at all.
  let accountProfile: Profile | undefined = $state()
  let sessionState: 'checking' | 'ready' | 'unreachable' = $state('checking')
  // The profile the game was started with — set once entry is confirmed.
  let activeProfile: Profile | undefined = $state()
  // True from the moment the game is constructed until the Colyseus join actually succeeds —
  // keeps EntryForm mounted (pending) instead of revealing the map, so it never flashes
  // visible right before a possible access-code rejection (ROOM_JOIN_FAILED_EVENT).
  let connecting = $state(false)
  let joinError: string | undefined = $state()
  let mediaControls: MediaControls | undefined = $state()
  let micEnabled = $state(false)
  let cameraEnabled = $state(false)
  let shareEnabled = $state(false)
  let micUnavailable = $state(false)
  let cameraUnavailable = $state(false)
  // Why they are unavailable. Kept as state next to the flags because the same `MediaControls` is
  // announced again after every room switch (issue #264): the reference does not change, so the
  // template would not notice a new reason read from it.
  let micFailure: MediaFailureKind | undefined = $state()
  let cameraFailure: MediaFailureKind | undefined = $state()
  let shareUnsupported = $state(false)
  // True only from the moment the quality popover is confirmed until setScreenShareEnabled(true)
  // resolves/rejects — guards against re-clicking "Share screen" while the native picker from a
  // previous, still-pending attempt is open (issue #115's grill).
  let shareCapturing = $state(false)
  // Pre-fills the quality popover with the last-saved choice (issue #111's grill, extended for
  // "share audio too" by #113).
  const savedScreenShareSettings = screenShareQualityStore.load()
  let screenShareQualityChoice: ScreenShareQualityTier = $state(savedScreenShareSettings.tier)
  let screenShareAudioChoice = $state(savedScreenShareSettings.shareAudio)
  let screenSharePopoverOpen = $state(false)

  $effect(() => {
    screenShareOverlayState.setPopoverOpen(screenSharePopoverOpen)
    return () => {
      screenShareOverlayState.setPopoverOpen(false)
    }
  })
  let localPresence: AvatarPresence = $state('available')
  let unwireRoster: (() => void) | undefined
  let unwireChat: (() => void) | undefined
  // Drives ConnectionStatusBanner — 'connecting' covers the SDK's own automatic reconnect
  // retries (RoomConnection's `onDrop`), 'disconnected' means those retries gave up and the
  // server has genuinely removed the session (issue #146: previously silent, so a dropped
  // person kept looking present to themselves with no indication anything was wrong).
  let connectionState: ConnectionState = $state('connecting')
  /** Height of the video strip, so the notices sit right below it (0 when nobody is on video). */
  let stripHeight = $state(0)
  const noticesTop = $derived(16 + (stripHeight > 0 ? stripHeight + 12 : 0))
  let unwireConnectionStatus: (() => void) | undefined
  // Drives ConnectionQualityIndicator (issue #132) — updated by CONNECTION_QUALITY_CHANGED_EVENT,
  // fired from whichever LiveKit room MediaControls currently points at (office, or a private
  // room while one is connected), including once immediately on every room switch.
  let connectionQuality: ConnectionQuality = $state(ConnectionQuality.Unknown)

  /**
   * Better-auth's client types do not know the extra `user` columns (`spriteType`,
   * `characterSelection`), so they are read through `AccountUser`. Composing the sheets can fail
   * (a piece that no longer exists); the form then simply generates a fresh avatar.
   */
  async function loadAccountProfile(): Promise<void> {
    sessionState = 'checking'
    try {
      const { data, error } = await authClient.getSession()
      if (error) {
        sessionState = 'unreachable'
        return
      }
      if (!data) {
        await goto(SIGN_IN_PATH, { replaceState: true })
        return
      }

      const fields = profileFieldsFromUser(data.user as AccountUser)
      const character = fields.selection
        ? await composeCharacterSheets(fields.selection).then(sheets => ({ selection: fields.selection!, sheets }), () => undefined)
        : undefined
      accountProfile = { displayName: fields.displayName, avatarType: fields.avatarType, character }
      sessionState = 'ready'
    }
    catch {
      sessionState = 'unreachable'
    }
  }

  // The office is for a computer (#316): on a phone or a narrow window nothing is loaded, not even
  // the session check, and a notice stands in. Widening the window brings the office in; once it is
  // in, resizing never takes it away.
  let desktop = $state(isDesktopNow())

  function handleResize(): void {
    if (!desktop && isDesktopNow()) {
      desktop = true
      void loadAccountProfile()
    }
  }

  onMount(() => {
    if (desktop)
      void loadAccountProfile()
  })

  async function signOut(): Promise<void> {
    const { error } = await authClient.signOut()
    if (error) {
      joinError = 'Couldn\'t sign out. Try again.'
      return
    }
    await goto(SIGN_IN_PATH)
  }

  /**
   * Saves the confirmed profile to the account, gets a join ticket, and only then mounts the game
   * (FR-009) — see `EntryForm` below. The form stays up (pending) during the two requests.
   */
  async function handleEntryConfirm(profile: Profile, media: MediaIntent): Promise<void> {
    joinError = undefined
    connecting = true

    let ticket: string
    try {
      await accountApi.saveProfile(profileUpdateBody(profile))
      ticket = await accountApi.fetchSessionTicket()
    }
    catch (error) {
      connecting = false
      if (error instanceof AccountApiError && error.kind === 'unauthorized')
        await goto(SIGN_IN_PATH)
      else
        joinError = describeAccountError(error)
      return
    }

    accountProfile = profile
    activeProfile = profile

    game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: gameContainer,
      width: window.innerWidth,
      height: window.innerHeight,
      // Nearest-neighbor texture filtering, so the 32px-tile art stays crisp at any of the
      // camera's zoom levels (office-scene.ts's DEFAULT_ZOOM/MAX_ZOOM) instead of blurring like
      // photo content would.
      pixelArt: true,
      scale: {
        // Keeps the canvas (and, via CameraManager.onResize, the main camera) in sync with
        // gameContainer's size on every browser window resize (FR-006 Edge Case / T026).
        mode: Phaser.Scale.RESIZE,
      },
      scene: [],
    })

    game.scene.add('office', OfficeScene, true, {
      displayName: profile.displayName,
      spriteType: profile.avatarType,
      ticket,
      customAvatarSheets: profile.character?.sheets,
      initialMedia: media,
    })

    rosterState.reset()
    // A new join starts an empty history; an automatic reconnection (onDrop/onReconnect) keeps it.
    chatState.reset()
    rosterState.setLocalName(profile.displayName)
    rosterState.setLocalSpriteType(profile.avatarType)
    rosterState.setLocalCharacterSelection(profile.character?.selection)
    avatarProfileState.close()
    followState.stop()
    helloToastState.dismiss()
    greetingState.dismiss()
    attentionModalState.dismiss()
    game.events.on(ROOM_CONNECTION_READY_EVENT, (roomConnection: RoomConnection) => {
      unwireRoster = rosterState.connect(roomConnection)
      unwireChat = chatState.connect(roomConnection)
      unwireConnectionStatus = roomConnection.onConnectionStateChange((state) => {
        connectionState = state
      })
    })

    // OfficeScene creates MediaControls only once its own LiveKit room connection resolves
    // (spec 003 FR-008's same gating, reused for media) — see office-scene.ts.
    game.events.on(MEDIA_CONTROLS_READY_EVENT, (controls: MediaControls) => {
      mediaControls = controls
      micEnabled = controls.microphoneEnabled
      cameraEnabled = controls.cameraEnabled
      shareEnabled = controls.screenShareEnabled
      micUnavailable = controls.microphoneUnavailable
      cameraUnavailable = controls.cameraUnavailable
      micFailure = controls.microphoneFailure
      cameraFailure = controls.cameraFailure
      shareUnsupported = controls.screenShareUnsupported
    })

    game.events.on(CONNECTION_QUALITY_CHANGED_EVENT, (quality: ConnectionQuality) => {
      connectionQuality = quality
    })

    // Fires both for our own "Share screen" toggle and for the browser's native "Stop
    // sharing" control — either way the track is gone, so the button always reflects it.
    game.events.on(SCREEN_SHARE_ENDED_EVENT, () => {
      shareEnabled = false
    })

    game.events.on(LOCAL_PRESENCE_EVENT, (presence: AvatarPresence) => {
      localPresence = presence
      rosterState.setLocalPresence(presence)
      chatState.setBusy(presence === 'busy')
    })

    game.events.on(ZONES_READY_EVENT, (zones: PrivateZone[]) => rosterState.setZones(zones))
    game.events.on(LOCAL_PLACE_EVENT, (place: Place | undefined) => {
      rosterState.setLocalPlace(place)
      chatState.setZone(place?.zoneId === undefined ? undefined : { id: place.zoneId, label: place.label })
    })

    game.events.on(ROOM_JOINED_EVENT, () => {
      connecting = false
      greetOnArrival(profile.displayName)
    })

    // "Say Hello" (issue #157).
    game.events.on(HELLO_RECEIVED_EVENT, (payload: InteractionReceivedPayload) => {
      helloToastState.show(payload.fromDisplayName)
      playNotificationSound('hello')
    })

    // "Chamar atenção" (issue #158) — office-scene.ts only emits this once its camera shake has
    // already finished, so the modal never appears simultaneously with the shake.
    game.events.on(ATTENTION_RECEIVED_EVENT, (payload: InteractionReceivedPayload) => {
      attentionModalState.show(payload.fromDisplayName)
      playNotificationSound('attention')
    })

    // Most likely an expired or rejected ticket (OfficeRoom.onAuth) — there's no meaningful
    // in-game state to show, so tear down and let the person try again from the entry form. If
    // the session itself is gone, go back to sign in instead.
    game.events.on(ROOM_JOIN_FAILED_EVENT, () => {
      game?.destroy(true)
      game = undefined
      activeProfile = undefined
      connecting = false
      joinError = 'Could not join — try again.'
      void authClient.getSession().then(({ data, error }) => {
        if (!data && !error)
          void goto(SIGN_IN_PATH)
      })
      unwireRoster?.()
      unwireChat?.()
      unwireConnectionStatus?.()
      rosterState.reset()
      chatState.reset()
      avatarProfileState.close()
      followState.stop()
      helloToastState.dismiss()
      greetingState.dismiss()
      attentionModalState.dismiss()
      reactionUiState.closeTray()
      reactionUiState.closePicker()
    })
  }

  onDestroy(() => {
    game?.destroy(true)
    unwireRoster?.()
    unwireChat?.()
    unwireConnectionStatus?.()
  })

  async function toggleMicrophone(): Promise<void> {
    if (localPresence === 'busy' || !mediaControls) {
      return
    }
    await mediaControls.setMicrophoneEnabled(!micEnabled)
    micEnabled = mediaControls.microphoneEnabled
    micUnavailable = mediaControls.microphoneUnavailable
    micFailure = mediaControls.microphoneFailure
  }

  /** Picks a microphone or camera from the HUD menu (issue #247): remembered, and switched on the current room. */
  async function selectDevice(kind: DeviceKind, deviceId: string): Promise<void> {
    // Busy only suspends capture: where the sound plays can still be changed (issue #299).
    if (!mediaControls || (localPresence === 'busy' && kind !== 'audiooutput'))
      return
    const switched = await chooseDevice(mediaControls, (deviceKind, id) => deviceChoiceStore.choose(deviceKind, id), kind, deviceId)
    if (!switched && kind === 'audiooutput')
      toastState.show('Couldn\'t switch the speaker')
    micUnavailable = mediaControls.microphoneUnavailable
    cameraUnavailable = mediaControls.cameraUnavailable
    micFailure = mediaControls.microphoneFailure
    cameraFailure = mediaControls.cameraFailure
  }

  async function toggleCamera(): Promise<void> {
    if (localPresence === 'busy' || !mediaControls) {
      return
    }
    await mediaControls.setCameraEnabled(!cameraEnabled)
    cameraEnabled = mediaControls.cameraEnabled
    cameraUnavailable = mediaControls.cameraUnavailable
    cameraFailure = mediaControls.cameraFailure
  }

  /**
   * Stopping a share needs no quality choice — it goes straight through. Starting one opens the
   * quality popover instead (issue #111's grill: the popover always appears, pre-selected with
   * the last saved choice); the actual `setScreenShareEnabled(true, tier)` call happens in
   * `confirmScreenShareQuality` once the person picks.
   */
  async function toggleScreenShare(): Promise<void> {
    if (localPresence === 'busy' || !mediaControls) {
      return
    }
    if (shareEnabled) {
      await mediaControls.setScreenShareEnabled(false)
      shareEnabled = mediaControls.screenShareEnabled
      return
    }
    screenSharePopoverOpen = true
  }

  async function confirmScreenShareQuality(tier: ScreenShareQualityTier, shareAudio: boolean): Promise<void> {
    screenSharePopoverOpen = false
    screenShareQualityChoice = tier
    screenShareAudioChoice = shareAudio
    screenShareQualityStore.save({ tier, shareAudio })
    if (!mediaControls) {
      return
    }
    shareCapturing = true
    try {
      await mediaControls.setScreenShareEnabled(true, tier, shareAudio)
    }
    finally {
      shareCapturing = false
    }
    shareEnabled = mediaControls.screenShareEnabled
    // Starting a share jumps straight into the full-screen view (#94's grill: "quando
    // compartilhar irá abrir um overlay sobre a tela"); stopping never auto-closes it — the
    // grid's own empty-check (screen-share-overlay.svelte) handles that once it actually empties.
    if (shareEnabled) {
      screenShareOverlayState.set(true)
    }
  }

  function cancelScreenShareQuality(): void {
    screenSharePopoverOpen = false
  }

  async function toggleBusy(): Promise<void> {
    const officeScene = game?.scene.getScene('office') as OfficeScene | undefined
    await officeScene?.toggleBusyPresence()
  }

  /**
   * Says who is in when the person arrives (#336), once per entry: the join event fires only for
   * the first connection, not for a reconnect. It waits a tick so the roster has taken in the
   * people already there, and it stays quiet for someone who arrives busy.
   */
  function greetOnArrival(name: string): void {
    setTimeout(() => {
      if (localPresence === 'busy')
        return
      const others = rosterState.people.filter(person => !person.isLocal).length
      greetingState.show(greetingText(name, others))
    }, 0)
  }

  function goToAvatar(sessionId: string): void {
    const officeScene = game?.scene.getScene('office') as OfficeScene | undefined
    officeScene?.walkToAvatar(sessionId)
  }

  function toggleFollowAvatar(sessionId: string): void {
    const officeScene = game?.scene.getScene('office') as OfficeScene | undefined
    officeScene?.toggleFollowAvatar(sessionId)
  }

  /** The indicator's own stop button (issue #160) — one of the three ways to stop, independent of the profile panel. */
  function stopFollowing(): void {
    if (!followState.sessionId) {
      return
    }
    const officeScene = game?.scene.getScene('office') as OfficeScene | undefined
    officeScene?.toggleFollowAvatar(followState.sessionId)
  }

  function sendHello(sessionId: string): void {
    const officeScene = game?.scene.getScene('office') as OfficeScene | undefined
    officeScene?.sendHello(sessionId)
  }

  function sendAttention(sessionId: string): void {
    const officeScene = game?.scene.getScene('office') as OfficeScene | undefined
    officeScene?.sendAttention(sessionId)
  }

  /** Opens the sidebar on the private conversation with this person (from their profile panel). */
  function openDirectMessage(sessionId: string, name: string): void {
    chatState.openDm(sessionId, name)
    chatState.membersOpen = true
  }

  function reactWithEmoji(codepoint: string): void {
    const officeScene = game?.scene.getScene('office') as OfficeScene | undefined
    officeScene?.reactWithEmoji(codepoint)
  }

  $effect(() => {
    if (localPresence === 'busy' || connectionState !== 'connected') {
      if (reactionUiState.trayOpen)
        reactionUiState.closeTray()
      if (reactionUiState.pickerOpen)
        reactionUiState.closePicker()
    }
  })
</script>

<svelte:head>
  <title>{roomTitle({ busy: localPresence === 'busy', connection: connectionState })}</title>
</svelte:head>

<svelte:window onresize={handleResize} />

{#if !desktop}
  <DesktopOnlyNotice />
{:else}
  <div class='game-container' bind:this={gameContainer}>
    {#if activeProfile && !connecting}
      <div class='hud-strip' bind:clientHeight={stripHeight}><AvatarVideoOverlay /></div>
      <ScreenShareOverlay />
      <BusyOverlay active={localPresence === 'busy'} />
      <MembersSidebar open={chatState.membersOpen} {connectionState} busy={localPresence === 'busy'} />
      <AvatarProfilePanel onGoTo={goToAvatar} onToggleFollow={toggleFollowAvatar} onSayHello={sendHello} onGetAttention={sendAttention} onMessage={openDirectMessage} localBusy={localPresence === 'busy'} />
      {#if gameSessionState.open}<PoolOverlay />{/if}
      <!-- Top left: who you follow, then the diagnostics, stacked so they never cover each other. -->
      <div class='hud-corner'>
        <FollowIndicator onStop={stopFollowing} />
        <FpsDisplay {game} />
        <ConnectionQualityIndicator quality={connectionQuality} />
      </div>
      <!-- Every notice, in one column below the video strip (#310). -->
      <div class='hud-notices' style:top='{noticesTop}px'>
        <ConnectionStatusBanner state={connectionState} />
        <BusyBanner active={localPresence === 'busy'} />
        <Greeting />
        <HelloToast />
        <Toast />
      </div>
      <AttentionModal />
      <PoolKickModal />
    {/if}
  </div>

  {#if sessionState !== 'ready' || !accountProfile}
    <div class='session-screen' role={sessionState === 'unreachable' ? 'alert' : 'status'}>
      {#if sessionState === 'unreachable'}
        <p>Couldn't reach the server.</p>
        <button type='button' class='btn btn-ghost' onclick={loadAccountProfile}>Try again</button>
      {:else}
        <Spinner size={20} track='var(--ink-3)' head='var(--paper)' />
        <p>Checking your session…</p>
      {/if}
    </div>
  {:else if !activeProfile || connecting}
    <EntryForm initialProfile={accountProfile} onConfirm={handleEntryConfirm} onSignOut={signOut} {joinError} pending={connecting} />
  {:else}
    <div class='media-controls'>
      <DeviceSplitButton
        device='audioinput'
        label={micUnavailable ? 'Microphone unavailable' : 'Microphone'}
        icon='microphone'
        pressed={micUnavailable ? undefined : micEnabled}
        off={micUnavailable || !micEnabled}
        toggleDisabled={!mediaControls || micUnavailable || localPresence === 'busy'}
        menuDisabled={!mediaControls || localPresence === 'busy'}
        title={localPresence === 'busy' ? 'Turn off Busy to use the microphone' : undefined}
        failure={micUnavailable ? micFailure : undefined}
        loadChoice={() => deviceChoiceStore.load()}
        onToggle={toggleMicrophone}
        onSelect={deviceId => selectDevice('audioinput', deviceId)}
      />
      <DeviceSplitButton
        device='videoinput'
        label={cameraUnavailable ? 'Camera unavailable' : 'Camera'}
        icon='camera'
        pressed={cameraUnavailable ? undefined : cameraEnabled}
        off={cameraUnavailable || !cameraEnabled}
        toggleDisabled={!mediaControls || cameraUnavailable || localPresence === 'busy'}
        menuDisabled={!mediaControls || localPresence === 'busy'}
        title={localPresence === 'busy' ? 'Turn off Busy to use the camera' : undefined}
        failure={cameraUnavailable ? cameraFailure : undefined}
        loadChoice={() => deviceChoiceStore.load()}
        onToggle={toggleCamera}
        onSelect={deviceId => selectDevice('videoinput', deviceId)}
      />
      {#if audioOutputSupported}
        <DeviceSplitButton
          device='audiooutput'
          label='Speaker'
          icon='speaker'
          menuDisabled={!mediaControls}
          failure={undefined}
          loadChoice={() => deviceChoiceStore.load()}
          onSelect={deviceId => selectDevice('audiooutput', deviceId)}
        />
      {/if}
      <button
        type='button'
        aria-pressed={shareEnabled}
        disabled={!mediaControls || shareUnsupported || shareCapturing || localPresence === 'busy'}
        title={localPresence === 'busy' ? 'Turn off Busy to use Share screen' : undefined}
        onclick={toggleScreenShare}
      >
        <PixelIcon name='screen' />{shareUnsupported ? 'Share unavailable' : 'Share screen'}
      </button>
      <button
        type='button'
        aria-pressed={localPresence === 'busy'}
        disabled={shareEnabled && localPresence !== 'busy'}
        title={shareEnabled && localPresence !== 'busy' ? 'Stop sharing your screen to use Busy' : localPresence === 'busy' ? 'Turn off Busy' : 'Turn on Busy'}
        onclick={toggleBusy}
      >
        <PixelIcon name='busy' />Busy
      </button>
      <button
        type='button'
        class='people-button'
        aria-pressed={chatState.membersOpen}
        aria-label='People'
        aria-describedby={chatState.totalUnread > 0 ? 'people-unread-desc' : undefined}
        title={chatState.membersOpen ? 'Hide people' : 'Show people'}
        onclick={() => (chatState.membersOpen = !chatState.membersOpen)}
      >
        <PixelIcon name='people' />People
        {#if chatState.totalUnread > 0}
          <span class='unread-dot' aria-hidden='true'></span>
          <span id='people-unread-desc' class='visually-hidden'>
            {chatState.totalUnread === 1 ? '1 unread direct message' : `${chatState.totalUnread} unread direct messages`}
          </span>
        {/if}
      </button>
      <EmojiReactionControl
        busy={localPresence === 'busy'}
        disabled={connectionState !== 'connected'}
        onReact={reactWithEmoji}
        onOpenPicker={() => reactionUiState.openPicker()}
      />
    </div>
    {#if screenSharePopoverOpen}
      <ScreenShareQualityPopover
        selected={screenShareQualityChoice}
        audioSelected={screenShareAudioChoice}
        onConfirm={confirmScreenShareQuality}
        onCancel={cancelScreenShareQuality}
      />
    {/if}
    {#if reactionUiState.pickerOpen && localPresence !== 'busy' && connectionState === 'connected'}
      <EmojiPickerDialog
        onReact={reactWithEmoji}
        onClose={() => reactionUiState.closePicker()}
      />
    {/if}
  {/if}
{/if}

<style>
  .session-screen {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    background: var(--ink-0);
    color: var(--muted);
  }

  .game-container {
    position: relative;
    width: 100vw;
    height: 100dvh;
    overflow: hidden;
  }

  .media-controls {
    position: fixed;
    bottom: var(--space-4);
    left: 50%;
    z-index: 30;
    display: flex;
    gap: var(--space-2);
    /* A fixed box at left: 50% may be at most half the screen wide, which wrapped the labels: ask for the width the buttons need. */
    width: max-content;
    max-width: calc(100vw - 2 * var(--space-4));
    padding: var(--space-2);
    background: var(--ink-1);
    box-shadow: var(--shadow-block);
    transform: translateX(-50%);
  }

  @media (max-width: 960px) {
    .media-controls {
      gap: var(--space-1);
    }
  }

  .hud-strip {
    position: absolute;
    top: var(--space-4);
    left: 50%;
    pointer-events: none;
    transform: translateX(-50%);
  }

  /* The regions let clicks through to the map; a notice with a button takes them back. */
  .hud-notices {
    position: fixed;
    left: 50%;
    z-index: 40;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    pointer-events: none;
    transform: translateX(-50%);
  }

  .hud-corner {
    position: fixed;
    top: var(--space-4);
    left: var(--space-4);
    z-index: 30;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    pointer-events: none;
  }

  .media-controls button {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border: none;
    background: var(--ink-3);
    color: var(--paper);
    cursor: pointer;
    font: inherit;
    font-weight: 500;
    white-space: nowrap;
  }

  .media-controls button:hover:not(:disabled) {
    background: var(--ink-2);
  }

  /* Pressed (Busy on, People open): paper fill. */
  .media-controls button[aria-pressed='true'] {
    background: var(--paper);
    color: var(--ink-1);
  }

  .media-controls button:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .people-button {
    position: relative;
  }

  .unread-dot {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--busy);
    pointer-events: none;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
