import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { activeReactions, enterTheOffice } from '../support/game'

test('reaction tray toggles, sends local and remote reactions, and closes on Escape, outside click or +', async ({ browser }) => {
  const ana = await newPlayer(browser, 'TrayAna')
  const bruno = await newPlayer(browser, 'TrayBruno')

  await enterTheOffice(ana.page, { microphone: false })
  await enterTheOffice(bruno.page, { microphone: false })

  const reactButton = ana.page.getByRole('button', { name: 'React', exact: true })
  const tray = ana.page.getByRole('group', { name: 'Emoji reactions' })

  await expect(reactButton).toHaveAttribute('aria-expanded', 'false')
  await expect(tray).toBeHidden()

  // Toggle open and verify 5 slots + '+' button are rendered.
  await reactButton.click()
  await expect(reactButton).toHaveAttribute('aria-expanded', 'true')
  await expect(tray).toBeVisible()
  for (let slot = 1; slot <= 5; slot++) {
    await expect(tray.getByRole('button', { name: `React with slot ${slot}` })).toBeVisible()
  }
  await expect(tray.getByRole('button', { name: 'More reactions' })).toBeVisible()

  // Second click on React collapses the tray and resets aria-expanded.
  await reactButton.click()
  await expect(reactButton).toHaveAttribute('aria-expanded', 'false')
  await expect(tray).toBeHidden()

  // Re-open and click a filled slot to dispatch the reaction locally and remotely.
  await reactButton.click()
  await expect(tray).toBeVisible()
  await tray.getByRole('button', { name: 'React with slot 1' }).click()
  await expect(tray).toBeHidden()
  await expect.poll(() => activeReactions(ana.page), { timeout: 10_000 }).toEqual([
    { name: 'TrayAna', codepoint: '1f44d' },
  ])
  await expect.poll(() => activeReactions(bruno.page), { timeout: 10_000 }).toEqual([
    { name: 'TrayAna', codepoint: '1f44d' },
  ])

  // Escape closes the tray and returns focus to the toggle button.
  await reactButton.click()
  await expect(tray).toBeVisible()
  await ana.page.keyboard.press('Escape')
  await expect(tray).toBeHidden()
  await expect(reactButton).toBeFocused()

  // Clicking outside closes the tray.
  await reactButton.click()
  await expect(tray).toBeVisible()
  await ana.page.mouse.click(20, 20)
  await expect(tray).toBeHidden()

  // Clicking '+' closes the tray (transitions to pickerOpen).
  await reactButton.click()
  await expect(tray).toBeVisible()
  await tray.getByRole('button', { name: 'More reactions' }).click()
  await expect(tray).toBeHidden()

  await ana.context.close()
  await bruno.context.close()
})

test('empty favorite slot stays visible but disabled, and busy disables and closes the tray', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'TrayGuard')
  await page.addInitScript(() => {
    localStorage.setItem('kangeikai:emoji-favorites', JSON.stringify(['1f44d', '2764', null, '1f44f', '1f389']))
  })
  await enterTheOffice(page, { microphone: false })

  const reactButton = page.getByRole('button', { name: 'React', exact: true })
  const tray = page.getByRole('group', { name: 'Emoji reactions' })

  await reactButton.click()
  await expect(tray).toBeVisible()

  const emptySlot = tray.getByRole('button', { name: 'Empty reaction slot 3' })
  await expect(emptySlot).toBeVisible()
  await expect(emptySlot).toBeDisabled()

  // Turning on Busy closes the open tray, disables the toggle and sets the explanatory title.
  await page.getByRole('button', { name: 'Busy' }).click()
  await expect(tray).toBeHidden()
  await expect(reactButton).toBeDisabled()
  await expect(reactButton).toHaveAttribute('title', 'Turn off Busy to send reactions')

  // Leaving Busy re-enables the toggle button.
  await page.getByRole('button', { name: 'Busy' }).click()
  await expect(reactButton).toBeEnabled()

  await context.close()
})
