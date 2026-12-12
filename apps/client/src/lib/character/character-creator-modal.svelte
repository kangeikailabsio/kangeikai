<script lang='ts'>
  import type { CharacterProfile } from '$lib/entry/profile-schema'
  import type { AvatarDirection, CharacterSelection } from '@kangeikai/shared'
  import { buildCharacterManifest, resolvePieceUrl } from '$lib/character/character-pieces'
  import { extractPortrait } from '$lib/character/character-portrait'
  import { composeCharacterSheets } from '$lib/character/compose-character'
  import { isValidCharacterSelection, nearestVariant, randomCharacterSelection, stylesOf, variantsOf } from '@kangeikai/shared'
  import { onMount, untrack } from 'svelte'

  interface Props {
    selection: CharacterSelection
    onSave: (profile: CharacterProfile) => void
    onClose: () => void
  }

  const { selection, onSave, onClose }: Props = $props()

  const manifest = buildCharacterManifest()
  const outfitStyles = stylesOf(manifest.outfit)
  const hairstyleStyles = stylesOf(manifest.hairstyle)
  const accessoryStyles = stylesOf(manifest.accessory)

  const PREVIEW_DIRECTIONS: { direction: AvatarDirection, label: string }[] = [
    { direction: 'down', label: 'Front' },
    { direction: 'right', label: 'Side' },
    { direction: 'up', label: 'Back' },
  ]

  function pad(value: number): string {
    return value.toString().padStart(2, '0')
  }

  // Fall back to a fresh random selection if the incoming one no longer matches the bundled
  // pieces (e.g. a stale localStorage value from before an asset change) — better than a modal
  // that opens with a piece that resolves to nothing. Read once with `untrack` — `working` is an
  // editable copy the modal owns from here on, not a live binding to the `selection` prop.
  //
  // `selection` arrives as a reactive $state proxy (it's read off the caller's own $state), and
  // structuredClone() can't clone that directly (DataCloneError) — $state.snapshot() strips the
  // reactivity into a plain object first, which also makes the extra structuredClone unnecessary.
  const working = $state<CharacterSelection>(
    untrack(() => {
      const plainSelection = $state.snapshot(selection)
      return isValidCharacterSelection(plainSelection, manifest) ? plainSelection : randomCharacterSelection(manifest)
    }),
  )

  let previewDirection: AvatarDirection = $state('down')
  let previewUrl: string | undefined = $state()
  let currentIdleSheet: string | undefined
  let composeToken = 0
  let saving = $state(false)
  let saveError = $state(false)
  let dialog: HTMLDialogElement | undefined = $state()
  /** A press that started on the backdrop: only then does a click on it mean "close" (dragging a selection out of the box ends there too). */
  let pressedOnBackdrop = false

  async function updatePreviewFrame(): Promise<void> {
    if (!currentIdleSheet)
      return
    const token = composeToken
    const url = await extractPortrait(currentIdleSheet, previewDirection)
    if (token === composeToken)
      previewUrl = url
  }

  async function recompose(): Promise<void> {
    const token = ++composeToken
    const sheets = await composeCharacterSheets(working)
    if (token !== composeToken)
      return
    currentIdleSheet = sheets.idle
    await updatePreviewFrame()
  }

  // A native modal dialog: the browser traps Tab, makes the page behind inert and closes on Escape.
  // Focus goes back to whatever had it (the "Edit avatar" button) when the dialog goes away.
  onMount(() => {
    const opener = document.activeElement
    dialog?.showModal()
    void recompose()
    return () => {
      dialog?.close()
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus()
    }
  })

  function handleBackdropClick(event: MouseEvent): void {
    if (event.target === dialog && pressedOnBackdrop)
      onClose()
  }

  function rotate(direction: AvatarDirection): void {
    previewDirection = direction
    void updatePreviewFrame()
  }

  function setBody(style: number): void {
    working.body = style
    void recompose()
  }

  function setEyes(style: number): void {
    working.eyes = style
    void recompose()
  }

  function setOutfitStyle(style: number): void {
    working.outfit = { style, variant: nearestVariant(variantsOf(manifest.outfit, style), working.outfit.variant ?? 0) }
    void recompose()
  }

  function setOutfitVariant(variant: number): void {
    working.outfit = { ...working.outfit, variant }
    void recompose()
  }

  function setHairstyleStyle(style: number): void {
    working.hairstyle = { style, variant: nearestVariant(variantsOf(manifest.hairstyle, style), working.hairstyle.variant ?? 0) }
    void recompose()
  }

  function setHairstyleVariant(variant: number): void {
    working.hairstyle = { ...working.hairstyle, variant }
    void recompose()
  }

  function setAccessoryStyle(style: number | null): void {
    if (style === null) {
      working.accessory = null
    }
    else {
      const preferredVariant = working.accessory?.variant ?? 0
      working.accessory = { style, variant: nearestVariant(variantsOf(manifest.accessory, style), preferredVariant) }
    }
    void recompose()
  }

  function setAccessoryVariant(variant: number): void {
    if (working.accessory)
      working.accessory = { ...working.accessory, variant }
    void recompose()
  }

  function shuffle(): void {
    Object.assign(working, randomCharacterSelection(manifest))
    void recompose()
  }

  function outfitVariants(): number[] {
    return variantsOf(manifest.outfit, working.outfit.style)
  }

  function hairstyleVariants(): number[] {
    return variantsOf(manifest.hairstyle, working.hairstyle.style)
  }

  function accessoryVariants(): number[] {
    return working.accessory ? variantsOf(manifest.accessory, working.accessory.style) : []
  }

  /**
   * The accessory's display name (e.g. "dino snapback"), read back out of its filename since
   * the manifest itself only carries style/variant numbers. Any variant of the style has the
   * same name in its filename, so this resolves the first one rather than requiring a specific
   * variant to already be selected.
   */
  function accessoryLabel(style: number): string {
    const firstVariant = variantsOf(manifest.accessory, style)[0]
    const url = resolvePieceUrl('accessory', { style, variant: firstVariant })
    const match = url?.match(/accessory-\d+-(.+)-\d+\.png$/)
    return match ? match[1].replaceAll('-', ' ') : `Accessory ${pad(style)}`
  }

  async function handleSave(): Promise<void> {
    saving = true
    saveError = false
    try {
      const sheets = await composeCharacterSheets(working)
      onSave({ selection: $state.snapshot(working), sheets })
    }
    catch {
      saveError = true
    }
    finally {
      saving = false
    }
  }
