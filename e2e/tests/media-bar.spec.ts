import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { enterTheOffice, teleport } from '../support/game'

// Chromium picks the tab titled "Shared slide" for the screen share without asking, so the share can run headless.
test.use({
  launchOptions: {
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-accept-this-tab-capture', '--auto-select-tab-capture-source-by-title=Shared slide'],
  },
})

const POOL_TABLE = { x: 320, y: 1612 }

async function barBox(page: Page): Promise<{ top: number, height: number }> {
  const box = await page.locator('.media-controls').boundingBox()
  if (!box)
    throw new Error('the media bar is not rendered')
  return { top: box.y, height: box.height }
}

test('the media bar keeps one row of buttons at 1280 and at 900px', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'BarRow')
  await page.setViewportSize({ width: 1280, height: 720 })
  await enterTheOffice(page)

  for (const width of [1280, 900]) {
    await page.setViewportSize({ width, height: 720 })
    // One row is about 55px; a wrapped label makes it about 76px.
    await expect.poll(async () => (await barBox(page)).height, { message: `at ${width}px` }).toBeLessThan(64)
  }
  await context.close()
})

test('the pool window ends above the media bar', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'BarPool')
  await page.setViewportSize({ width: 1280, height: 720 })
  await enterTheOffice(page)
  await teleport(page, POOL_TABLE)
  await page.waitForTimeout(1000)
  await page.mouse.click(900, 400)
  await page.keyboard.down('KeyX')
  await page.waitForTimeout(150)
  await page.keyboard.up('KeyX')
  await page.getByRole('button', { name: 'Play against the bot' }).click()

  const window = await page.locator('.pool-window').boundingBox()
  expect(window).not.toBeNull()
  expect(window!.y + window!.height).toBeLessThanOrEqual((await barBox(page)).top)
  await context.close()
})

test('an expanded screen share ends above the media bar', async ({ browser }) => {
  const ana = await newPlayer(browser, 'BarShare')
  const bruno = await newPlayer(browser, 'BarWatch')
  const slide = await ana.context.newPage()
  await slide.setContent('<title>Shared slide</title><body>Slide</body>')
  await ana.page.bringToFront()
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await teleport(ana.page, { x: 700, y: 560 })
  await teleport(bruno.page, { x: 760, y: 560 })
  await ana.page.getByRole('button', { name: 'Share screen' }).click()
  await ana.page.getByRole('button', { name: 'Share', exact: true }).click()

  await bruno.page.getByRole('button').filter({ has: bruno.page.locator('video') }).first().click()

  const overlayVideo = bruno.page.getByRole('dialog', { name: 'Screen shares' }).locator('.tile').first()
  await expect(overlayVideo).toBeVisible()
  const tile = await overlayVideo.boundingBox()
  expect(tile).not.toBeNull()
  expect(tile!.y + tile!.height).toBeLessThanOrEqual((await barBox(bruno.page)).top)
  await ana.context.close()
  await bruno.context.close()
})
