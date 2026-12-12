<script lang='ts'>
  import { attentionModalState } from '$lib/ui/attention-modal-state.svelte'

  let dialog: HTMLDialogElement | undefined = $state()

  // A native modal dialog: it takes focus (the OK button is its first control, and the game's
  // keys are blocked while it is open), traps Tab, and Escape counts as OK.
  $effect(() => {
    if (dialog && !dialog.open)
      dialog.showModal()
  })
</script>

{#if attentionModalState.fromDisplayName}
  <dialog class='attention-overlay' aria-labelledby='attention-message' bind:this={dialog} onclose={() => attentionModalState.dismiss()}>
    <div class='attention-modal'>
      <p id='attention-message'>{attentionModalState.fromDisplayName} wants your attention 🔔</p>
      <button type='button' class='btn btn-primary' onclick={() => attentionModalState.dismiss()}>OK</button>
    </div>
  </dialog>
{/if}

<style>
  /* In the top layer, above every other overlay: while open, this blocks interaction with the
     rest of the screen (#158's grill), unlike the Hello toast, which never blocks anything. */
  .attention-overlay {
    margin: auto;
    max-width: none;
    max-height: none;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--paper);
  }

  .attention-overlay::backdrop {
    background: var(--scrim);
  }

  /* Without the shake, a still frame around the screen is what says "look here". */
  @media (prefers-reduced-motion: reduce) {
    .attention-overlay::backdrop {
      box-shadow: inset 0 0 0 var(--space-2) var(--paper);
    }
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
