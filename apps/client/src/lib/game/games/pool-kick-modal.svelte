<script lang='ts'>
  import { gameSessionState as session } from '$lib/game/games/game-session-state.svelte'
</script>

{#if session.kickNotice}
  <div class='kick-overlay' role='alertdialog' aria-modal='true' aria-label='Removed from the match'>
    <div class='kick-modal'>
      <p>{session.kickNotice}</p>
      <button type='button' class='btn btn-primary' onclick={() => session.dismissKickNotice()}>OK</button>
    </div>
  </div>
{/if}

<style>
  .kick-overlay {
    position: fixed;
    inset: 0;
    /* Same level as the attention modal: it has to be seen, and it blocks the screen until dismissed. */
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--scrim);
    pointer-events: auto;
  }

  .kick-modal {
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

  .kick-modal p {
    margin: 0;
    font-size: var(--text-lead);
    font-weight: 600;
  }

  .kick-modal button {
    min-width: 96px;
  }
</style>
