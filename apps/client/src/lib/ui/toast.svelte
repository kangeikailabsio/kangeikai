<script lang='ts'>
  import { toastState } from '$lib/ui/toast-state.svelte'
</script>

{#if toastState.message}
  <div class='toast' role='status'>{toastState.message}</div>
{/if}

<style>
  .toast {
    position: fixed;
    top: var(--space-4);
    left: 50%;
    z-index: 40;
    padding: var(--space-3) var(--space-6);
    background: var(--ink-2);
    box-shadow: var(--shadow-block);
    color: var(--paper);
    pointer-events: none;
    transform: translateX(-50%);
  }
</style>
