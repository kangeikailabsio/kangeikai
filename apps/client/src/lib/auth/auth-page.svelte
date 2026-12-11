<script lang='ts'>
  import type { Snippet } from 'svelte'

  const { title, children, footer }: { title: string, children: Snippet, footer: Snippet } = $props()
</script>

<svelte:head>
  <title>{title} — Kangeikai</title>
  <meta name='robots' content='noindex' />
</svelte:head>

<div class='page'>
  <a class='brand' href='/'>Kangeikai</a>
  <main class='card'>
    <h1>{title}</h1>
    {@render children()}
  </main>
  <p class='footer'>{@render footer()}</p>
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-4);
    min-height: 100dvh;
    padding: var(--space-6) var(--space-4);
    background: var(--ink-0);
  }

  .brand {
    color: var(--paper);
    font-size: var(--text-title);
    font-weight: 600;
    text-decoration: none;
  }

  .brand:hover {
    text-decoration: underline;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 380px;
    max-width: 100%;
    padding: var(--space-6);
    background: var(--ink-1);
    box-shadow: var(--shadow-block);
  }

  h1 {
    font-size: var(--text-title);
    font-weight: 600;
  }

  .footer {
    color: var(--muted);
  }
</style>
