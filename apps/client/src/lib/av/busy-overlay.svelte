<script lang='ts'>
  interface Props {
    active: boolean
  }

  const { active }: Props = $props()
</script>

{#if active}
  <div class='busy-overlay' aria-hidden='true'></div>
{/if}

<style>
  .busy-overlay {
    position: absolute;
    inset: 0;
    z-index: 20;
    background: rgb(20 25 37 / 45%);
    pointer-events: auto;
  }
</style>
