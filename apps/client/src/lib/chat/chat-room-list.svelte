<script lang='ts'>
  import type { ChatRoomKey, ChatRoomSummary, LastViewedAt, UnreadCounts } from '$lib/chat/chat-model'
  import { formatUnreadBadge, hasUnseenMessage } from '$lib/chat/chat-model'

  interface Props {
    rooms: readonly ChatRoomSummary[]
    unreadCounts?: UnreadCounts
    lastViewedAt?: LastViewedAt
    onOpen: (key: ChatRoomKey) => void
  }

  const { rooms, unreadCounts = {}, lastViewedAt = {}, onOpen }: Props = $props()
</script>

<ul class='room-list'>
  {#each rooms as room (room.key)}
    {@const count = room.key.startsWith('dm:') ? (unreadCounts[room.key] ?? 0) : 0}
    {@const badge = formatUnreadBadge(count)}
    {@const unseen = !room.key.startsWith('dm:') && !badge && hasUnseenMessage(room.lastMessage, lastViewedAt, room.key)}
    <li>
      <button type='button' class='room-row' onclick={() => onOpen(room.key)}>
        <span class='room-head'>
          <span class='room-title'>{room.title}</span>
          {#if badge}
            <span class='unread-badge' aria-hidden='true'>{badge}</span>
            <span class='visually-hidden'>{count === 1 ? '1 unread message' : `${count} unread messages`}</span>
          {:else if unseen}
            <span class='unseen-dot' aria-hidden='true'></span>
            <span class='visually-hidden'>New messages</span>
          {/if}
        </span>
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

  .room-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    width: 100%;
  }

  .room-title {
    overflow: hidden;
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .unread-badge {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--busy);
    color: var(--paper);
    font-size: var(--text-label);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }

  .unseen-dot {
    flex-shrink: 0;
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--present);
  }

  .room-preview {
    overflow: hidden;
    color: var(--muted);
    font-size: var(--text-label);
    white-space: nowrap;
    text-overflow: ellipsis;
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
