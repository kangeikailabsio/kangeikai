<script lang='ts'>
  import { canSend, composerHeight, composerKeyAction } from '$lib/chat/chat-model'
  import { CHAT_MAX_MESSAGE_LENGTH } from '@kangeikai/shared'
  import { tick } from 'svelte'

  interface Props {
    onSend: (text: string) => void
    /** Locks the field and Send (a private conversation that cannot take messages); the draft stays. */
    disabled?: boolean
  }

  const { onSend, disabled = false }: Props = $props()

  let text = $state('')
  let field = $state<HTMLTextAreaElement>()

  /** Grows the field with its content, from one line to `CHAT_TEXTAREA_MAX_LINES`, then it scrolls inside. */
  function resize(): void {
    if (!field)
      return
    const style = getComputedStyle(field)
    const lineHeight = Number.parseFloat(style.lineHeight)
    const paddingY = Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom) + Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.borderBottomWidth)
    field.style.height = 'auto'
    const { height, scrollable } = composerHeight({ scrollHeight: field.scrollHeight, lineHeight, paddingY })
    field.style.height = `${height}px`
    field.style.overflowY = scrollable ? 'auto' : 'hidden'
  }

  function submit(): void {
    if (disabled || !canSend(text))
      return
    onSend(text)
    text = ''
    void tick().then(resize)
  }

  function onSubmit(event: SubmitEvent): void {
    event.preventDefault()
    submit()
  }

  function onKeydown(event: KeyboardEvent): void {
    const action = composerKeyAction(event, text)
    if (action === 'default')
      return
    event.preventDefault()
    if (action === 'send')
      submit()
  }
</script>

<form class='composer' onsubmit={onSubmit}>
  <textarea
    bind:this={field}
    bind:value={text}
    class='composer-field'
    rows='1'
    maxlength={CHAT_MAX_MESSAGE_LENGTH}
    {disabled}
    aria-label='Message'
    placeholder='Write a message'
    oninput={resize}
    onkeydown={onKeydown}
  ></textarea>
  <button type='submit' class='composer-send' disabled={disabled || !canSend(text)}>Send</button>
</form>

<style>
  .composer {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border-top: 1px solid var(--ink-3);
  }

  .composer-field {
    box-sizing: border-box;
    width: 100%;
    padding: var(--space-2);
    border: 2px solid var(--ink-3);
    background: var(--ink-0);
    color: var(--paper);
    font: inherit;
    line-height: 1.4;
    overflow-y: hidden;
    resize: none;
  }

  .composer-field:disabled {
    background: var(--ink-2);
    color: var(--muted);
    cursor: not-allowed;
  }

  .composer-field:focus-visible {
    outline: 2px solid var(--focus);
  }

  .composer-send {
    width: 100%;
    padding: var(--space-2) var(--space-4);
    border: 2px solid var(--ink-3);
    background: var(--ochre);
    color: var(--ink-0);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .composer-send:disabled {
    background: var(--ink-2);
    color: var(--muted);
    cursor: default;
  }
</style>
