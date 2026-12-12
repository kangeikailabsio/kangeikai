<script lang='ts'>
  import type { AvatarSpriteType } from '@kangeikai/shared'
  import avatarManIdleUrl from '$lib/assets/sprites/avatar-man-idle.png?url'
  import avatarWomanIdleUrl from '$lib/assets/sprites/avatar-woman-idle.png?url'

  /** Frame size mirrors office-scene.ts's AVATAR_FRAME_SIZE. */
  const FRAME_WIDTH = 32
  const FRAME_HEIGHT = 64

  interface Props {
    /** Absent only against a server too old to send it — then the initial stands in. */
    spriteType?: AvatarSpriteType
    name: string
    /** How much of the 64px frame to show, in CSS px: the whole body by default, a bust when smaller. */
    height?: number
    /** Where the shown part starts in the frame, in CSS px from its top. */
    offsetY?: number
  }

  const { spriteType, name, height = FRAME_HEIGHT, offsetY = 0 }: Props = $props()

  const AVATAR_IDLE_URL: Record<AvatarSpriteType, string> = {
    man: avatarManIdleUrl,
    woman: avatarWomanIdleUrl,
  }

  /** First frame of the "down" (idle, facing the camera) range — avatar.ts's AVATAR_FRAME_RANGES.down.start — a standing-still portrait, not a walk-cycle frame. */
  const ICON_FRAME_INDEX = 18

  const initial = $derived(name.trim().charAt(0).toUpperCase() || '?')
</script>

{#if spriteType}
  <div
    class='icon'
    style:background-image='url({AVATAR_IDLE_URL[spriteType]})'
    style:height='{height}px'
    style:background-position='-{ICON_FRAME_INDEX * FRAME_WIDTH}px -{offsetY}px'
  ></div>
{:else}
  <div class='icon initial' style:height='{height}px'>{initial}</div>
{/if}

<style>
  /* Whole CSS px at 1:1 with the 32x64 frame: an integer mapping is what keeps `pixelated` crisp. */
  .icon { width: 32px; background-repeat: no-repeat; image-rendering: pixelated; flex-shrink: 0; }
  .initial { display: flex; align-items: center; justify-content: center; background: var(--ink-3); color: var(--paper); font-size: var(--text-title); font-weight: 600; }
</style>
