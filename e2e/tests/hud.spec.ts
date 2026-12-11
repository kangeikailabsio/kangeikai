import type { Locator } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { enterTheOffice, showToast } from '../support/game'

async function box(locator: Locator): Promise<{ top: number, bottom: number }> {
  const rect = await locator.boundingBox()
  if (!rect)
    throw new Error('not rendered')
  return { top: rect.y, bottom: rect.y + rect.height }
}

test('the microphone toggle keeps its name and says whether it is on', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HudMic')
  await enterTheOffice(page, { microphone: true })

  const microphone = page.getByRole('button', { name: 'Microphone', exact: true })
  await expect(microphone).toHaveAttribute('aria-pressed', 'true')

  await microphone.click()

  await expect(microphone).toHaveAttribute('aria-pressed', 'false')
  await context.close()
})

test('Busy and People show that they are pressed, and the tab title says you are busy', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HudBusy')
  await enterTheOffice(page)
  await expect(page).toHaveTitle('Kangeikai')

  await page.getByRole('button', { name: 'Busy' }).click()
  await page.getByRole('button', { name: 'People' }).click()

  await expect(page.getByRole('button', { name: 'Busy' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'People' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveTitle('Busy — Kangeikai')

  await page.getByRole('button', { name: 'Busy' }).click()
  await expect(page).toHaveTitle('Kangeikai')
  await context.close()
})

test('while busy, a toast stacks below the busy notice instead of covering it', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HudStack')
  await enterTheOffice(page)
  await page.getByRole('button', { name: 'Busy' }).click()
  const busy = page.getByText('You\'re busy')
  await expect(busy).toBeVisible()

  await showToast(page, 'Stacked toast')

  const toast = page.getByText('Stacked toast')
  await expect(toast).toBeVisible()
  const [upper, lower] = [await box(busy), await box(toast)]
  expect(upper.bottom).toBeLessThanOrEqual(lower.top)
  await context.close()
})
