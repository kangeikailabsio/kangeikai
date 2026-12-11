<script lang='ts'>
  interface Props {
    id: string
    label: string
    type?: 'text' | 'email' | 'password'
    autocomplete: 'name' | 'email' | 'current-password' | 'new-password'
    value: string
    error?: string
    disabled?: boolean
    hint?: string
  }

  let { id, label, type = 'text', autocomplete, value = $bindable(), error, disabled = false, hint }: Props = $props()

  const describedBy = $derived([error ? `${id}-error` : undefined, hint ? `${id}-hint` : undefined].filter(Boolean).join(' ') || undefined)
</script>

<div class='field'>
  <label for={id}>{label}</label>
  <input {id} {type} {autocomplete} {disabled} bind:value aria-invalid={error ? 'true' : undefined} aria-describedby={describedBy} />
  {#if hint && !error}
    <span class='hint' id='{id}-hint'>{hint}</span>
  {/if}
  {#if error}
    <span class='error' id='{id}-error'>{error}</span>
  {/if}
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  label {
    font-weight: 500;
  }

  .hint {
    color: var(--muted);
    font-size: var(--text-label);
  }

  .error {
    color: var(--busy-text);
    font-size: var(--text-label);
  }
</style>
