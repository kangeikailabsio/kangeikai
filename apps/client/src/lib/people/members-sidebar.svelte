<script lang='ts'>
  import { rosterState } from '$lib/people/roster-state.svelte'

  interface Props {
    open: boolean
  }

  const { open }: Props = $props()
</script>

{#if open}
  <div class='members-sidebar'>
    <div class='members-header'>Members ({rosterState.people.length})</div>
    <ul class='members-list'>
      {#each rosterState.people as person (person.sessionId)}
        <li class='member-row'>
          <span class='status-dot' class:busy={person.presence === 'busy'}></span>
          <span class='member-name'>{person.isLocal ? 'You' : person.name}</span>
        </li>
      {/each}
    </ul>
  </div>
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
    padding: var(--space-2) var(--space-4);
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