</script>

<!-- The dialog is the only thing the backdrop click lands on; Escape is the browser's `close` event. -->
<dialog
  class='creator-overlay'
  aria-labelledby='creator-title'
  bind:this={dialog}
  onclose={onClose}
  onpointerdown={(event) => { pressedOnBackdrop = event.target === dialog }}
  onclick={handleBackdropClick}
>
  <div class='creator-modal'>
    <h2 id='creator-title'>Edit your avatar</h2>

    <div class='preview'>
      {#if previewUrl}
        <img src={previewUrl} alt='Avatar preview' class='preview-image' />
      {:else}
        <div class='preview-placeholder'></div>
      {/if}
      <div class='rotate-controls'>
        {#each PREVIEW_DIRECTIONS as { direction, label } (direction)}
          <button type='button' class:active={previewDirection === direction} aria-pressed={previewDirection === direction} onclick={() => rotate(direction)}>
            {label}
          </button>
        {/each}
      </div>
    </div>

    <div class='slots'>
      <label>
        Body
        <select value={working.body} onchange={e => setBody(Number(e.currentTarget.value))}>
          {#each manifest.body as style (style)}
            <option value={style}>Body {pad(style)}</option>
          {/each}
        </select>
      </label>

      <label>
        Eyes
        <select value={working.eyes} onchange={e => setEyes(Number(e.currentTarget.value))}>
          {#each manifest.eyes as style (style)}
            <option value={style}>Eyes {pad(style)}</option>
          {/each}
        </select>
      </label>

      <label>
        Outfit style
        <select value={working.outfit.style} onchange={e => setOutfitStyle(Number(e.currentTarget.value))}>
          {#each outfitStyles as style (style)}
            <option value={style}>Outfit {pad(style)}</option>
          {/each}
        </select>
      </label>
      <label>
        Outfit variant
        <select value={working.outfit.variant} onchange={e => setOutfitVariant(Number(e.currentTarget.value))}>
          {#each outfitVariants() as variant (variant)}
            <option value={variant}>{pad(variant)}</option>
          {/each}
        </select>
      </label>

      <label>
        Hairstyle style
        <select value={working.hairstyle.style} onchange={e => setHairstyleStyle(Number(e.currentTarget.value))}>
          {#each hairstyleStyles as style (style)}
            <option value={style}>Hairstyle {pad(style)}</option>
          {/each}
        </select>
      </label>
      <label>
        Hairstyle variant
        <select value={working.hairstyle.variant} onchange={e => setHairstyleVariant(Number(e.currentTarget.value))}>
          {#each hairstyleVariants() as variant (variant)}
            <option value={variant}>{pad(variant)}</option>
          {/each}
        </select>
      </label>

      <label>
        Accessory
        <select
          value={working.accessory ? working.accessory.style : ''}
          onchange={e => setAccessoryStyle(e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
        >
          <option value=''>None</option>
          {#each accessoryStyles as style (style)}
            <option value={style}>{accessoryLabel(style)}</option>
          {/each}
        </select>
      </label>
      {#if working.accessory}
        <label>
          Accessory variant
          <select value={working.accessory.variant} onchange={e => setAccessoryVariant(Number(e.currentTarget.value))}>
            {#each accessoryVariants() as variant (variant)}
              <option value={variant}>{pad(variant)}</option>
            {/each}
          </select>
        </label>
      {/if}
    </div>

    {#if saveError}
      <p class='save-error' role='alert'>Couldn't save your avatar. Try again.</p>
    {/if}

    <div class='actions'>
      <button type='button' class='btn btn-ghost' onclick={shuffle}>Shuffle</button>
      <div class='actions-right'>
        <button type='button' class='btn btn-ghost' onclick={onClose}>Cancel</button>
        <button type='button' class='btn btn-primary' disabled={saving} onclick={handleSave}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  </div>
</dialog>

<style>
  .creator-overlay {
    /* The UA centres a modal dialog with auto margins; keep that. */
    margin: auto;
    max-width: none;
    max-height: none;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--paper);
    overflow: visible;
  }

  .creator-overlay::backdrop {
    background: var(--scrim);
  }

  .creator-modal {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: min(420px, calc(100vw - var(--space-8)));
    max-height: calc(100vh - var(--space-8));
    overflow-y: auto;
    padding: var(--space-6);
    background: var(--ink-1);
    box-shadow: var(--shadow-block);
  }

  h2 {
    margin: 0;
    font-size: var(--text-title);
    font-weight: 600;
  }

  .preview {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
  }

  .preview-image {
    width: 64px;
    height: 128px;
    image-rendering: pixelated;
  }

  .preview-placeholder {
    width: 64px;
    height: 128px;
    background: var(--ink-0);
  }

  .rotate-controls {
    display: flex;
    gap: var(--space-2);
  }

  /* The direction in view is the pressed one: paper fill, like a pressed toggle. */
  .rotate-controls button {
    padding: var(--space-1) var(--space-3);
    border: 0;
    background: transparent;
    box-shadow: inset 0 0 0 2px var(--ink-3);
    color: var(--paper);
    font: inherit;
    font-size: var(--text-label);
    cursor: pointer;
  }

  .rotate-controls button.active {
    background: var(--paper);
    box-shadow: none;
    color: var(--ink-1);
  }

  .slots {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }

  label {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    font-size: var(--text-label);
    font-weight: 500;
  }

  select {
    padding: var(--space-2);
    font-size: var(--text-label);
  }

  .save-error {
    margin: 0;
    color: var(--busy-text);
    font-size: var(--text-label);
  }

  .actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .actions-right {
    display: flex;
    gap: var(--space-2);
  }
</style>
