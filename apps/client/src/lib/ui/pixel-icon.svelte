<script lang='ts' module>
  export type PixelIconName = 'microphone' | 'camera' | 'speaker' | 'screen' | 'busy' | 'people' | 'reaction' | 'chat'

  /** [x, y, width, height] cells on a 12×12 grid. */
  type Cells = readonly (readonly [number, number, number, number])[]

  const GLYPHS: Record<PixelIconName, Cells> = {
    microphone: [[4, 0, 4, 7], [2, 5, 1, 3], [9, 5, 1, 3], [3, 8, 6, 1], [5, 9, 2, 2], [3, 11, 6, 1]],
    camera: [[0, 3, 8, 6], [8, 5, 1, 2], [9, 4, 1, 4], [10, 3, 2, 6]],
    speaker: [[0, 4, 3, 4], [3, 3, 1, 6], [4, 2, 1, 8], [5, 1, 1, 10], [7, 4, 1, 4], [9, 2, 1, 8]],
    screen: [[0, 1, 12, 1], [0, 8, 12, 1], [0, 1, 1, 8], [11, 1, 1, 8], [5, 9, 2, 1], [3, 10, 6, 1]],
    busy: [[2, 0, 8, 1], [2, 11, 8, 1], [0, 2, 1, 8], [11, 2, 1, 8], [1, 1, 1, 1], [10, 1, 1, 1], [1, 10, 1, 1], [10, 10, 1, 1], [3, 5, 6, 2]],
    // Two isotype figures.
    people: [[1, 1, 2, 2], [0, 3, 4, 4], [0, 7, 1, 4], [3, 7, 1, 4], [8, 1, 2, 2], [7, 3, 4, 4], [7, 7, 1, 4], [10, 7, 1, 4]],
    // Smiley face outline.
    reaction: [[2, 0, 8, 1], [2, 11, 8, 1], [0, 2, 1, 8], [11, 2, 1, 8], [1, 1, 1, 1], [10, 1, 1, 1], [1, 10, 1, 1], [10, 10, 1, 1], [3, 4, 2, 2], [7, 4, 2, 2], [3, 7, 1, 1], [8, 7, 1, 1], [4, 8, 4, 1]],
    // Speech bubble with a tail at the bottom left.
    chat: [[0, 1, 12, 1], [0, 8, 12, 1], [0, 1, 1, 8], [11, 1, 1, 8], [2, 9, 1, 1], [1, 10, 1, 1], [3, 4, 6, 1], [3, 6, 4, 1]],
  }

  /** The slash across a device that is off. */
  const SLASH: Cells = Array.from({ length: 11 }, (_, index) => [index, index, 2, 1] as const)
</script>

<script lang='ts'>
  /**
   * A small icon drawn in pixels, in the current text colour. Decorative: the button it sits in
   * carries the name, so it is hidden from assistive technology.
   */
  interface Props {
    name: PixelIconName
    /** Draws the slash of a device that is off. */
    off?: boolean
  }

  const { name, off = false }: Props = $props()

  const cells = $derived(off ? [...GLYPHS[name], ...SLASH] : GLYPHS[name])
</script>

<svg class='pixel-icon' viewBox='0 0 12 12' aria-hidden='true' focusable='false'>
  {#each cells as [x, y, width, height], index (index)}
    <rect {x} {y} {width} {height} />
  {/each}
</svg>

<style>
  .pixel-icon {
    flex: 0 0 auto;
    width: 12px;
    height: 12px;
    fill: currentcolor;
    shape-rendering: crispEdges;
  }
</style>
