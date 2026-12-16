import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { activeReactions, enterTheOffice } from '../support/game'

test('pressing 1-5 shows a self-hosted Twemoji reaction locally and remotely, replaces it, and expires', async ({ browser }) => {
  const ana = await newPlayer(browser, 'ReactAna')
  const bruno = await newPlayer(browser, 'ReactBruno')

  const emojiRequests: string[] = []
  ana.page.on('request', (request) => {
    if (request.url().includes('/emojis/')) {
      emojiRequests.push(request.url())
    }
  })

  await enterTheOffice(ana.page, { microphone: false })
  await enterTheOffice(bruno.page, { microphone: false })

  await ana.page.keyboard.press('Digit1')

  await expect.poll(() => activeReactions(ana.page), { timeout: 10_000 }).toEqual([
    { name: 'ReactAna', codepoint: '1f44d' },
  ])
  await expect.poll(() => activeReactions(bruno.page), { timeout: 10_000 }).toEqual([
    { name: 'ReactAna', codepoint: '1f44d' },
  ])

  const pageOrigin = new URL(ana.page.url()).origin
  expect(emojiRequests.length).toBeGreaterThan(0)
  for (const url of emojiRequests) {
    expect(new URL(url).origin).toBe(pageOrigin)
  }

  // Wait past the 500ms cooldown, then replace immediately via Numpad2 (❤️ -> 2764).
  await ana.page.waitForTimeout(600)
  await ana.page.keyboard.press('Numpad2')

  await expect.poll(() => activeReactions(ana.page), { timeout: 10_000 }).toEqual([
    { name: 'ReactAna', codepoint: '2764' },
  ])
  await expect.poll(() => activeReactions(bruno.page), { timeout: 10_000 }).toEqual([
    { name: 'ReactAna', codepoint: '2764' },
  ])

  // Expires after 3s display duration.
  await expect.poll(() => activeReactions(ana.page), { timeout: 10_000 }).toEqual([])
  await expect.poll(() => activeReactions(bruno.page), { timeout: 10_000 }).toEqual([])

  await ana.context.close()
  await bruno.context.close()
})

test('reactions are blocked when busy or when focus is in an input or open dialog', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'ReactGuard')
  await enterTheOffice(page, { microphone: false })

  // Busy blocks reaction shortcuts.
  await page.getByRole('button', { name: 'Busy' }).click()
  await page.keyboard.press('Digit3')
  await page.waitForTimeout(300)
  expect(await activeReactions(page)).toEqual([])

  // Un-busy, then focus an input element.
  await page.getByRole('button', { name: 'Busy' }).click()
  await page.evaluate(() => {
    const input = document.createElement('input')
    input.setAttribute('aria-label', 'Reaction test input')
    document.body.appendChild(input)
    input.focus()
  })
  await page.keyboard.press('Digit4')
  await page.waitForTimeout(300)
  expect(await activeReactions(page)).toEqual([])
  await page.evaluate(() => {
    document.querySelector('input[aria-label="Reaction test input"]')?.remove()
  })

  // Open a native <dialog open> and verify shortcuts remain blocked.
  await page.evaluate(() => {
    const dialog = document.createElement('dialog')
    dialog.setAttribute('open', '')
    document.body.appendChild(dialog)
  })
  await page.keyboard.press('Digit5')
  await page.waitForTimeout(300)
  expect(await activeReactions(page)).toEqual([])

  await context.close()
})
