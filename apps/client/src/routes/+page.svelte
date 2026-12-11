<script lang='ts'>
  import { FEATURES, GITHUB_URL, HERO, LICENSE_URL, mediaSources, STEPS } from '$lib/landing/landing-content'
  import LandingMedia from '$lib/landing/landing-media.svelte'

  const title = 'Kangeikai — a virtual office you can walk around in'
  // The hero's poster is what the browser paints first: ask for it right away instead of when the markup is reached.
  const heroPoster = HERO.media.clip ? mediaSources(HERO.media.clip).poster : undefined
  const description = 'Open-source virtual office: move your avatar across a shared 2D map and talk by voice and video to whoever is nearby.'
</script>

<svelte:head>
  {#if heroPoster}
    <link rel='preload' as='image' href={heroPoster} fetchpriority='high' />
  {/if}
  <title>{title}</title>
  <meta name='description' content={description} />
  <meta property='og:type' content='website' />
  <meta property='og:title' content={title} />
  <meta property='og:description' content={description} />
  <meta name='twitter:card' content='summary' />
</svelte:head>

<div class='landing'>
  <header class='bar'>
    <a class='brand' href='/'>Kangeikai</a>
    <nav class='actions' aria-label='Account'>
      <a class='btn btn-ghost' href='/sign-in'>Sign in</a>
      <a class='btn btn-primary' href='/sign-up'>Sign up</a>
    </nav>
  </header>

  <main>
    <section class='hero'>
      <h1>{HERO.headline}</h1>
      <p class='lead'>{HERO.subheadline}</p>
      <div class='cta'>
        <a class='btn btn-primary btn-large' href='/sign-up'>Sign up</a>
        <a class='btn btn-ghost btn-large' href='/sign-in'>Sign in</a>
      </div>
      <div class='hero-media'>
        <LandingMedia media={HERO.media} eager />
      </div>
    </section>

    <section class='section' aria-labelledby='features-title'>
      <h2 id='features-title'>Everything you need to feel in the same room</h2>
      <ul class='features'>
        {#each FEATURES as feature (feature.id)}
          <li class='feature'>
            <LandingMedia media={feature.media} />
            <h3>{feature.title}</h3>
            <p>{feature.description}</p>
          </li>
        {/each}
      </ul>
    </section>

    <section class='section' aria-labelledby='how-title'>
      <h2 id='how-title'>How it works</h2>
      <ol class='steps'>
        {#each STEPS as step}
          <li>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
          </li>
        {/each}
      </ol>
    </section>

    <section class='section final' aria-labelledby='final-title'>
      <h2 id='final-title'>Ready to step in?</h2>
      <div class='cta'>
        <a class='btn btn-primary btn-large' href='/sign-up'>Sign up</a>
        <a class='btn btn-ghost btn-large' href='/sign-in'>Sign in</a>
      </div>
    </section>
  </main>

  <footer class='footer'>
    <span>歓迎会 · Kangeikai</span>
    <span class='links'>
      <a href={GITHUB_URL}>GitHub</a>
      <a href={LICENSE_URL}>AGPL-3.0</a>
    </span>
  </footer>
</div>

<style>
  .landing {
    min-height: 100dvh;
    background: var(--ink-0);
  }

  .bar,
  main,
  .footer {
    width: 100%;
    max-width: 1100px;
    margin: 0 auto;
    padding-right: var(--space-4);
    padding-left: var(--space-4);
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: var(--space-4);
    padding-bottom: var(--space-4);
  }

  .brand {
    color: var(--paper);
    font-size: var(--text-title);
    font-weight: 600;
    text-decoration: none;
  }

  .actions,
  .cta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
  }

  .hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-6);
    padding: var(--space-12) 0 var(--space-8);
    text-align: center;
  }

  h1 {
    max-width: 18ch;
    font-size: clamp(var(--text-headline), 6vw, var(--text-display));
    font-weight: 600;
    letter-spacing: -0.01em;
    line-height: 1.1;
  }

  .lead {
    max-width: 60ch;
    color: var(--muted);
    font-size: var(--text-lead);
  }

  .hero .cta {
    justify-content: center;
  }

  .hero-media {
    width: 100%;
    max-width: 880px;
    margin-top: var(--space-4);
  }

  .section {
    padding: var(--space-12) 0;
  }

  h2 {
    margin-bottom: var(--space-8);
    font-size: clamp(var(--text-title), 4vw, var(--text-headline));
    font-weight: 600;
    text-align: center;
  }

  h3 {
    margin: var(--space-3) 0 var(--space-2);
    font-size: var(--text-lead);
    font-weight: 600;
  }

  .features {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
    gap: var(--space-8) var(--space-6);
    list-style: none;
  }

  .feature p,
  .steps p {
    color: var(--muted);
  }

  .steps {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
    gap: var(--space-6);
    padding-left: 0;
    counter-reset: step;
    list-style: none;
  }

  .steps li {
    padding: var(--space-6);
    background: var(--ink-1);
    counter-increment: step;
  }

  /* The step number as a square pixel block. */
  .steps li::before {
    content: counter(step);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    background: var(--ink-3);
    font-size: var(--text-label);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .final {
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .final h2 {
    margin-bottom: var(--space-6);
  }

  .footer {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;
    padding-top: var(--space-6);
    padding-bottom: var(--space-8);
    border-top: 1px solid var(--ink-3);
    color: var(--muted);
    font-size: var(--text-label);
  }

  .links {
    display: flex;
    gap: var(--space-4);
  }

  .links a {
    color: var(--paper);
  }

  .links a:hover {
    color: var(--ochre);
  }
</style>
