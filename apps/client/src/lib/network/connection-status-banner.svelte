<script lang='ts'>
  import type { ConnectionState } from './room-connection'

  interface Props {
    state: ConnectionState
  }

  const { state }: Props = $props()
</script>

{#if state === 'connecting'}
  <div class='status connecting' role='status'>Reconnecting…</div>
{:else if state === 'replaced'}
  <div class='status disconnected' role='alert'>This account joined from another tab or device. Refresh the page to take over again.</div>
{:else if state === 'disconnected'}
  <div class='status disconnected' role='alert'>You were disconnected. Refresh the page to reconnect.</div>
{/if}

<style>
  .status {
    position: fixed;
    top: var(--space-4);
    left: 50%;
    z-index: 40;
    padding: var(--space-3) var(--space-6);
    box-shadow: var(--shadow-block);
    color: var(--paper);
    pointer-events: none;
    transform: translateX(-50%);
  }

  .connecting {
    background: var(--ink-2);
  }

  .disconnected {
    background: var(--busy-ground);
  }
</style>
