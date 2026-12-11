import type { ConnectionState } from '$lib/network/room-connection'

const PRODUCT = 'Kangeikai'

/**
 * The browser tab's title in the room, which is open all day in a background tab: it says when the
 * connection is being retried or gone, and otherwise when you are busy. The connection wins, since
 * being offline matters more than being busy.
 */
export function roomTitle({ busy, connection }: { busy: boolean, connection: ConnectionState }): string {
  if (connection === 'connecting')
    return `Reconnecting… — ${PRODUCT}`
  if (connection === 'disconnected' || connection === 'replaced')
    return `Disconnected — ${PRODUCT}`
  return busy ? `Busy — ${PRODUCT}` : PRODUCT
}
