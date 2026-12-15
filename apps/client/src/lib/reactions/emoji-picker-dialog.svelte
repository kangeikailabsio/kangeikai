<script lang='ts'>
  import type { EmojiCatalogEntry } from '$lib/reactions/emoji-catalog'
  import { emojiSvgUrl, loadEmojiCatalog, searchEmojiCatalog } from '$lib/reactions/emoji-catalog'
  import { emojiFavoritesState } from '$lib/reactions/emoji-favorites-state.svelte'
  import { onMount } from 'svelte'

  interface Props {
    onReact: (codepoint: string) => void
    onClose: () => void
  }

  const { onReact, onClose }: Props = $props()

  let dialog: HTMLDialogElement | undefined = $state()
  let searchInput: HTMLInputElement | undefined = $state()
  let pressedOnBackdrop = false

  let query = $state('')
  let catalog = $state<readonly EmojiCatalogEntry[]>([])
  let loading = $state(true)
  let loadError = $state(false)
  let replacingSlot = $state<number | null>(null)
  let failedCodepoints = $state<ReadonlySet<string>>(new Set())

  const results = $derived(searchEmojiCatalog(catalog, query))

  onMount(() => {
    const opener = document.activeElement
    dialog?.showModal()
    searchInput?.focus()

    let cancelled = false
    loadEmojiCatalog()
      .then((entries) => {
        if (!cancelled) {
          catalog = entries
          loading = false
        }
      })
      .catch(() => {
        if (!cancelled) {
          loadError = true
          loading = false
        }
      })

    return () => {
      cancelled = true
      dialog?.close()
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus()
      }
    }
  })

  function handleBackdropPointerdown(event: PointerEvent): void {
    pressedOnBackdrop = event.target === dialog
  }

  function handleBackdropClick(event: MouseEvent): void {
    if (event.target === dialog && pressedOnBackdrop) {
      onClose()
    }
  }

  function toggleReplaceSlot(index: number): void {
    replacingSlot = replacingSlot === index ? null : index
  }

  function removeFavoriteSlot(index: number): void {
    emojiFavoritesState.clearSlot(index)
    if (replacingSlot === index) {
      replacingSlot = null
    }
  }

  function restoreDefaults(): void {
    emojiFavoritesState.resetDefaults()
    replacingSlot = null
  }

  function handleSelectEmoji(codepoint: string): void {
    if (replacingSlot !== null) {
      emojiFavoritesState.setSlot(replacingSlot, codepoint)
      replacingSlot = null
      return
    }
    onClose()
    onReact(codepoint)
  }

  function markImageFailed(codepoint: string): void {
    if (failedCodepoints.has(codepoint)) {
      return
    }
    const next = new Set(failedCodepoints)
    next.add(codepoint)
    failedCodepoints = next
  }
</script>

<dialog
  class='emoji-picker-overlay'
  aria-label='Emoji reactions picker'
  bind:this={dialog}
  onclose={() => onClose()}
  onpointerdown={handleBackdropPointerdown}
  onclick={handleBackdropClick}
