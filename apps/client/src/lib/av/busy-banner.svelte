<script lang='ts'>
  interface Props {
    active: boolean
  }

  const { active }: Props = $props()
</script>

{#if active}
  <div class='busy-banner' role='status' aria-live='polite'>You're busy</div>
{/if}

<style>
  .busy-banner {
    position: absolute;
    top: var(--space-4);
    left: 50%;
    z-index: 21;
    padding: var(--space-2) var(--space-4);
    background: var(--busy-ground);
    box-shadow: var(--shadow-block);
    color: var(--paper);
    font-weight: 600;
    pointer-events: none;
    transform: translateX(-50%);
  }
</style>
