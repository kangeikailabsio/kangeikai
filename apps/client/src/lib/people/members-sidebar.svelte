<script lang='ts'>
  import { avatarProfileState } from '$lib/people/avatar-profile-state.svelte'
  import { rosterState } from '$lib/people/roster-state.svelte'

  interface Props {
    open: boolean
  }

  const { open }: Props = $props()
</script>

{#if open}
  <aside class='members-sidebar' aria-labelledby='members-heading'>
    <h2 id='members-heading' class='members-header'>People ({rosterState.people.length})</h2>
    <ul class='members-list'>
      {#each rosterState.people as person (person.sessionId)}
        <li>
          <button
            type='button'
            class='member-row'
            aria-haspopup='dialog'
            onclick={event => avatarProfileState.open(person.sessionId, event.currentTarget)}
          >
            <span class='status-dot' class:busy={person.presence === 'busy'} aria-hidden='true'></span>
            <span class='member-name'>{person.isLocal ? 'You' : person.name}</span>
            {#if person.presence === 'busy'}
              <span class='member-presence'>Busy</span>
            {:else}
              <span class='visually-hidden'>Available</span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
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
    width: 260px;
    height: 100dvh;
    background: var(--ink-1);
    border-left: 4px solid var(--ink-3);
    color: var(--paper);
  }

  .members-header {
    margin: 0;
    padding: var(--space-4);
    border-bottom: 1px solid var(--ink-3);
    font-size: var(--text-title);
    font-weight: 600;
  }

  .members-list {
    margin: 0;
    padding: var(--space-2) 0;
    overflow-y: auto;
    list-style: none;
  }

  .member-row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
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

  .member-presence {
    flex-shrink: 0;
    margin-left: auto;
    color: var(--busy-text);
    font-size: var(--text-label);
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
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

  .member-name {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
</style>
