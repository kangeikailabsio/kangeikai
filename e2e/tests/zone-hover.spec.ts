import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { enterTheOffice, hoverZone, spotlightZone, teleport, zoneName } from '../support/game'

// Open floor between the desks and the living room: in no zone, with the living room's centre on screen above the media bar.
const OPEN_FLOOR = { x: 330, y: 560 }
const DESK_1_CENTRE = { x: 369, y: 392 }
// Top-left corner of the canvas, outside the map: over no zone.
const NOWHERE = { x: 60, y: 60 }

test('the zone spotlight follows the mouse, keeps the avatar\'s own zone and stops while busy', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HoverZone')
  await enterTheOffice(page)

  await test.step('hovering a zone spotlights it and says its name, and leaving lets go', async () => {
    await teleport(page, OPEN_FLOOR)
    expect(await spotlightZone(page)).toBeUndefined()
    await hoverZone(page, 'Living room')
    await expect.poll(() => spotlightZone(page)).toBe('Living room')
    expect(await zoneName(page)).toBe('Living room')
    await page.mouse.move(NOWHERE.x, NOWHERE.y, { steps: 4 })
    await expect.poll(() => spotlightZone(page)).toBeUndefined()
    expect(await zoneName(page)).toBeUndefined()
  })

  await test.step('the zone the avatar is in stays spotlit, and gives way to the one hovered', async () => {
    await teleport(page, DESK_1_CENTRE)
    await expect.poll(() => spotlightZone(page)).toBe('Desk 1')
    // The avatar knows where it is: the zone it is in is dimmed around, but its name is not written.
    expect(await zoneName(page)).toBeUndefined()
    await hoverZone(page, 'Desk 2')
    await expect.poll(() => spotlightZone(page)).toBe('Desk 2')
    expect(await zoneName(page)).toBe('Desk 2')
    await page.mouse.move(NOWHERE.x, NOWHERE.y, { steps: 4 })
    await expect.poll(() => spotlightZone(page)).toBe('Desk 1')
    expect(await zoneName(page)).toBeUndefined()
  })

  await test.step('while busy, hovering a zone does nothing', async () => {
    await teleport(page, OPEN_FLOOR)
    await expect.poll(() => spotlightZone(page)).toBeUndefined()
    await page.getByRole('button', { name: 'Busy', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Busy', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await hoverZone(page, 'Living room')
    await page.waitForTimeout(600)
    expect(await spotlightZone(page)).toBeUndefined()
  })

  await context.close()
})
