import { roomTitle } from '$lib/ui/room-title'
import { describe, expect, it } from 'vitest'

describe('roomTitle', () => {
  it('is the product name while connected and available', () => {
    expect(roomTitle({ busy: false, connection: 'connected' })).toBe('Kangeikai')
  })

  it('says when you are busy', () => {
    expect(roomTitle({ busy: true, connection: 'connected' })).toBe('Busy — Kangeikai')
  })

  it('says when the connection is being retried', () => {
    expect(roomTitle({ busy: false, connection: 'connecting' })).toBe('Reconnecting… — Kangeikai')
  })

  it('says when the connection is gone, whether it dropped or another tab took over', () => {
    expect(roomTitle({ busy: false, connection: 'disconnected' })).toBe('Disconnected — Kangeikai')
    expect(roomTitle({ busy: false, connection: 'replaced' })).toBe('Disconnected — Kangeikai')
  })

  it('puts the connection before Busy: being offline matters more than being busy', () => {
    expect(roomTitle({ busy: true, connection: 'disconnected' })).toBe('Disconnected — Kangeikai')
    expect(roomTitle({ busy: true, connection: 'connecting' })).toBe('Reconnecting… — Kangeikai')
  })
})
