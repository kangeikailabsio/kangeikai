<script lang='ts'>
  import { helloToastState } from '$lib/ui/hello-toast-state.svelte'
</script>

{#if helloToastState.fromDisplayName}
  <div class='hello-toast' role='status'>
    <span>{helloToastState.fromDisplayName} says hello 👋</span>
    <button type='button' class='close' onclick={() => helloToastState.dismiss()} aria-label='Dismiss'>×</button>
  </div>
{/if}

<style>
  .hello-toast {
    display: flex;
    pointer-events: auto;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    background: var(--ink-2);
    box-shadow: var(--shadow-block);
    color: var(--paper);
  }

  .close {
    padding: 0 var(--space-1);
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
</style>
