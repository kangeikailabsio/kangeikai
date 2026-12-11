<script lang='ts'>
  import { followState } from '$lib/people/follow-state.svelte'
  import { rosterState } from '$lib/people/roster-state.svelte'

  interface Props {
    /** One of the three ways to stop a follow (issue #160) — the indicator's own stop button, independent of the profile panel being open. */
    onStop: () => void
  }

  const { onStop }: Props = $props()

  const followedName = $derived(rosterState.people.find(person => person.sessionId === followState.sessionId)?.name)
</script>

{#if followedName}
  <div class='follow-indicator'>
    <span>Following {followedName}</span>
    <button type='button' onclick={onStop} aria-label='Stop following'>Stop</button>
  </div>
{/if}

<style>
  .follow-indicator {
    position: fixed;
    top: var(--space-4);
    left: var(--space-4);
    z-index: 30;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    background: var(--ink-1);
    box-shadow: inset 4px 0 0 var(--route);
    color: var(--paper);
    font-size: var(--text-label);
  }

  .follow-indicator button {
    padding: 2px var(--space-2);
    border: none;
    background: var(--ink-3);
    color: var(--paper);
    font: inherit;
    cursor: pointer;
  }

  .follow-indicator button:hover {
    background: var(--ink-2);
  }
</style>
