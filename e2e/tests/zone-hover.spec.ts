import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { enterTheOffice, hoverZone, spotlightZone, teleport, zoneName } from '../support/game'

// Open floor between the desks and the living room: in no zone, with the living room's centre on screen above the media bar.
const OPEN_FLOOR = { x: 330, y: 560 }
const DESK_1_CENTRE = { x: 369, y: 392 }
// Top-left corner of the canvas, outside the map: over no zone.
const NOWHERE = { x: 60, y: 60 }

test('hovering a zone spotlights it and says its name, and leaving lets go', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HoverZone')
  await enterTheOffice(page)
  await teleport(page, OPEN_FLOOR)
  expect(await spotlightZone(page)).toBeUndefined()

  await hoverZone(page, 'Living room')

  await expect.poll(() => spotlightZone(page)).toBe('Living room')
  expect(await zoneName(page)).toBe('Living room')

  await page.mouse.move(NOWHERE.x, NOWHERE.y, { steps: 4 })

  await expect.poll(() => spotlightZone(page)).toBeUndefined()
  expect(await zoneName(page)).toBeUndefined()
  await context.close()
})

test('the zone the avatar is in stays spotlit when the mouse is away, and gives way to the one hovered', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HoverOwn')
  await enterTheOffice(page)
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
  await context.close()
})

test('while busy, hovering a zone does nothing', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HoverBusy')
  await enterTheOffice(page)
  await teleport(page, OPEN_FLOOR)
  await page.getByRole('button', { name: 'Busy', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Busy', exact: true })).toHaveAttribute('aria-pressed', 'true')

  await hoverZone(page, 'Living room')
  await page.waitForTimeout(600)

  expect(await spotlightZone(page)).toBeUndefined()
  await context.close()
})
