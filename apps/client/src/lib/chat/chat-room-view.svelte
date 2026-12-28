<script lang='ts'>
  import type { ChatMessage } from '$lib/chat/chat-model'
  import ChatComposer from '$lib/chat/chat-composer.svelte'
  import { isNearBottom } from '$lib/chat/chat-model'

  interface Props {
    title: string
    messages: readonly ChatMessage[]
    onBack: () => void
    onSend: (text: string) => void
    /** Why the conversation cannot take messages right now, shown above the composer. */
    notice?: string
    sendDisabled?: boolean
  }

  const { title, messages, onBack, onSend, notice, sendDisabled = false }: Props = $props()

  let list = $state<HTMLElement>()
  // Whether the list was at the bottom before the last message landed: only then does it follow.
  let following = true

  // The length stops changing once the FIFO cap is reached, so the last message is what signals news.
  const lastId = $derived(messages.at(-1)?.id)

  $effect.pre(() => {
    void lastId
    void messages.length
    following = list ? isNearBottom(list) : true
  })

  $effect(() => {
    void lastId
    void messages.length
    if (list && following)
      list.scrollTop = list.scrollHeight
  })

  const timeOf = (timestamp: number): string => new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
</script>

<div class='room-view'>
  <div class='room-header'>
    <button type='button' class='room-back' aria-label='Back' title='Back' onclick={onBack}>&lt;</button>
    <h3 class='room-name'>{title}</h3>
  </div>
  <!-- Plain text only: a message is never parsed as HTML. -->
  <ol class='messages' bind:this={list} aria-label='Messages in {title}'>
    {#each messages as message (message.id)}
      <li class='message'>
        <span class='message-meta'>
          <span class='message-author'>{message.fromDisplayName}</span>
          <time class='message-time' datetime={new Date(message.timestamp).toISOString()}>{timeOf(message.timestamp)}</time>
        </span>
        <p class='message-text'>{message.text}</p>
      </li>
    {/each}
  </ol>
  {#if notice}
    <p class='room-notice' role='status'>{notice}</p>
  {/if}
  <ChatComposer {onSend} disabled={sendDisabled} />
</div>

<style>
  .room-view {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .room-header {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--ink-3);
  }

  .room-back {
    padding: var(--space-1) var(--space-2);
    border: 2px solid var(--ink-3);
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .room-back:hover {
    background: var(--ink-2);
  }

  .room-name {
    margin: 0;
    font-size: var(--text-body);
    font-weight: 600;
  }

  .messages {
    flex: 1;
    min-height: 0;
    margin: 0;
    padding: var(--space-2) var(--space-4);
    overflow-y: auto;
    list-style: none;
  }

  .room-notice {
    margin: 0;
    padding: var(--space-2) var(--space-4);
    border-top: 1px solid var(--ink-3);
    color: var(--busy-text);
    font-size: var(--text-label);
  }

  .message {
    padding: var(--space-1) 0;
  }

  .message-meta {
    display: flex;
    gap: var(--space-2);
    font-size: var(--text-label);
  }

  .message-author {
    font-weight: 600;
  }

  .message-time {
    color: var(--muted);
  }

  .message-text {
    margin: 0;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
</style>
