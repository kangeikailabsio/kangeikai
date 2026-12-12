import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { enterTheOffice } from '../support/game'

test('the first person in is told so, and the next one is told how many are there', async ({ browser }) => {
  const first = await newPlayer(browser, 'GreetFirst')
  await enterTheOffice(first.page)
  await expect(first.page.getByRole('status').filter({ hasText: 'Welcome back, GreetFirst. You\'re the first one in.' })).toBeVisible()

  const second = await newPlayer(browser, 'GreetSecond')
  await enterTheOffice(second.page)
  const greeting = second.page.getByRole('status').filter({ hasText: 'Welcome back, GreetSecond.' })

  await expect(greeting).toContainText(/\d+ (person is|people are) in/)

  await greeting.getByRole('button', { name: 'Dismiss greeting' }).click()
  await expect(greeting).toBeHidden()

  await first.context.close()
  await second.context.close()
})

test('the greeting goes away by itself', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'GreetFade')
  await enterTheOffice(page)
  const greeting = page.getByRole('status').filter({ hasText: 'Welcome back, GreetFade.' })

  await expect(greeting).toBeVisible()
  await expect(greeting).toBeHidden({ timeout: 10_000 })
  await context.close()
})

test('someone who arrives busy is not greeted', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'GreetBusy')
  await enterTheOffice(page)
  await page.getByRole('button', { name: 'Busy', exact: true }).click()
  await page.reload()
  await enterTheOffice(page)

  await expect(page.getByText('You\'re busy')).toBeVisible()
  await page.waitForTimeout(1000)
  await expect(page.getByRole('status').filter({ hasText: 'Welcome back, GreetBusy.' })).toHaveCount(0)
  await context.close()
})
