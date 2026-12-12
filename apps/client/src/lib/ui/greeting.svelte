<script lang='ts'>
  import { greetingState } from '$lib/ui/greeting-state.svelte'
</script>

{#if greetingState.message}
  <div class='greeting' role='status'>
    <span>{greetingState.message}</span>
    <button type='button' class='close' onclick={() => greetingState.dismiss()} aria-label='Dismiss greeting'>×</button>
  </div>
{/if}

<style>
  /* Lets clicks through to the map, except on its own button. */
  .greeting {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    background: var(--ink-2);
    box-shadow: var(--shadow-block);
    color: var(--paper);
    pointer-events: none;
  }

  .close {
    padding: 0 var(--space-1);
    border: none;
    background: transparent;
    color: var(--muted);
    font-size: var(--text-lead);
    line-height: 1;
    cursor: pointer;
    pointer-events: auto;
  }

  .close:hover {
    color: var(--paper);
  }
</style>
