<script lang='ts'>
  import type { ChatRoomKey } from '$lib/chat/chat-model'
  import type { ConnectionState } from '$lib/network/room-connection'
  import type { RosterPerson } from '$lib/people/roster'
  import { dmNotice, dmStatus, formatUnreadBadge, peerOf } from '$lib/chat/chat-model'
  import ChatRoomList from '$lib/chat/chat-room-list.svelte'
  import ChatRoomView from '$lib/chat/chat-room-view.svelte'
  import { chatState } from '$lib/chat/chat-state.svelte'
  import AvatarPortrait from '$lib/people/avatar-portrait.svelte'
  import { avatarProfileState } from '$lib/people/avatar-profile-state.svelte'
  import { placeLines } from '$lib/people/isotype'
  import IsotypeBlock from '$lib/people/isotype-block.svelte'
  import { rosterState } from '$lib/people/roster-state.svelte'
  import PixelIcon from '$lib/ui/pixel-icon.svelte'
  import PresenceFigure from '$lib/ui/presence-figure.svelte'

  interface Props {
    open: boolean
    /** Our own connection: a private conversation cannot send while it is down. */
    connectionState?: ConnectionState
    /** Whether the local user is in Busy mode: collapses and disables Messages and DM triggers. */
    busy?: boolean
  }

  const { open, connectionState = 'connected', busy = false }: Props = $props()

  // Each accordion opens and closes on its own: People starts open, Messages closed.
  let peopleExpanded = $state(true)
  const messagesUnreadBadge = $derived(!chatState.messagesExpanded ? formatUnreadBadge(chatState.totalUnread) : undefined)

  /**
   * The portrait is the head and collar of the 64px frame: the head spans about rows 14 to 46 of it,
   * so this window (rows 14 to 50, at 1:1 so the pixels stay crisp) keeps the whole face.
   */
  const PORTRAIT_HEIGHT = 36
  const PORTRAIT_OFFSET_Y = 14

  const displayName = (person: RosterPerson): string => person.isLocal ? 'You' : person.name

  /**
   * The warning for the open room when it is a private conversation that cannot take messages
   * (the other person busy or gone, or our own connection down), else `undefined`.
   */
  function roomNotice(key: ChatRoomKey): string | undefined {
    const peer = peerOf(key)
    return peer === undefined ? undefined : dmNotice(dmStatus(peer, rosterState.people, connectionState), chatState.titleOf(key))
  }

  /** What a screen reader says for the row: the name, the state, then the place. */
  function rowLabel(person: RosterPerson): string {
    const state = person.presence === 'busy' ? 'Busy' : 'Available'
    return `${displayName(person)} ${state}${person.place ? `, ${person.place.label}` : ''}`
  }
</script>

