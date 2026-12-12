<script lang='ts'>
  import type { IsotypeLine } from '$lib/people/isotype'
  import { FIGURES_PER_ROW } from '$lib/people/isotype'
  import PresenceFigure from '$lib/ui/presence-figure.svelte'

  /**
   * Who is where, as a picture chart (DESIGN.md, "Isotype"): a line per place with a figure per
   * person. Not interactive: the rows of the list below open the profiles. Each line reads as text
   * ("Kitchen, 3 people") and its figures are hidden from assistive technology.
   */
  interface Props {
    lines: readonly IsotypeLine[]
  }

  const { lines }: Props = $props()

  const spoken = (line: IsotypeLine): string => `${line.group}, ${line.count} ${line.count === 1 ? 'person' : 'people'}`
</script>

{#if lines.length > 0}
  <ul class='isotype-block stepped' style:--figures-per-row={FIGURES_PER_ROW}>
    {#each lines as line (line.group)}
      <li class='line'>
        <span class='visually-hidden'>{spoken(line)}</span>
        <span class='heading' aria-hidden='true'>
          <span class='place'>{line.group}</span>
          <span class='count'>{line.count}</span>
        </span>
        <span class='figures' aria-hidden='true'>
          {#each line.figures as presence, index (index)}
            <PresenceFigure {presence} />
          {/each}
          {#if line.hidden > 0}
            <span class='more'>+{line.hidden}</span>
          {/if}
        </span>
      </li>
    {/each}
  </ul>
{/if}

<style>
  /* In the rail, 12px in from its edges; 12px of its own padding. Ink 2 on the rail's Ink 1 is the separation from the list. */
  .isotype-block {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: var(--space-3);
    padding: var(--space-3);
    background: var(--ink-2);
    list-style: none;
  }

  .heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
    margin-bottom: var(--space-1);
    font-size: var(--text-label);
    font-weight: 500;
    line-height: 1.4;
  }

  .place {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .count {
    flex-shrink: 0;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  /* Fixed columns, so the cap of three rows is exact: 14px figures with a 4px gap. */
  .figures {
    display: grid;
    grid-template-columns: repeat(var(--figures-per-row), 14px);
    gap: var(--space-1);
  }

  /* The "+N" takes the last two slots of the last row. */
  .more {
    grid-column: span 2;
    align-self: center;
    color: var(--muted);
    font-size: var(--text-label);
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
