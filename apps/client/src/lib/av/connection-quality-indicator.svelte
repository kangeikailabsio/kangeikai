<script lang='ts'>
  import type { ConnectionQuality } from 'livekit-client'
  import { connectionQualityDisplayState } from '$lib/av/connection-quality-display-state.svelte'

  interface Props {
    quality: ConnectionQuality
  }

  const { quality }: Props = $props()

  /** Collapses LiveKit's 5-value enum to the simple good/poor/lost/unknown read the issue asked for — no bitrate/packet-loss numbers. */
  const LABELS: Record<ConnectionQuality, string> = {
    excellent: 'Good connection',
    good: 'Good connection',
    poor: 'Poor connection',
    lost: 'Connection lost',
    unknown: 'Checking connection…',
  }
</script>

{#if connectionQualityDisplayState.enabled}
  <div class='connection-quality-indicator'>
    <span class='dot' class:poor={quality === 'poor'} class:lost={quality === 'lost'} class:unknown={quality === 'unknown'}></span>
    {LABELS[quality]}
  </div>
{/if}

<style>
  .connection-quality-indicator {
    position: fixed;
    top: 48px;
    right: var(--space-4);
    z-index: 30;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    background: var(--ink-1);
    color: var(--paper);
    font-size: var(--text-label);
  }

  .dot {
    width: 8px;
    height: 8px;
    background: var(--present);
    flex-shrink: 0;
  }

  .dot.poor {
    background: var(--caution);
  }

  .dot.lost {
    background: var(--busy);
  }

  .dot.unknown {
    background: var(--idle);
  }
</style>
