import type { Locator } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { enterTheOffice, showToast, teleport } from '../support/game'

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

  await page.getByRole('button', { name: 'Busy', exact: true }).click()
  await page.getByRole('button', { name: 'People' }).click()

  await expect(page.getByRole('button', { name: 'Busy', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'People' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveTitle('Busy — Kangeikai')

  await page.getByRole('button', { name: 'Busy', exact: true }).click()
  await expect(page).toHaveTitle('Kangeikai')
  await context.close()
})

test('while busy, a toast stacks below the busy notice instead of covering it', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HudStack')
  await enterTheOffice(page)
  await page.getByRole('button', { name: 'Busy', exact: true }).click()
  const busy = page.getByText('You\'re busy')
  await expect(busy).toBeVisible()

  await showToast(page, 'Stacked toast')

  const toast = page.getByText('Stacked toast')
  await expect(toast).toBeVisible()
  const [upper, lower] = [await box(busy), await box(toast)]
  expect(upper.bottom).toBeLessThanOrEqual(lower.top)
  await context.close()
})

test('a person in the People list opens their profile from the keyboard and Escape brings focus back to the row', async ({ browser }) => {
  const ana = await newPlayer(browser, 'Ana')
  const bruno = await newPlayer(browser, 'Bruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await ana.page.getByRole('button', { name: 'People' }).click()
  await expect(ana.page.getByRole('complementary', { name: /People/ })).toBeVisible()

  const row = ana.page.getByRole('button', { name: /^Bruno/ })
  await row.focus()
  await ana.page.keyboard.press('Enter')

  const profile = ana.page.getByRole('dialog', { name: 'Avatar profile' })
  await expect(profile).toBeVisible()
  await expect(profile.getByText('Bruno')).toBeVisible()
  await expect(profile).toBeFocused()

  await ana.page.keyboard.press('Escape')

  await expect(profile).toHaveCount(0)
  await expect(row).toBeFocused()
  await ana.context.close()
  await bruno.context.close()
})

test('a busy person is named as busy in the People list', async ({ browser }) => {
  const ana = await newPlayer(browser, 'Ana')
  const bruno = await newPlayer(browser, 'Bruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await ana.page.getByRole('button', { name: 'People' }).click()
  await expect(ana.page.getByRole('button', { name: 'Bruno Available' })).toBeVisible()

  await bruno.page.getByRole('button', { name: 'Busy', exact: true }).click()

  await expect(ana.page.getByRole('button', { name: 'Bruno Busy' })).toBeVisible()
  await ana.context.close()
  await bruno.context.close()
})

test('a person in the People list is drawn as a figure that assistive technology does not see, and a busy row still says Busy', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HudFigure')
  await enterTheOffice(page)
  await page.getByRole('button', { name: 'People' }).click()
  const row = page.locator('.member-row', { hasText: 'You' })
  const figure = row.locator('svg.presence-figure')

  await expect(figure).toHaveAttribute('aria-hidden', 'true')
  await expect(row).toHaveAccessibleName(/^You Available/)
  await expect(figure).not.toHaveClass(/busy/)

  await page.getByRole('button', { name: 'Busy', exact: true }).click()

  await expect(row).toHaveAccessibleName(/^You Busy/)
  await expect(row).toContainText('Busy')
  await expect(figure).toHaveClass(/busy/)
  // The busy figure carries the bar; the available one does not: the state is in the shape.
  await expect(figure.locator('rect.bar')).toHaveCount(1)
  await context.close()
})

test('each row of the People list shows a portrait and keeps its accessible name', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HudPortrait')
  await enterTheOffice(page)
  await page.getByRole('button', { name: 'People' }).click()
  const row = page.locator('.member-row', { hasText: 'You' })

  await expect(row.locator('.member-portrait')).toBeVisible()
  await expect(row.locator('.member-portrait')).toHaveAttribute('aria-hidden', 'true')
  // The portrait adds nothing to the name: not even an initial.
  await expect(page.getByRole('button', { name: /^You Available(,|$)/ })).toBeVisible()
  await context.close()
})

