import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { newAccount, newPlayer, signUp } from '../support/accounts'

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

test('every control on the entry screen shows the focus ring when reached with the keyboard', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'Keyboard')
  await page.goto('/room')
  await expect(page.getByRole('button', { name: 'Edit avatar' })).toBeVisible()

  const seen: string[] = []
  for (let step = 0; step < 8; step += 1) {
    await page.keyboard.press('Tab')
    const focused = page.locator(':focus')
    const label = await focused.evaluate(element => element.getAttribute('aria-label') ?? element.textContent?.trim() ?? element.tagName)
    seen.push(label)
    await expect(focused, `focus ring on "${label}"`).toHaveCSS('outline-style', 'solid')
    await expect(focused, `focus ring on "${label}"`).toHaveCSS('outline-width', '2px')
  }
  expect(seen.length).toBe(8)
  await context.close()
})

test('on a phone the room shows the desktop-only notice and does not load the office', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true })
  await signUp(context, newAccount('Phone'))
  const page = await context.newPage()
  let askedForTheSession = false
  page.on('request', (request) => {
    if (request.url().includes('/api/auth/get-session'))
      askedForTheSession = true
  })

  await page.goto('/room')

  await expect(page.getByRole('heading', { name: 'The office is for your computer' })).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  expect(askedForTheSession).toBe(false)
  await page.getByRole('link', { name: 'Back to the home page' }).click()
  await expect(page).toHaveURL('/')
  await context.close()
})
