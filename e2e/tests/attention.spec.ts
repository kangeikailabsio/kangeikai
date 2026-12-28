import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { enterTheOffice } from '../support/game'

async function getAttention(sender: Page, recipient: string): Promise<void> {
  await sender.getByRole('button', { name: 'People', exact: true }).click()
  await sender.getByRole('button', { name: new RegExp(`^${recipient}`) }).click()
  await sender.getByRole('button', { name: 'Get Attention' }).click()
}

for (const reducedMotion of [false, true]) {
  test(`${reducedMotion ? 'with reduced motion' : 'by default'}, Get Attention opens a dialog with OK focused`, async ({ browser }) => {
    const ana = await newPlayer(browser, 'Ana')
    const bruno = await newPlayer(browser, 'Bruno', { reducedMotion })
    await enterTheOffice(ana.page)
    await enterTheOffice(bruno.page)

    await getAttention(ana.page, 'Bruno')

    const dialog = bruno.page.getByRole('dialog', { name: /Ana wants your attention/ })
    await expect(dialog).toBeVisible()
    const ok = dialog.getByRole('button', { name: 'OK' })
    await expect(ok).toBeFocused()

    await bruno.page.keyboard.press('Enter')

    await expect(dialog).toHaveCount(0)
    await ana.context.close()
    await bruno.context.close()
  })
}
