<script lang='ts'>
  import { emojiFavoritesState } from '$lib/reactions/emoji-favorites-state.svelte'
  import { reactionUiState } from '$lib/reactions/reaction-ui-state.svelte'
  import PixelIcon from '$lib/ui/pixel-icon.svelte'

  interface Props {
    disabled: boolean
    busy: boolean
    onReact: (codepoint: string) => void
    onOpenPicker: () => void
  }

  const { disabled, busy, onReact, onOpenPicker }: Props = $props()

  let root: HTMLDivElement | undefined = $state()
  let toggleButton: HTMLButtonElement | undefined = $state()

  const isDisabled = $derived(disabled || busy)
  const trayVisible = $derived(reactionUiState.trayOpen && !isDisabled)

  function handleWindowPointerdown(event: PointerEvent): void {
    if (reactionUiState.trayOpen && root && !root.contains(event.target as Node)) {
      reactionUiState.closeTray()
    }
  }

  function handleWindowKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && reactionUiState.trayOpen) {
      event.preventDefault()
      reactionUiState.closeTray()
      toggleButton?.focus()
    }
  }

  function react(codepoint: string): void {
    if (isDisabled) {
      return
    }
    reactionUiState.closeTray()
    onReact(codepoint)
  }

  $effect(() => {
    if (isDisabled && reactionUiState.trayOpen) {
      reactionUiState.closeTray()
    }
  })
</script>

<svelte:window onpointerdown={handleWindowPointerdown} onkeydown={handleWindowKeydown} />

<div class='reaction-control' bind:this={root}>
  <button
    type='button'
    class='toggle'
    aria-haspopup='true'
    aria-expanded={trayVisible}
    disabled={isDisabled}
    title={busy ? 'Turn off Busy to send reactions' : undefined}
    bind:this={toggleButton}
    onclick={() => reactionUiState.toggleTray()}
  >
    <PixelIcon name='reaction' />React
  </button>

  {#if trayVisible}
    <div class='tray' role='group' aria-label='Emoji reactions'>
      {#each emojiFavoritesState.slots as codepoint, index (index)}
        <button
          type='button'
          class='slot'
          disabled={!codepoint}
          aria-label={codepoint ? `React with slot ${index + 1}` : `Empty reaction slot ${index + 1}`}
          onclick={() => codepoint && react(codepoint)}
        >
          {#if codepoint}
            <img class='emoji' src='/emojis/{codepoint}.svg' alt='' />
          {:else}
            <span class='empty' aria-hidden='true'></span>
          {/if}
          <span class='badge' aria-hidden='true'>{index + 1}</span>
        </button>
      {/each}
      <button
        type='button'
        class='slot more'
        aria-label='More reactions'
        onclick={() => onOpenPicker()}
      >
        +
      </button>
    </div>
  {/if}
</div>

<style>
  .reaction-control {
    position: relative;
    display: flex;
  }

  .toggle {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border: none;
    background: var(--ink-3);
    color: var(--paper);
    cursor: pointer;
    font: inherit;
    font-weight: 500;
    white-space: nowrap;
  }

  .toggle:hover:not(:disabled) {
    background: var(--ink-2);
  }

  .toggle[aria-expanded='true'] {
    background: var(--paper);
    color: var(--ink-1);
  }

  .toggle:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .tray {
    position: absolute;
    bottom: calc(100% + var(--space-4));
    left: 50%;
    z-index: 31;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1);
    background: var(--ink-1);
    box-shadow: var(--shadow-block);
    color: var(--paper);
    transform: translateX(-50%);
  }

  .slot {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: none;
    background: var(--ink-3);
    color: var(--paper);
    cursor: pointer;
    font: inherit;
    font-weight: 600;
  }

  .slot:hover:not(:disabled),
  .slot:focus-visible:not(:disabled) {
    background: var(--ink-2);
  }

  .slot:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .emoji {
    width: 20px;
    height: 20px;
    pointer-events: none;
  }

  .empty {
    width: 12px;
    height: 2px;
    background: var(--muted);
  }

  .badge {
    position: absolute;
    right: 2px;
    bottom: 1px;
    color: var(--muted);
    font-size: 10px;
    line-height: 1;
    pointer-events: none;
  }

  .more {
    font-size: 16px;
    line-height: 1;
  }
</style>
