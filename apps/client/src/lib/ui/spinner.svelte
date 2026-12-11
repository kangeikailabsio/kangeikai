<script lang='ts'>
  /**
   * The one loading spinner: a ring whose top segment turns. Size, ring and colours are set per use so
   * it fits a button, a video tile or a full screen. Purely decorative: the surrounding text says what
   * is loading, so it is hidden from assistive technology.
   */
  interface Props {
    /** Outer size in px. */
    size?: number
    /** Ring thickness in px. */
    thickness?: number
    /** Colour of the still part of the ring. */
    track?: string
    /** Colour of the turning segment. */
    head?: string
    /** Seconds per turn. */
    period?: number
    /** Extra class names, for a caller (or a test) that needs to find this spinner. */
    class?: string
  }

  const {
    size = 14,
    thickness = 2,
    track = 'color-mix(in srgb, currentcolor 35%, transparent)',
    head = 'currentcolor',
    period = 0.8,
    class: className = '',
  }: Props = $props()
</script>

<span
  class='spinner {className}'
  aria-hidden='true'
  style:--size='{size}px'
  style:--thickness='{thickness}px'
  style:--track={track}
  style:--head={head}
  style:--period='{period}s'
></span>

<style>
  .spinner {
    display: inline-block;
    flex: 0 0 auto;
    width: var(--size);
    height: var(--size);
    border: var(--thickness) solid var(--track);
    border-top-color: var(--head);
    border-radius: 50%;
    animation: turn var(--period) linear infinite;
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }

  /* Still turning (it means "busy"), but slowly. */
  @media (prefers-reduced-motion: reduce) {
    .spinner {
      animation-duration: calc(var(--period) * 3);
    }
  }
</style>
