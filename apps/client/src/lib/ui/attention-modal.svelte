<script lang='ts'>
  import { attentionModalState } from '$lib/ui/attention-modal-state.svelte'
</script>

{#if attentionModalState.fromDisplayName}
  <div class='attention-overlay' role='dialog' aria-modal='true' aria-label='Attention'>
    <div class='attention-modal'>
      <p>{attentionModalState.fromDisplayName} wants your attention 🔔</p>
      <button type='button' class='btn btn-primary' onclick={() => attentionModalState.dismiss()}>OK</button>
    </div>
  </div>
{/if}

<style>
  .attention-overlay {
    position: fixed;
    inset: 0;
    /* Above every other overlay (toasts, panels, popovers all sit at 40 or below) — while open,
       this blocks interaction with the rest of the screen (#158's grill), unlike the Hello
       toast, which never blocks anything. */
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--scrim);
    pointer-events: auto;
  }

  .attention-modal {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-4);
    max-width: min(420px, calc(100vw - var(--space-8)));
    padding: var(--space-8);
    background: var(--ink-1);
    box-shadow: var(--shadow-block);
    color: var(--paper);
    text-align: center;
  }

  .attention-modal p {
    margin: 0;
    font-size: var(--text-lead);
    font-weight: 600;
  }

  .attention-modal button {
    min-width: 96px;
  }
</style>
