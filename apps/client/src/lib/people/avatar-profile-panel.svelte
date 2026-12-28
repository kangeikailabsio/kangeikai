<script lang='ts'>
  import { connectionQualityDisplayState } from '$lib/av/connection-quality-display-state.svelte'
  import { fpsDisplayState } from '$lib/game/fps-display-state.svelte'
  import AvatarPortrait from '$lib/people/avatar-portrait.svelte'
  import { avatarProfileState } from '$lib/people/avatar-profile-state.svelte'
  import { followState } from '$lib/people/follow-state.svelte'
  import { rosterState } from '$lib/people/roster-state.svelte'

  interface Props {
    /** "Go to" (issue #159) — walks the local avatar to wherever this sessionId's avatar currently is. */
    onGoTo: (sessionId: string) => void
    /** "Follow"/"Stop following" (issue #160) — toggles continuously following this sessionId's avatar. */
    onToggleFollow: (sessionId: string) => void
    /** "Say Hello" (issue #157) — sends a lightweight point-to-point nudge to this sessionId. */
    onSayHello: (sessionId: string) => void
    /** "Chamar atenção" (issue #158) — sends a camera-shake + blocking-modal nudge to this sessionId. */
    onGetAttention: (sessionId: string) => void
    /** "Message" — opens the private conversation with this person in the sidebar. */
    onMessage: (sessionId: string, name: string) => void
    /** Whether the local user is in Busy mode: disables the Message action. */
    localBusy?: boolean
  }

  const { onGoTo, onToggleFollow, onSayHello, onGetAttention, onMessage, localBusy = false }: Props = $props()

  /**
   * `avatarProfileState.selected` is a sessionId, or the sentinel `'local'` for the player's own
   * avatar — which is also exactly `rosterState`'s own local entry's `sessionId` (both this hover/
   * click system and the roster independently settled on the same `'local'` convention), so a
   * plain lookup handles both cases with no special-casing.
   */
  const person = $derived(rosterState.people.find(candidate => candidate.sessionId === avatarProfileState.selected))

  /** Short cooldown on the "Say Hello" button after sending (#157's grill) — prevents spamming the recipient's toast/sound. */
  const HELLO_COOLDOWN_MS = 3000
  let helloCooldownActive = $state(false)
  /** Same idea as HELLO_COOLDOWN_MS, for "Get Attention" (#158's grill) — its own independent cooldown, not shared with Say Hello's. */
  const ATTENTION_COOLDOWN_MS = 3000
  let attentionCooldownActive = $state(false)

  // Resets both cooldowns whenever the viewed person changes — a cooldown from having just
  // nudged someone else shouldn't carry over and block a fresh action on this person.
  $effect(() => {
    void person?.sessionId
    helloCooldownActive = false
    attentionCooldownActive = false
  })

  function sendHello(): void {
    if (!person || helloCooldownActive) {
      return
    }
    onSayHello(person.sessionId)
    helloCooldownActive = true
    setTimeout(() => {
      helloCooldownActive = false
    }, HELLO_COOLDOWN_MS)
  }

  function sendAttention(): void {
    if (!person || attentionCooldownActive) {
      return
    }
    onGetAttention(person.sessionId)
    attentionCooldownActive = true
    setTimeout(() => {
      attentionCooldownActive = false
    }, ATTENTION_COOLDOWN_MS)
  }

  let panel: HTMLDivElement | undefined = $state()

  // Opened from a People row: move focus into the panel, so the keyboard continues there.
  $effect(() => {
    if (panel && avatarProfileState.opener)
      panel.focus()
  })

  /** Closes the panel; if focus was inside it, hands focus back to the row that opened it. */
  function closePanel(): void {
    const opener = avatarProfileState.opener
    const hadFocus = panel?.contains(document.activeElement) ?? false
    avatarProfileState.close()
    if (hadFocus && opener?.isConnected)
      opener.focus()
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      closePanel()
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if person}
  <div class='avatar-profile-panel' role='dialog' aria-label='Avatar profile' tabindex='-1' bind:this={panel}>
    <button type='button' class='close' onclick={closePanel} aria-label='Close'>×</button>
    <div class='header'>
      <AvatarPortrait spriteType={person.spriteType} characterSelection={person.characterSelection} name={person.name} />
      <div class='info'>
        <span class='name'>{person.name}</span>
        <span class='presence'>
          <span class='status-dot' class:busy={person.presence === 'busy'}></span>
          {person.presence === 'busy' ? 'Busy' : 'Available'}
        </span>
      </div>
    </div>
    <!-- Options land here (issue #127) — kept as a separate area from the header above. Only the
         local avatar's panel gets client-only preferences like "Show FPS" (issue #130); they're
         about the viewer, not the person being viewed, so they don't belong on a remote panel. -->
    {#if person.isLocal}
      <div class='options'>
        <label class='option'>
          <input type='checkbox' checked={fpsDisplayState.enabled} onchange={event => fpsDisplayState.set(event.currentTarget.checked)} />
          Show FPS
        </label>
        <label class='option'>
          <input type='checkbox' checked={connectionQualityDisplayState.enabled} onchange={event => connectionQualityDisplayState.set(event.currentTarget.checked)} />
          Show connection quality
        </label>
      </div>
    {/if}
    <!-- Actions on someone else's avatar (issue #159) — never on your own panel; walking "to"
         yourself is meaningless. Works regardless of their busy state (#159's grill): it's your
         own movement, not an interruption directed at them. -->
    {#if !person.isLocal}
      <div class='options'>
        <button type='button' class='action' onclick={() => onGoTo(person.sessionId)}>
          Go to
        </button>
        <button type='button' class='action' onclick={() => onToggleFollow(person.sessionId)}>
          {followState.sessionId === person.sessionId ? 'Stop following' : 'Follow'}
        </button>
        <!-- Stays available while they are busy: the conversation opens read-only, and a busy
             person can still be written to once they are available again. Disabled only while
             the local user is busy. -->
        <button type='button' class='action' disabled={localBusy} title={localBusy ? 'Turn off Busy to send a message' : undefined} onclick={() => onMessage(person.sessionId, person.name)}>
          Message
        </button>
        <!-- Hidden while the viewed person is busy (#157's grill) — the server revalidates both
             sides' presence too, so this is just UX, not the actual guard. -->
        {#if person.presence !== 'busy'}
          <button type='button' class='action' disabled={helloCooldownActive} onclick={sendHello}>
            Say Hello
          </button>
          <button type='button' class='action' disabled={attentionCooldownActive} onclick={sendAttention}>
            Get Attention
          </button>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .avatar-profile-panel {
    position: fixed;
    bottom: var(--space-4);
    left: var(--space-4);
    z-index: 30;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-8) var(--space-3) var(--space-3);
    background: var(--ink-1);
    box-shadow: var(--shadow-block);
    color: var(--paper);
  }

  .header {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .options {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-top: var(--space-2);
    border-top: 1px solid var(--ink-3);
  }

  .option {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-label);
    cursor: pointer;
  }

  input[type='checkbox'] {
    accent-color: var(--ochre);
  }

  .action {
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: none;
    background: var(--ink-3);
    color: var(--paper);
    font: inherit;
    font-size: var(--text-label);
    font-weight: 500;
    cursor: pointer;
  }

  .action:hover:not(:disabled) {
    background: var(--ink-2);
  }

  .action:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .close {
    position: absolute;
    top: var(--space-1);
    right: var(--space-1);
    padding: 2px var(--space-2);
    border: none;
    background: transparent;
    color: var(--muted);
    font-size: var(--text-lead);
    line-height: 1;
    cursor: pointer;
  }

  .close:hover {
    color: var(--paper);
  }

  .info {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .presence {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--muted);
    font-size: var(--text-label);
  }

  .status-dot {
    width: 8px;
    height: 8px;
    background: var(--present);
    flex-shrink: 0;
  }

  .status-dot.busy {
    background: var(--busy);
  }
</style>