>
  <div class='emoji-picker'>
    <header class='picker-header'>
      <h2>Emoji reactions</h2>
      <button type='button' class='close-btn' aria-label='Close emoji picker' onclick={() => onClose()}>
        ×
      </button>
    </header>

    <div class='search-row'>
      <input
        type='search'
        class='search-input'
        aria-label='Search emojis'
        placeholder='Search emojis (e.g. heart, smile, party)...'
        bind:value={query}
        bind:this={searchInput}
      />
    </div>

    <section class='favorites-section' aria-label='Favorite reactions'>
      <div class='favorites-header'>
        <span>Favorites (keys 1–5)</span>
        <button type='button' class='restore-btn' onclick={restoreDefaults}>
          Restore defaults
        </button>
      </div>

      <div class='favorites-row'>
        {#each emojiFavoritesState.slots as codepoint, index (index)}
          <div class='favorite-slot' class:active={replacingSlot === index}>
            <button
              type='button'
              class='slot-btn'
              aria-label={`Replace favorite slot ${index + 1}`}
              aria-pressed={replacingSlot === index}
              onclick={() => toggleReplaceSlot(index)}
            >
              <span class='slot-key'>{index + 1}</span>
              {#if codepoint}
                <img src={emojiSvgUrl(codepoint)} alt='' width='22' height='22' />
              {:else}
                <span class='slot-empty' aria-hidden='true'>—</span>
              {/if}
            </button>
            {#if codepoint}
              <button
                type='button'
                class='slot-remove'
                aria-label={`Remove favorite slot ${index + 1}`}
                onclick={() => removeFavoriteSlot(index)}
              >
                ×
              </button>
            {/if}
          </div>
        {/each}
      </div>

      {#if replacingSlot !== null}
        <p class='replace-hint' role='status'>
          Select an emoji below to assign to slot {replacingSlot + 1}.
        </p>
      {/if}
    </section>

    <section class='results-section' aria-label='Emoji results'>
      {#if loading}
        <p class='status-text'>Loading emojis...</p>
      {:else if loadError}
        <p class='status-text'>Could not load the emoji catalog.</p>
      {:else if results.length === 0}
        <p class='status-text'>No emojis match "{query}".</p>
      {:else}
        <div class='emoji-grid'>
          {#each results as entry (entry.codepoint)}
            <button
              type='button'
              class='emoji-cell'
              aria-label={entry.label}
              title={entry.label}
              onclick={() => handleSelectEmoji(entry.codepoint)}
            >
              {#if failedCodepoints.has(entry.codepoint)}
                <span class='emoji-fallback'>{entry.unicode}</span>
              {:else}
                <img
                  src={emojiSvgUrl(entry.codepoint)}
                  alt=''
                  width='24'
                  height='24'
                  loading='lazy'
                  onerror={() => markImageFailed(entry.codepoint)}
                />
              {/if}
            </button>
          {/each}
        </div>
      {/if}
    </section>
  </div>
</dialog>

<style>
  .emoji-picker-overlay {
    margin: auto;
    max-width: none;
    max-height: none;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--paper);
  }

  .emoji-picker-overlay::backdrop {
    background: var(--scrim);
  }

  .emoji-picker {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    width: min(440px, calc(100vw - var(--space-8)));
    max-height: min(540px, calc(100dvh - var(--space-8)));
    padding: var(--space-4);
    background: var(--ink-1);
    border: 2px solid var(--ink-3);
    box-shadow: var(--shadow-block);
    color: var(--paper);
  }

  .picker-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .picker-header h2 {
    margin: 0;
    font-size: var(--text-lead);
    font-weight: 600;
  }

  .close-btn {
    width: 28px;
    height: 28px;
    border: 1px solid var(--ink-3);
    background: var(--ink-2);
    color: var(--paper);
    font: inherit;
    font-size: var(--text-lead);
    line-height: 1;
    cursor: pointer;
  }

  .close-btn:hover {
    background: var(--ink-3);
  }

  .search-input {
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ink-3);
    background: var(--ink-0);
    color: var(--paper);
    font: inherit;
    font-size: var(--text-body);
  }

  .search-input:focus-visible,
  .close-btn:focus-visible,
  .restore-btn:focus-visible,
  .slot-btn:focus-visible,
  .slot-remove:focus-visible,
  .emoji-cell:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .favorites-section {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-2);
    background: var(--ink-2);
    border: 1px solid var(--ink-3);
  }

  .favorites-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    font-size: var(--text-label);
    color: var(--muted);
  }

  .restore-btn {
    padding: 2px var(--space-2);
    border: 1px solid var(--ink-3);
    background: var(--ink-1);
    color: var(--paper);
    font: inherit;
    font-size: var(--text-label);
    cursor: pointer;
  }

  .restore-btn:hover {
    background: var(--ink-3);
  }

  .favorites-row {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: var(--space-2);
  }

  .favorite-slot {
    position: relative;
    display: flex;
  }

  .slot-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-1);
    width: 100%;
    height: 40px;
    border: 1px solid var(--ink-3);
    background: var(--ink-1);
    color: var(--paper);
    font: inherit;
    cursor: pointer;
  }

  .favorite-slot.active .slot-btn {
    border-color: var(--ochre);
    background: var(--ink-3);
  }

  .slot-key {
    font-size: var(--text-label);
    color: var(--muted);
  }

  .slot-empty {
    color: var(--muted);
  }

  .slot-remove {
    position: absolute;
    top: -6px;
    right: -6px;
    width: 18px;
    height: 18px;
    border: 1px solid var(--ink-3);
    background: var(--ink-0);
    color: var(--paper);
    font: inherit;
    font-size: 12px;
    line-height: 1;
    cursor: pointer;
  }

  .slot-remove:hover {
    background: var(--busy);
  }

  .replace-hint {
    margin: 0;
    font-size: var(--text-label);
    color: var(--ochre);
  }

  .results-section {
    flex: 1 1 auto;
    min-height: 180px;
    overflow-y: auto;
    padding: var(--space-1);
    background: var(--ink-0);
    border: 1px solid var(--ink-3);
  }

  .status-text {
    margin: var(--space-4);
    text-align: center;
    color: var(--muted);
    font-size: var(--text-body);
  }

  .emoji-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(40px, 1fr));
    gap: var(--space-1);
  }

  .emoji-cell {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 40px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--paper);
    cursor: pointer;
  }

  .emoji-cell:hover {
    background: var(--ink-2);
    border-color: var(--ink-3);
  }

  .emoji-fallback {
    font-size: 20px;
    line-height: 1;
  }
</style>
