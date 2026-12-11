<script lang='ts'>
  import type { ScreenShareQualityTier } from '$lib/av/screen-share-quality'
  import { SCREEN_SHARE_QUALITY_LABELS, SCREEN_SHARE_QUALITY_TIERS } from '$lib/av/screen-share-quality'
  import { untrack } from 'svelte'

  interface Props {
    /** Pre-selected tier — the last saved choice (issue #111's grill: always pre-filled, never blank). */
    selected: ScreenShareQualityTier
    /** Pre-checked "share audio too" state — the last saved choice (issue #113). */
    audioSelected: boolean
    onConfirm: (tier: ScreenShareQualityTier, shareAudio: boolean) => void
    onCancel: () => void
  }

  const { selected, audioSelected, onConfirm, onCancel }: Props = $props()

  // Deliberately a one-time seed, not a mirror: the popover is recreated fresh each time it
  // opens, and its own radio/checkbox choices are meant to become independent local state from
  // there — not track further changes to `selected`/`audioSelected` while it's open. `untrack`
  // says so explicitly instead of leaving it to look like a forgotten `$derived`.
  let choice: ScreenShareQualityTier = $state(untrack(() => selected))
  let shareAudio: boolean = $state(untrack(() => audioSelected))

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      onCancel()
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div class='popover' role='dialog' aria-label='Screen share quality'>
  <fieldset>
    <legend>Share quality</legend>
    {#each SCREEN_SHARE_QUALITY_TIERS as tier (tier)}
      <label>
        <input type='radio' name='screen-share-quality' value={tier} checked={choice === tier} onchange={() => (choice = tier)} />
        {SCREEN_SHARE_QUALITY_LABELS[tier]}
      </label>
    {/each}
  </fieldset>
  <label>
    <input type='checkbox' checked={shareAudio} onchange={event => (shareAudio = event.currentTarget.checked)} />
    Share audio too
  </label>
  <div class='actions'>
    <button type='button' class='btn btn-ghost' onclick={onCancel}>Cancel</button>
    <button type='button' class='btn btn-primary' onclick={() => onConfirm(choice, shareAudio)}>Share</button>
  </div>
</div>

<style>
  .popover {
    position: fixed;
    bottom: 76px;
    left: 50%;
    z-index: 31;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    background: var(--ink-1);
    box-shadow: var(--shadow-block);
    color: var(--paper);
    transform: translateX(-50%);
  }

  fieldset {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    border: none;
  }

  legend {
    padding: 0 0 var(--space-1);
    font-weight: 600;
  }

  label {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    cursor: pointer;
  }

  input[type='radio'] {
    accent-color: var(--ochre);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
