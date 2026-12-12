<script lang='ts'>
  import type { LandingMedia } from '$lib/landing/landing-content'
  import { mediaSources, stillSource } from '$lib/landing/landing-content'
  import { onMount } from 'svelte'

  /** The first thing on the page: its poster is requested with the HTML. Every other clip's poster waits until it is near the screen. */
  const { media, eager = false }: { media: LandingMedia, eager?: boolean } = $props()

  const sources = $derived(media.clip ? mediaSources(media.clip) : undefined)
  let video: HTMLVideoElement | undefined = $state()

  // Nothing is downloaded until a clip is close to the screen: the poster first (the `poster` attribute
  // has no lazy loading of its own), the video only once it is actually in view (`preload='none'`), and
  // it pauses again when it scrolls away. People who ask for less motion get the poster only (issue #242).
  onMount(() => {
    const element = video
    const clip = sources
    if (!element || !clip)
      return

    const stops: Array<() => void> = []

    if (!element.poster) {
      const near = new IntersectionObserver((entries) => {
        if (entries.some(entry => entry.isIntersecting)) {
          element.poster = clip.poster
          near.disconnect()
        }
      }, { rootMargin: '600px' })
      near.observe(element)
      stops.push(() => near.disconnect())
    }

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const visible = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting)
            void element.play().catch(() => {})
          else
            element.pause()
        }
      }, { threshold: 0.4 })
      visible.observe(element)
      stops.push(() => visible.disconnect())
    }

    return () => stops.forEach(stop => stop())
  })
</script>

{#if sources || media.still || import.meta.env.DEV}
  <div class='media'>
    {#if sources}
      <!-- WebM first (smaller), MP4 for the browsers that cannot play it. -->
      <video bind:this={video} poster={eager ? sources.poster : undefined} preload='none' muted loop playsinline aria-label={media.alt}>
        <source src={sources.webm} type='video/webm' />
        <source src={sources.mp4} type='video/mp4' />
      </video>
    {:else if media.still}
      <img src={stillSource(media.still)} alt={media.alt} loading='lazy' width='1280' height='720' />
    {:else}
      <!-- A dev fallback for a feature that has neither a clip nor a still: never on the public page. -->
      <div class='placeholder' role='img' aria-label={media.alt}>
        <span class='kind'>Video</span>
        <span class='caption'>{media.alt}</span>
      </div>
    {/if}
  </div>
{/if}

<style>
  .media {
    overflow: hidden;
    width: 100%;
    aspect-ratio: 16 / 9;
    background: var(--ink-1);
    box-shadow: var(--shadow-block);
  }

  video,
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    width: 100%;
    height: 100%;
    padding: var(--space-4);
    color: var(--muted);
    text-align: center;
  }

  .kind {
    padding: 2px var(--space-3);
    box-shadow: inset 0 0 0 1px var(--ink-3);
    color: var(--paper);
    font-size: var(--text-label);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .caption {
    max-width: 36ch;
    font-size: var(--text-label);
  }
</style>
