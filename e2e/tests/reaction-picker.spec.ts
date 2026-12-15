import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { activeReactions, enterTheOffice } from '../support/game'

test('reaction picker lazy-loads catalog, searches, dispatches immediately, blocks 1-5 and stays same-origin', async ({ browser }) => {
  const ana = await newPlayer(browser, 'PickerAna')
  const bruno = await newPlayer(browser, 'PickerBruno')

  const requestedUrls: string[] = []
  ana.page.on('request', (request) => {
    requestedUrls.push(request.url())
  })

  await enterTheOffice(ana.page, { microphone: false })
  await enterTheOffice(bruno.page, { microphone: false })

  const pageOrigin = new URL(ana.page.url()).origin

  // Catalog chunk must not be fetched before the picker is opened.
  expect(requestedUrls.some(url => url.includes('compact'))).toBe(false)

  // Open via React -> More reactions (+).
  await ana.page.getByRole('button', { name: 'React', exact: true }).click()
  await ana.page.getByRole('group', { name: 'Emoji reactions' }).getByRole('button', { name: 'More reactions' }).click()

  const dialog = ana.page.getByRole('dialog', { name: 'Emoji reactions picker' })
  await expect(dialog).toBeVisible()

  const searchInput = dialog.getByRole('searchbox', { name: 'Search emojis' })
  await expect(searchInput).toBeFocused()

  // Keys 1-5 must not trigger reactions while the picker dialog is open.
  await ana.page.keyboard.press('Digit1')
  await ana.page.waitForTimeout(300)
  expect(await activeReactions(ana.page)).toEqual([])

  // Search for "heart" and verify local Twemoji SVG URLs + no cross-origin requests.
  await searchInput.fill('heart')
  const resultsRegion = dialog.getByRole('region', { name: 'Emoji results' })
  const redHeartButton = resultsRegion.getByRole('button', { name: 'red heart', exact: true })
  await expect(redHeartButton).toBeVisible()
  const imgSrc = await redHeartButton.locator('img').getAttribute('src')
  expect(imgSrc).toMatch(/^\/emojis\/[0-9a-f-]+\.svg$/)

  // Clicking a result dispatches the reaction and closes the dialog immediately.
  await redHeartButton.click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => activeReactions(ana.page), { timeout: 10_000 }).toEqual([
    { name: 'PickerAna', codepoint: '2764' },
  ])
  await expect.poll(() => activeReactions(bruno.page), { timeout: 10_000 }).toEqual([
    { name: 'PickerAna', codepoint: '2764' },
  ])

  for (const url of requestedUrls) {
    if (url.includes('/emojis/') || url.includes('compact')) {
      expect(new URL(url).origin).toBe(pageOrigin)
    }
  }

  // Reopen and close via Escape and backdrop click.
  await ana.page.getByRole('button', { name: 'React', exact: true }).click()
  await ana.page.getByRole('group', { name: 'Emoji reactions' }).getByRole('button', { name: 'More reactions' }).click()
  await expect(dialog).toBeVisible()
  await ana.page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await ana.page.getByRole('button', { name: 'React', exact: true }).click()
  await ana.page.getByRole('group', { name: 'Emoji reactions' }).getByRole('button', { name: 'More reactions' }).click()
  await expect(dialog).toBeVisible()
  await ana.page.mouse.click(5, 5)
  await expect(dialog).toBeHidden()

  await ana.context.close()
  await bruno.context.close()
})

test('favorite slots can be replaced, removed, restored, persist across reload, and busy blocks picker', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'PickerFavs')
  await enterTheOffice(page, { microphone: false })

  const reactButton = page.getByRole('button', { name: 'React', exact: true })
  const tray = page.getByRole('group', { name: 'Emoji reactions' })
  const dialog = page.getByRole('dialog', { name: 'Emoji reactions picker' })

  await reactButton.click()
  await tray.getByRole('button', { name: 'More reactions' }).click()
  await expect(dialog).toBeVisible()

  // Replace slot 1 with grinning face (1f600) and remove slot 3.
  await dialog.getByRole('button', { name: 'Replace favorite slot 1' }).click()
  await dialog.getByRole('searchbox', { name: 'Search emojis' }).fill('grinning face')
  await dialog.getByRole('region', { name: 'Emoji results' }).getByRole('button', { name: 'grinning face', exact: true }).click()
  await expect(dialog).toBeVisible()

  await dialog.getByRole('button', { name: 'Remove favorite slot 3' }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  // Tray reflects the changes immediately.
  await reactButton.click()
  await expect(tray.getByRole('button', { name: 'React with slot 1' }).locator('img')).toHaveAttribute('src', '/emojis/1f600.svg')
  await expect(tray.getByRole('button', { name: 'Empty reaction slot 3' })).toBeDisabled()

  // Reload and verify persistence.
  await page.reload()
  await enterTheOffice(page, { microphone: false })
  await expect(reactButton).toBeEnabled({ timeout: 15_000 })
  await reactButton.click()
  await expect(tray.getByRole('button', { name: 'React with slot 1' }).locator('img')).toHaveAttribute('src', '/emojis/1f600.svg')
  await expect(tray.getByRole('button', { name: 'Empty reaction slot 3' })).toBeDisabled()

  // Restore defaults inside the picker.
  await tray.getByRole('button', { name: 'More reactions' }).click()
  await dialog.getByRole('button', { name: 'Restore defaults' }).click()
  await page.keyboard.press('Escape')

  await reactButton.click()
  await expect(tray.getByRole('button', { name: 'React with slot 1' }).locator('img')).toHaveAttribute('src', '/emojis/1f44d.svg')
  await expect(tray.getByRole('button', { name: 'React with slot 3' })).toBeEnabled()

  // Busy closes/prevents reopening the picker.
  await tray.getByRole('button', { name: 'More reactions' }).click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Busy' }).click()
  await expect(reactButton).toBeDisabled()

  await context.close()
})
