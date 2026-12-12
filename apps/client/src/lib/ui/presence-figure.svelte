<script lang='ts'>
  import type { Presence } from '$lib/ui/presence-figure'
  import { FIGURE_BODY, FIGURE_SIZE, presenceBar } from '$lib/ui/presence-figure'

  /**
   * One person's presence, drawn as a small pixel figure (DESIGN.md, "Isotype"). Decorative: the
   * row it sits in names the person and says "Busy", so it is hidden from assistive technology.
   * Shown at exactly twice its grid (14×24px): never scaled to a fraction, never animated.
   */
  interface Props {
    presence: Presence
  }

  const { presence }: Props = $props()

  const bar = $derived(presenceBar(presence))
</script>

<svg
  class='presence-figure'
  class:busy={presence === 'busy'}
  viewBox='0 0 {FIGURE_SIZE.columns} {FIGURE_SIZE.rows}'
  aria-hidden='true'
  focusable='false'
>
  {#each FIGURE_BODY as [x, y, width, height], index (index)}
    <rect {x} {y} {width} {height} />
  {/each}
  {#each bar as [x, y, width, height], index (index)}
    <rect class='bar' {x} {y} {width} {height} />
  {/each}
</svg>

<style>
  .presence-figure {
    flex: 0 0 auto;
    width: 14px;
    height: 24px;
    fill: var(--present);
    shape-rendering: crispEdges;
  }

  .presence-figure.busy {
    fill: var(--busy);
  }

  .bar {
    fill: var(--paper);
  }
</style>
