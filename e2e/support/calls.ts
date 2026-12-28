import type { Page } from '@playwright/test'
import { teleport, waitForRoom } from './game'
import { OUTSIDE_ZONES } from './zones'

function tile(page: Page, name: string) {
  return page.locator('.tile').filter({ has: page.locator('.name-label').getByText(name, { exact: true }) })
}

/** A remote person's tile once the call has connected: an avatar with its mic dot (a pending tile only shows a spinner). */
export const connectedTile = (page: Page, name: string) => tile(page, name).locator('.mic-dot')
export const pendingTile = (page: Page, name: string) => tile(page, name).locator('.connecting-spinner')
export const cameraButton = (page: Page) => page.getByRole('button', { name: 'Camera', exact: true })

/**
 * Leaves any private zone and waits until each page is back in the office LiveKit room.
 * Closing a browser context directly leaves the participant in LiveKit's private room until its
 * timeout (~20s), which shows up as a ghost tile in the next test that enters the same zone.
 */
export async function leavePrivateZone(...pages: Page[]): Promise<void> {
  await Promise.all(pages.map(async (page) => {
    if (page.isClosed())
      return
    const ready = await page.evaluate(() => '__kangeikaiE2E' in window).catch(() => false)
    if (!ready)
      return
    await teleport(page, OUTSIDE_ZONES)
    await waitForRoom(page, 'office')
  }))
}
