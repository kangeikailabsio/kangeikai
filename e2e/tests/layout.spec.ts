import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

const PHONE = { width: 390, height: 844 }

/** Whether the page is wider than its viewport, i.e. it scrolls sideways. */
async function scrollsSideways(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
}

test('the landing page fits a phone screen without scrolling sideways', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  expect(await scrollsSideways(page)).toBe(false)
})

test('the sign-in page fits a phone screen without scrolling sideways', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await page.goto('/sign-in')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()

  expect(await scrollsSideways(page)).toBe(false)
})
