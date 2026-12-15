<script lang='ts'>
  import type { DeviceKind } from '$lib/av/devices/device-choice-store'
  import type { MediaFailureKind } from '$lib/av/devices/device-error'
  import type { DeviceOption } from '$lib/av/devices/device-list'
  import type { DeviceMenuContent } from '$lib/av/devices/device-menu-model'
  import type { PixelIconName } from '$lib/ui/pixel-icon.svelte'
  import { listDevices, watchDevices } from '$lib/av/devices/device-list'
  import { deviceMenuContent, deviceNoun } from '$lib/av/devices/device-menu-model'
  import PixelIcon from '$lib/ui/pixel-icon.svelte'
  import { onDestroy, tick } from 'svelte'

  interface Props {
    device: DeviceKind
    /** The text of the main part, which keeps toggling the device on and off. A stable noun, not the action. */
    label: string
    icon: PixelIconName
    /** Whether the device is on (`aria-pressed` of the main part); left out when it cannot be toggled. */
    pressed?: boolean
    /** Draws the device as off: red ground and a slashed icon. */
    off?: boolean
    /** The main part: off while busy, with no controls yet, or when the device cannot work at all. */
    toggleDisabled?: boolean
    /** The chevron: off while busy or with no controls, but open when the device failed, to say why. */
    menuDisabled: boolean
    title?: string
    failure: MediaFailureKind | undefined
    loadChoice: () => { audioinput?: string, videoinput?: string }
    /** Left out for a device that cannot be switched on or off (the speaker): the button is then just the menu. */
    onToggle?: () => void
    onSelect: (deviceId: string) => void | Promise<void>
  }

  const { device, label, icon, pressed, off = false, toggleDisabled, menuDisabled, title, failure, loadChoice, onToggle, onSelect }: Props = $props()

  const noun = $derived(deviceNoun(device))

  let open = $state(false)
  let options: DeviceOption[] = $state([])
  let root: HTMLDivElement | undefined = $state()
  let chevron: HTMLButtonElement | undefined = $state()
  let stopWatching: (() => void) | undefined

  const content: DeviceMenuContent = $derived(deviceMenuContent({ options, choice: loadChoice(), device, failure }))

  async function refresh(): Promise<void> {
    options = await listDevices(device)
  }

  async function openMenu(): Promise<void> {
    open = true
    await refresh()
    stopWatching?.()
    stopWatching = watchDevices(() => void refresh())
    await tick()
    focusItem(0)
  }

  function closeMenu(restoreFocus = false): void {
    open = false
    stopWatching?.()
    stopWatching = undefined
    if (restoreFocus)
      chevron?.focus()
  }

  function items(): HTMLButtonElement[] {
    return root ? [...root.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')] : []
  }

  function focusItem(index: number): void {
    const list = items()
    if (list.length === 0)
      return
    // The current device first, so opening and pressing Enter keeps what is selected.
    const current = list.findIndex(item => item.getAttribute('aria-checked') === 'true')
    list[index === 0 && current > 0 ? current : (index + list.length) % list.length]?.focus()
  }

  function handleMenuKeydown(event: KeyboardEvent): void {
    const list = items()
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      list[(at + 1) % list.length]?.focus()
    }
    else if (event.key === 'ArrowUp') {
      event.preventDefault()
      list[(at - 1 + list.length) % list.length]?.focus()
    }
    else if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu(true)
    }
    else if (event.key === 'Tab') {
      closeMenu()
    }
  }

  function handleWindowPointerdown(event: PointerEvent): void {
    if (open && root && !root.contains(event.target as Node))
      closeMenu()
  }

  async function choose(deviceId: string): Promise<void> {
    closeMenu(true)
    await onSelect(deviceId)
  }

  // Busy turns the menu off while it is open.
  $effect(() => {
    if (menuDisabled && open)
      closeMenu()
  })

  onDestroy(() => stopWatching?.())
</script>

<svelte:window onpointerdown={handleWindowPointerdown} />

<div class='split' bind:this={root}>
  {#if onToggle}
    <button type='button' class='main' class:off aria-pressed={pressed} disabled={toggleDisabled} {title} onclick={onToggle}>
      <PixelIcon name={icon} {off} />{label}
    </button>
  {/if}
  <button
    type='button'
    class='chevron'
    class:solo={!onToggle}
    aria-label={`Choose ${noun}`}
    aria-haspopup='menu'
    aria-expanded={open}
    disabled={menuDisabled}
    {title}
    bind:this={chevron}
    onclick={() => (open ? closeMenu() : void openMenu())}
  >
    {#if !onToggle}<PixelIcon name={icon} />{label}{/if} ▾
  </button>
  {#if open}
    <!-- Keys are handled on the menu itself: it only takes them while one of its items has focus. -->
    <div class='menu' role='menu' aria-label={`${noun} devices`} tabindex='-1' onkeydown={handleMenuKeydown}>
      {#if content.kind === 'devices'}
        {#each content.entries as entry (entry.deviceId)}
          <button type='button' role='menuitemradio' aria-checked={entry.current} onclick={() => void choose(entry.deviceId)}>
            <span class='mark' aria-hidden='true'>{entry.current ? '✓' : ''}</span>{entry.label}
          </button>
        {/each}
      {:else}
        <p class='note' role='status'>{content.text}</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .split {
    position: relative;
    display: flex;
  }

  .split > button {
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

  .chevron {
    padding-inline: var(--space-2) !important;
    border-left: 2px solid var(--ink-1) !important;
  }

  .chevron.solo {
    padding-inline: var(--space-3) !important;
    border-left: none !important;
  }

  .split > button:hover:not(:disabled) {
    background: var(--ink-2);
  }

  /* A device that is off: red ground; the icon carries the slash. */
  .main.off {
    background: var(--busy-ground);
  }

  .split > button:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .menu {
    position: absolute;
    bottom: calc(100% + var(--space-4));
    left: 0;
    z-index: 31;
    display: flex;
    min-width: 220px;
    max-width: 320px;
    flex-direction: column;
    padding: var(--space-1);
    background: var(--ink-1);
    box-shadow: var(--shadow-block);
    color: var(--paper);
  }

  .menu button {
    display: flex;
    gap: var(--space-2);
    padding: var(--space-2);
    border: none;
    background: transparent;
    color: inherit;
    cursor: pointer;
    font: inherit;
    text-align: left;
  }

  .menu button:hover,
  .menu button:focus-visible {
    background: var(--ink-3);
  }

  .mark {
    width: 1em;
    flex: none;
  }

  .note {
    margin: 0;
    padding: var(--space-2);
    color: var(--muted);
    font-size: var(--text-label);
  }
</style>
