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

// Inside Desk 1, and on the open floor between the desks and the living room.
const DESK_1 = { x: 369, y: 392 }
const OPEN_FLOOR = { x: 330, y: 560 }

test('the HUD and the person\'s own row in the People list, on their own in the office', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'HudSolo')
  await enterTheOffice(page, { camera: false, microphone: true })
  await teleport(page, OPEN_FLOOR)
  const busyToggle = page.getByRole('button', { name: 'Busy', exact: true })
  const peopleToggle = page.getByRole('button', { name: 'People', exact: true })
  const row = page.locator('.member-row', { hasText: 'You' })
  const figure = row.locator('svg.presence-figure')

  await test.step('the camera and the microphone are as they were left on the entry screen', async () => {
    await expect(page.getByRole('button', { name: 'Camera', exact: true, pressed: false })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Microphone', exact: true, pressed: true })).toBeVisible()
    await expect(page).toHaveTitle('Kangeikai')
  })

  await test.step('the row has a figure and a portrait that assistive technology does not see', async () => {
    await peopleToggle.click()
    await expect(peopleToggle).toHaveAttribute('aria-pressed', 'true')
    await expect(figure).toHaveAttribute('aria-hidden', 'true')
    await expect(figure).not.toHaveClass(/busy/)
    await expect(row.locator('.member-portrait')).toBeVisible()
    await expect(row.locator('.member-portrait')).toHaveAttribute('aria-hidden', 'true')
    // The portrait adds nothing to the name: not even an initial.
    await expect(page.getByRole('button', { name: /^You Available(,|$)/ })).toBeVisible()
  })

  await test.step('the portrait, in the list and in the profile, is the character the person made', async () => {
    // A composed character is an inline image (a data URL); the default sprite is a file.
    await expect(row.locator('.icon')).toHaveCSS('background-image', /^url\("data:image\/png/)
    await row.click()
    const profile = page.getByRole('dialog', { name: 'Avatar profile' })
    await expect(profile.locator('.icon')).toHaveCSS('background-image', /^url\("data:image\/png/)
    await page.keyboard.press('Escape')
    await expect(profile).toHaveCount(0)
  })

  await test.step('the block and the list scroll together under the fixed People title', async () => {
    const body = page.locator('.members-body')
    await expect(body.locator('.isotype-block')).toBeVisible()
    await expect(body.locator('.members-list')).toBeVisible()
    await expect(body).toHaveCSS('overflow-y', 'auto')
    // The title is outside the scrolling body, so it stays put.
    await expect(body.getByRole('heading', { name: /^People/ })).toHaveCount(0)
  })

  await test.step('Busy shows as pressed, in the tab title and in the row, by shape too', async () => {
    await busyToggle.click()
    await expect(busyToggle).toHaveAttribute('aria-pressed', 'true')
    await expect(page).toHaveTitle('Busy — Kangeikai')
    await expect(row).toHaveAccessibleName(/^You Busy/)
    await expect(row).toContainText('Busy')
    await expect(figure).toHaveClass(/busy/)
    // The busy figure carries the bar; the available one does not: the state is in the shape.
    await expect(figure.locator('rect.bar')).toHaveCount(1)
  })

  await test.step('a toast stacks below the busy notice instead of covering it', async () => {
    const notice = page.getByText('You\'re busy')
    await expect(notice).toBeVisible()
    await showToast(page, 'Stacked toast')
    const toast = page.getByText('Stacked toast')
    await expect(toast).toBeVisible()
    const [upper, lower] = [await box(notice), await box(toast)]
    expect(upper.bottom).toBeLessThanOrEqual(lower.top)
  })

  await test.step('ending Busy gives the tab its title back', async () => {
    await busyToggle.click()
    await expect(page).toHaveTitle('Kangeikai')
  })

  await context.close()
})

test('the People list of two people: where each is, the isotype block, Busy and the profile', async ({ browser }) => {
  const ana = await newPlayer(browser, 'PlaceAna')
  const bruno = await newPlayer(browser, 'PlaceBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await teleport(ana.page, OPEN_FLOOR)
  await teleport(bruno.page, DESK_1)
  await ana.page.getByRole('button', { name: 'People', exact: true }).click()
  await bruno.page.getByRole('button', { name: 'People', exact: true }).click()
  const brunoForAna = ana.page.getByRole('button', { name: /^PlaceBruno /i })
  const brunoForHimself = bruno.page.getByRole('button', { name: /^You /i })
  const block = ana.page.locator('.isotype-block')

  await test.step('each row says where the person is, and the block counts per place', async () => {
    await expect(brunoForAna).toContainText('Desk 1')
    await expect(brunoForHimself).toContainText('Desk 1')
    // The place is part of the row's name, after the state.
    await expect(ana.page.getByRole('button', { name: 'PlaceBruno Available, Desk 1', exact: true })).toBeVisible()
    // Every desk counts under "Desks", not under its own name.
    await expect(block.getByRole('listitem').filter({ hasText: 'Desks, 1 person' })).toBeVisible()
    await expect(block.getByRole('listitem').filter({ hasText: 'Open floor, 1 person' })).toBeVisible()
    // The figures are drawn, not read: the text says it all.
    await expect(block.locator('.figures').first()).toHaveAttribute('aria-hidden', 'true')
    await expect(block.locator('.presence-figure').first()).toBeVisible()
  })

  await test.step('both follow the person as they move', async () => {
    await teleport(bruno.page, OPEN_FLOOR)
    await expect(brunoForAna).toContainText('Open floor')
    await expect(brunoForHimself).toContainText('Open floor')
    await expect(block.getByRole('listitem').filter({ hasText: 'Open floor, 2 people' })).toBeVisible()
    // A place nobody is in has no line.
    await expect(block.getByRole('listitem').filter({ hasText: 'Desks' })).toHaveCount(0)
  })

  await test.step('a busy person is named as busy, and still has a place', async () => {
    await bruno.page.getByRole('button', { name: 'Busy', exact: true }).click()
    await expect(ana.page.getByRole('button', { name: 'PlaceBruno Busy, Open floor', exact: true })).toBeVisible()
  })

  await test.step('the profile opens from the keyboard and Escape brings focus back to the row', async () => {
    await brunoForAna.focus()
    await ana.page.keyboard.press('Enter')
    const profile = ana.page.getByRole('dialog', { name: 'Avatar profile' })
    await expect(profile).toBeVisible()
    await expect(profile.getByText('PlaceBruno')).toBeVisible()
    await expect(profile).toBeFocused()
    await ana.page.keyboard.press('Escape')
    await expect(profile).toHaveCount(0)
    await expect(brunoForAna).toBeFocused()
  })

  await ana.context.close()
  await bruno.context.close()
})
