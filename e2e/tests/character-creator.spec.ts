import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'

async function openCreator(browser: Parameters<typeof newPlayer>[0], name: string) {
  const player = await newPlayer(browser, name)
  await player.page.goto('/room')
  const editAvatar = player.page.getByRole('button', { name: 'Edit avatar' })
  await editAvatar.click()
  const creator = player.page.getByRole('dialog', { name: 'Edit your avatar' })
  await expect(creator).toBeVisible()
  return { ...player, editAvatar, creator }
}

test('the creator is a dialog named by its heading, and Tab never leaves it', async ({ browser }) => {
  const { page, context, creator } = await openCreator(browser, 'CreatorTab')

  for (let step = 0; step < 24; step += 1) {
    await page.keyboard.press('Tab')
    // Focus is inside the dialog, or has gone to the browser's own controls (then the body): never to the page behind.
    expect(await creator.evaluate(dialog => dialog.contains(document.activeElement) || document.activeElement === document.body)).toBe(true)
  }
  await context.close()
})

test('Escape closes the creator and focus is back on "Edit avatar"', async ({ browser }) => {
  const { page, context, creator, editAvatar } = await openCreator(browser, 'CreatorEsc')

  await page.keyboard.press('Escape')

  await expect(creator).toHaveCount(0)
  await expect(editAvatar).toBeFocused()
  await context.close()
})

test('a click on the backdrop closes the creator, a click inside does not', async ({ browser }) => {
  const { page, context, creator, editAvatar } = await openCreator(browser, 'CreatorBackdrop')

  await creator.getByRole('heading', { name: 'Edit your avatar' }).click()
  await expect(creator).toBeVisible()

  await page.mouse.click(5, 5)

  await expect(creator).toHaveCount(0)
  await expect(editAvatar).toBeFocused()
  await context.close()
})

test('the direction in view is the pressed one', async ({ browser }) => {
  const { context, creator } = await openCreator(browser, 'CreatorTabs')

  await expect(creator.getByRole('button', { name: 'Front' })).toHaveAttribute('aria-pressed', 'true')
  await creator.getByRole('button', { name: 'Side' }).click()

  await expect(creator.getByRole('button', { name: 'Side' })).toHaveAttribute('aria-pressed', 'true')
  await expect(creator.getByRole('button', { name: 'Front' })).toHaveAttribute('aria-pressed', 'false')
  await context.close()
})