test('the portrait in the People list and in the profile is the character the person made, not the default sprite', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HudOwnCharacter')
  await enterTheOffice(page)
  await page.getByRole('button', { name: 'People' }).click()
  const row = page.locator('.member-row', { hasText: 'You' })

  // A composed character is an inline image (a data URL); the default sprite is a file.
  await expect(row.locator('.icon')).toHaveCSS('background-image', /^url\("data:image\/png/)

  await row.click()

  await expect(page.getByRole('dialog', { name: 'Avatar profile' }).locator('.icon')).toHaveCSS('background-image', /^url\("data:image\/png/)
  await context.close()
})

// Inside Desk 1, and on the open floor between the desks and the living room.
const DESK_1 = { x: 369, y: 392 }
const OPEN_FLOOR = { x: 330, y: 560 }

test('the People list says where each person is, and keeps saying it as they move', async ({ browser }) => {
  const ana = await newPlayer(browser, 'PlaceAna')
  const bruno = await newPlayer(browser, 'PlaceBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await teleport(bruno.page, OPEN_FLOOR)
  await ana.page.getByRole('button', { name: 'People' }).click()
  await bruno.page.getByRole('button', { name: 'People' }).click()
  const brunoForAna = ana.page.getByRole('button', { name: /^PlaceBruno /i })
  const brunoForHimself = bruno.page.getByRole('button', { name: /^You /i })

  await expect(brunoForAna).toContainText('Open floor')
  await expect(brunoForHimself).toContainText('Open floor')

  await teleport(bruno.page, DESK_1)

  await expect(brunoForAna).toContainText('Desk 1')
  await expect(brunoForHimself).toContainText('Desk 1')
  // The place is part of the row's name, after the state.
  await expect(ana.page.getByRole('button', { name: 'PlaceBruno Available, Desk 1', exact: true })).toBeVisible()

  await teleport(bruno.page, OPEN_FLOOR)
  await expect(ana.page.getByRole('button', { name: 'PlaceBruno Available, Open floor', exact: true })).toBeVisible()

  // Busy people show their place too.
  await bruno.page.getByRole('button', { name: 'Busy', exact: true }).click()
  await expect(ana.page.getByRole('button', { name: 'PlaceBruno Busy, Open floor', exact: true })).toBeVisible()
  await ana.context.close()
  await bruno.context.close()
})

test('the isotype block counts who is where, per place, and follows people as they move', async ({ browser }) => {
  const ana = await newPlayer(browser, 'BlockAna')
  const bruno = await newPlayer(browser, 'BlockBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await teleport(ana.page, OPEN_FLOOR)
  await teleport(bruno.page, DESK_1)
  await ana.page.getByRole('button', { name: 'People' }).click()
  const block = ana.page.locator('.isotype-block')

  // Every desk counts under "Desks", not under its own name.
  await expect(block.getByRole('listitem').filter({ hasText: 'Desks, 1 person' })).toBeVisible()
  await expect(block.getByRole('listitem').filter({ hasText: 'Open floor, 1 person' })).toBeVisible()
  // The figures are drawn, not read: the text says it all.
  await expect(block.locator('.figures').first()).toHaveAttribute('aria-hidden', 'true')
  await expect(block.locator('.presence-figure').first()).toBeVisible()

  await teleport(bruno.page, OPEN_FLOOR)

  await expect(block.getByRole('listitem').filter({ hasText: 'Open floor, 2 people' })).toBeVisible()
  // A place nobody is in has no line.
  await expect(block.getByRole('listitem').filter({ hasText: 'Desks' })).toHaveCount(0)
  await ana.context.close()
  await bruno.context.close()
})

test('the block and the list scroll together under the fixed People title', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'BlockScroll')
  await enterTheOffice(page)
  await teleport(page, OPEN_FLOOR)
  await page.getByRole('button', { name: 'People' }).click()

  const body = page.locator('.members-body')
  await expect(body.locator('.isotype-block')).toBeVisible()
  await expect(body.locator('.members-list')).toBeVisible()
  await expect(body).toHaveCSS('overflow-y', 'auto')
  // The title is outside the scrolling body, so it stays put.
  await expect(body.getByRole('heading', { name: /^People/ })).toHaveCount(0)
  await context.close()
})