{#if open}
  <aside class='members-sidebar' aria-label='Sidebar'>
    <section class='accordion people-accordion' class:expanded={peopleExpanded}>
      <h2 class='members-header'>
        <button type='button' class='accordion-toggle' aria-expanded={peopleExpanded} aria-controls='people-panel' onclick={() => (peopleExpanded = !peopleExpanded)}>
          <span>People ({rosterState.people.length})</span>
          <span class='accordion-chevron' aria-hidden='true'>{peopleExpanded ? '▾' : '▸'}</span>
        </button>
      </h2>
      <!-- The title stays; the block and the list scroll together, so a tall block never hides the list. -->
      <div id='people-panel' class='accordion-panel members-body' hidden={!peopleExpanded}>
        <IsotypeBlock lines={placeLines(rosterState.people, rosterState.lineOrder)} />
        <ul class='members-list'>
          {#each rosterState.people as person (person.sessionId)}
            <li class='member-item'>
              <button
                type='button'
                class='member-row'
                aria-haspopup='dialog'
                aria-label={rowLabel(person)}
                onclick={event => avatarProfileState.open(person.sessionId, event.currentTarget)}
              >
                <!-- Decorative: the row's name is the person's name, and the initial must not join it. -->
                <span class='member-portrait' aria-hidden='true'>
                  <AvatarPortrait spriteType={person.spriteType} characterSelection={person.characterSelection} name={person.name} height={PORTRAIT_HEIGHT} offsetY={PORTRAIT_OFFSET_Y} />
                </span>
                <span class='member-text'>
                  <span class='member-name'>{displayName(person)}</span>
                  {#if person.place}
                    <span class='member-place'>{person.place.label}</span>
                  {/if}
                </span>
                <PresenceFigure presence={person.presence === 'busy' ? 'busy' : 'available'} />
                {#if person.presence === 'busy'}
                  <span class='member-presence'>Busy</span>
                {/if}
              </button>
              <!-- A sibling of the row, never inside it: buttons do not nest. Not offered for yourself. -->
              {#if !person.isLocal}
                <button
                  type='button'
                  class='member-message'
                  aria-label='Message {person.name}'
                  title={busy ? 'Turn off Busy to send a message' : `Message ${person.name}`}
                  disabled={busy}
                  onclick={() => chatState.openDm(person.sessionId, person.name)}
                >
                  <PixelIcon name='chat' />
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    </section>

    <section class='accordion' class:expanded={chatState.messagesExpanded}>
      <h2 class='members-header'>
        <button
          type='button'
          class='accordion-toggle'
          aria-expanded={chatState.messagesExpanded}
          aria-controls='messages-panel'
          aria-label='Messages'
          aria-describedby={messagesUnreadBadge ? 'messages-unread-desc' : undefined}
          disabled={busy}
          title={busy ? 'Turn off Busy to use Messages' : undefined}
          onclick={() => (chatState.messagesExpanded = !chatState.messagesExpanded)}
        >
          <span class='messages-heading'>
            <span>Messages</span>
            {#if messagesUnreadBadge}
              <span class='unread-badge' aria-hidden='true'>{messagesUnreadBadge}</span>
              <span id='messages-unread-desc' class='visually-hidden'>
                {chatState.totalUnread === 1 ? '1 unread direct message' : `${chatState.totalUnread} unread direct messages`}
              </span>
            {/if}
          </span>
          <span class='accordion-chevron' aria-hidden='true'>{chatState.messagesExpanded ? '▾' : '▸'}</span>
        </button>
      </h2>
      <div id='messages-panel' class='accordion-panel messages-body' hidden={!chatState.messagesExpanded}>
        {#if chatState.openRoom}
          {@const roomKey = chatState.openRoom}
          {@const notice = roomNotice(roomKey)}
          <ChatRoomView title={chatState.titleOf(roomKey)} messages={chatState.rooms[roomKey] ?? []} onBack={() => chatState.back()} onSend={text => chatState.send(roomKey, text)} {notice} sendDisabled={notice !== undefined} />
        {:else}
          <div class='messages-scroll'>
            <ChatRoomList rooms={chatState.roomList} unreadCounts={chatState.unread} lastViewedAt={chatState.lastViewedAt} onOpen={key => chatState.open(key)} />
          </div>
        {/if}
      </div>
    </section>
  </aside>
{/if}

<style>
  .members-sidebar {
    position: fixed;
    top: 0;
    right: 0;
    z-index: 25;
    display: flex;
    flex-direction: column;
    width: 380px;
    height: 100dvh;
    background: var(--ink-1);
    border-left: 4px solid var(--ink-3);
    color: var(--paper);
  }

  .accordion {
    display: flex;
    flex-direction: column;
    flex: 0 0 auto;
    min-height: 0;
  }

  /* Open sections fill the height left by default (Messages); People overrides this below. */
  .accordion.expanded {
    flex: 1 1 0;
  }

  /* People sizes to its content up to half the drawer; Messages stays pinned below it. */
  .people-accordion.expanded {
    flex: 0 1 auto;
    max-height: 50%;
  }

  .members-header {
    flex-shrink: 0;
    margin: 0;
    border-bottom: 1px solid var(--ink-3);
    font-size: var(--text-title);
    font-weight: 600;
  }

  .accordion-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: var(--space-4);
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .accordion-toggle:hover:not(:disabled) {
    background: var(--ink-2);
  }

  .accordion-toggle:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .accordion-panel {
    flex: 1;
    min-height: 0;
  }

  .accordion-panel[hidden] {
    display: none;
  }

  .members-body {
    flex: 0 1 auto;
    overflow-y: auto;
  }

  .messages-body {
    display: flex;
    flex-direction: column;
  }

  .messages-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .members-list {
    margin: 0;
    padding: var(--space-2) 0;
    list-style: none;
  }

  .member-item {
    display: flex;
    align-items: center;
  }

  .member-message {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    margin-right: var(--space-4);
    padding: var(--space-2);
    border: 2px solid var(--ink-3);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .member-message:hover:not(:disabled) {
    background: var(--ink-2);
  }

  .member-message:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .member-message:focus-visible {
    outline: 2px solid var(--focus);
  }

  .member-row {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    padding: var(--space-2) var(--space-4);
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .member-row:hover {
    background: var(--ink-2);
  }

  .member-portrait {
    display: flex;
    flex-shrink: 0;
  }

  .member-presence {
    flex-shrink: 0;
    color: var(--busy-text);
    font-size: var(--text-label);
  }

  .member-text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .member-place {
    overflow: hidden;
    color: var(--muted);
    font-size: var(--text-label);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .member-name {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .messages-heading {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  .unread-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--busy);
    color: var(--paper);
    font-size: var(--text-label);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1;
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
