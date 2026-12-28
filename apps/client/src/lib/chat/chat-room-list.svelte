<script lang='ts'>
  import type { ChatRoomKey, ChatRoomSummary } from '$lib/chat/chat-model'
  import { roomTitle } from '$lib/chat/chat-model'

  interface Props {
    rooms: readonly ChatRoomSummary[]
    onOpen: (key: ChatRoomKey) => void
  }

  const { rooms, onOpen }: Props = $props()
</script>

<ul class='room-list'>
  {#each rooms as room (room.key)}
    <li>
      <button type='button' class='room-row' onclick={() => onOpen(room.key)}>
        <span class='room-title'>{roomTitle(room.key)}</span>
        {#if room.lastMessage}
          <span class='room-preview'>{room.lastMessage.fromDisplayName}: {room.lastMessage.text}</span>
        {/if}
      </button>
    </li>
  {/each}
</ul>

<style>
  .room-list {
    margin: 0;
    padding: var(--space-2) 0;
    list-style: none;
  }

  .room-row {
    display: flex;
    flex-direction: column;
    width: 100%;
    padding: var(--space-2) var(--space-4);
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .room-row:hover {
    background: var(--ink-2);
  }

  .room-title {
    font-weight: 600;
  }

  .room-preview {
    overflow: hidden;
    color: var(--muted);
    font-size: var(--text-label);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
</style>
