<script lang='ts'>
  import type { Snippet } from 'svelte'
  import GoogleButton from '$lib/auth/google-button.svelte'
  import Spinner from '$lib/ui/spinner.svelte'

  interface Props {
    submitLabel: string
    pendingLabel: string
    /** Shown while a request is in flight; the integration issue (#232) drives it. */
    pending?: boolean
    /** A server-side failure to show above the button; the integration issue (#232) drives it. */
    formError?: string
    onsubmit: () => void
    ongoogle?: () => void
    fields: Snippet
  }

  const { submitLabel, pendingLabel, pending = false, formError = '', onsubmit, ongoogle, fields }: Props = $props()
</script>

<form
  novalidate
  onsubmit={(event) => {
    event.preventDefault()
    onsubmit()
  }}
>
  {@render fields()}

  {#if formError}
    <p class='form-error' role='alert'>{formError}</p>
  {/if}

  <button class='btn btn-primary' type='submit' disabled={pending}>
    {#if pending}
      <Spinner />
      {pendingLabel}
    {:else}
      {submitLabel}
    {/if}
  </button>
</form>

<div class='divider' aria-hidden='true'><span>or</span></div>

<GoogleButton onclick={ongoogle} disabled={pending} />

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .form-error {
    padding: var(--space-3);
    background: var(--busy-ground);
    color: var(--paper);
    font-size: var(--text-label);
  }

  .divider {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    color: var(--muted);
    font-size: var(--text-label);
  }

  .divider::before,
  .divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--ink-3);
  }
</style>
