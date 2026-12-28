import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { enterTheOffice, position, teleport } from '../support/game'
import { OUTSIDE_ZONES, privateZoneCenter, privateZoneLabel } from '../support/zones'

const SIDEBAR_WIDTH = 380

/** Opens the sidebar, expands Messages next to People and goes into the Global room. */
async function openGlobal(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'People', exact: true }).click()
  await page.getByRole('button', { name: 'Messages', exact: true }).click()
  await page.getByRole('button', { name: 'Global' }).click()
}

test('the sidebar has two independent accordions: People open, Messages closed', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'ChatLayout')
  await enterTheOffice(page)
  await page.getByRole('button', { name: 'People', exact: true }).click()
  const people = page.getByRole('button', { name: /^People \(/ })
  const messages = page.getByRole('button', { name: 'Messages', exact: true })

  await test.step('the sidebar is 380px wide, People open and Messages closed', async () => {
    const box = await page.locator('.members-sidebar').boundingBox()
    expect(box?.width).toBe(SIDEBAR_WIDTH)
    await expect(people).toHaveAttribute('aria-expanded', 'true')
    await expect(messages).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('.members-body')).toBeVisible()
    await expect(page.locator('#messages-panel')).toBeHidden()
  })

  await test.step('both can be open at once, each with its own scroll', async () => {
    await messages.click()
    await expect(messages).toHaveAttribute('aria-expanded', 'true')
    await expect(people).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('.members-body')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Global' })).toBeVisible()
    await expect(page.locator('.members-body')).toHaveCSS('overflow-y', 'auto')
    await expect(page.locator('.messages-scroll')).toHaveCSS('overflow-y', 'auto')
    await people.click()
    await expect(people).toHaveAttribute('aria-expanded', 'false')
    await expect(messages).toHaveAttribute('aria-expanded', 'true')
  })
  await context.close()
})

test('Global is always listed, opens with a Back button, and Back returns to the list', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'ChatBack')
  await enterTheOffice(page)
  await openGlobal(page)

  const back = page.getByRole('button', { name: 'Back' })
  await expect(back).toHaveAttribute('title', 'Back')
  await expect(page.getByRole('heading', { name: 'Global' })).toBeVisible()

  await back.click()
  await expect(page.getByRole('button', { name: 'Global' })).toBeVisible()
  await expect(back).toHaveCount(0)
  await context.close()
})

test('a message shows up for everyone only as the server echoes it, as plain text', async ({ browser }) => {
  const ana = await newPlayer(browser, 'ChatAna')
  const bruno = await newPlayer(browser, 'ChatBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await openGlobal(ana.page)
  await openGlobal(bruno.page)
  const field = ana.page.getByRole('textbox', { name: 'Message' })
  const send = ana.page.getByRole('button', { name: 'Send' })

  await test.step('Enter sends, and both people read it', async () => {
    await field.fill('hello everyone')
    await field.press('Enter')
    await expect(ana.page.locator('.message-text', { hasText: 'hello everyone' })).toBeVisible()
    await expect(bruno.page.locator('.message-text', { hasText: 'hello everyone' })).toBeVisible()
    await expect(bruno.page.locator('.message-author', { hasText: 'ChatAna' })).toBeVisible()
    await expect(field).toHaveValue('')
  })

  await test.step('blank text is not sent', async () => {
    await expect(send).toBeDisabled()
    await field.fill('   ')
    await expect(send).toBeDisabled()
    await field.press('Enter')
    await expect(ana.page.locator('.message')).toHaveCount(1)
  })

  await test.step('HTML is shown literally', async () => {
    await field.fill('<img src=x onerror="window.__xss = true">')
    await send.click()
    await expect(bruno.page.locator('.message-text', { hasText: '<img src=x onerror=' })).toBeVisible()
    await expect(bruno.page.locator('.messages img')).toHaveCount(0)
    expect(await bruno.page.evaluate(() => (window as unknown as { __xss?: boolean }).__xss)).toBeUndefined()
  })
  await ana.context.close()
  await bruno.context.close()
})

test('the editor grows to five lines, then scrolls; Shift+Enter breaks the line; Send is full width', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'ChatEditor')
  await enterTheOffice(page)
  await openGlobal(page)
  const field = page.getByRole('textbox', { name: 'Message' })
  const send = page.getByRole('button', { name: 'Send' })
  const heightOf = async (): Promise<number> => (await field.boundingBox())?.height ?? 0

  const oneLine = await heightOf()
  await field.pressSequentially('one')
  await field.press('Shift+Enter')
  await field.pressSequentially('two')
  await expect(field).toHaveValue('one\ntwo')
  expect(await heightOf()).toBeGreaterThan(oneLine)

  for (let line = 0; line < 8; line++) {
    await field.press('Shift+Enter')
    await field.pressSequentially(`line ${line}`)
  }
  const grown = await heightOf()
  expect(grown).toBeLessThan(oneLine * 6)
  await expect(field).toHaveCSS('overflow-y', 'auto')
  await field.pressSequentially('more')
  expect(await heightOf()).toBe(grown)

  const [fieldBox, sendBox] = [await field.boundingBox(), await send.boundingBox()]
  expect(sendBox?.width).toBe(fieldBox?.width)

  await field.press('Enter')
  await expect(field).toHaveValue('')
  await expect.poll(heightOf).toBe(oneLine)
  await context.close()
})

test('typing in the composer does not move the avatar', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'ChatKeys')
  await enterTheOffice(page)
  await openGlobal(page)
  const before = await position(page)

  await page.getByRole('textbox', { name: 'Message' }).click()
  await page.keyboard.type('wasd WASD', { delay: 30 })
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(400)
  await page.keyboard.up('ArrowRight')

  expect(await position(page)).toEqual(before)
  await context.close()
})

test('reloading the page clears the history', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'ChatReload')
  await enterTheOffice(page)
  await openGlobal(page)
  await page.getByRole('textbox', { name: 'Message' }).fill('gone after reload')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.locator('.message-text', { hasText: 'gone after reload' })).toBeVisible()

  await page.reload()
  await enterTheOffice(page)
  await openGlobal(page)
  await expect(page.locator('.message')).toHaveCount(0)
  await context.close()
})

/** Opens the sidebar and expands Messages, leaving the list on screen. */
async function openMessages(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'People', exact: true }).click()
  await page.getByRole('button', { name: 'Messages', exact: true }).click()
}

test('inside a private zone the list shows Global, the zone room by its label, and leaving removes it', async ({ browser }) => {
  const { page, context } = await newPlayer(browser, 'ChatZoneList')
  await enterTheOffice(page)
  await openMessages(page)
  const label = privateZoneLabel('desk-01')
  const rows = page.locator('.room-row .room-title')

  await expect(rows).toHaveText(['Global'])

  await test.step('entering the zone adds its room right after Global', async () => {
    await teleport(page, privateZoneCenter('desk-01'))
    await expect(rows).toHaveText(['Global', label])
  })

  await test.step('leaving to the open floor removes it', async () => {
    await teleport(page, OUTSIDE_ZONES)
    await expect(rows).toHaveText(['Global'])
  })

  await test.step('an open zone room goes back to the list on leaving', async () => {
    await teleport(page, privateZoneCenter('desk-01'))
    await page.getByRole('button', { name: label }).click()
    await expect(page.getByRole('heading', { name: label })).toBeVisible()
    await teleport(page, OUTSIDE_ZONES)
    await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0)
    await expect(rows).toHaveText(['Global'])
  })
  await context.close()
})

test('a zone message reaches only who is in the zone, and coming back shows the history', async ({ browser }) => {
  const ana = await newPlayer(browser, 'ChatZoneAna')
  const bruno = await newPlayer(browser, 'ChatZoneBruno')
  const carla = await newPlayer(browser, 'ChatZoneCarla')
  for (const player of [ana, bruno, carla])
    await enterTheOffice(player.page)
  const label = privateZoneLabel('desk-01')
  const desk = privateZoneCenter('desk-01')
  await teleport(ana.page, desk)
  await teleport(bruno.page, desk)
  await openMessages(ana.page)
  await openMessages(bruno.page)
  await openMessages(carla.page)
  await ana.page.getByRole('button', { name: label }).click()
  await bruno.page.getByRole('button', { name: label }).click()

  await test.step('sent right after entering, the message is not dropped and reaches the zone only', async () => {
    await ana.page.getByRole('textbox', { name: 'Message' }).fill('only the desk')
    await ana.page.getByRole('button', { name: 'Send' }).click()
    await expect(ana.page.locator('.message-text', { hasText: 'only the desk' })).toBeVisible()
    await expect(bruno.page.locator('.message-text', { hasText: 'only the desk' })).toBeVisible()
    await expect(carla.page.getByRole('button', { name: label })).toHaveCount(0)
    await carla.page.getByRole('button', { name: 'Global' }).click()
    await expect(carla.page.locator('.message')).toHaveCount(0)
  })

  await test.step('leaving and coming back shows the earlier history', async () => {
    await teleport(ana.page, OUTSIDE_ZONES)
    await expect(ana.page.getByRole('button', { name: 'Back' })).toHaveCount(0)
    await teleport(ana.page, desk)
    await ana.page.getByRole('button', { name: label }).click()
    await expect(ana.page.locator('.message-text', { hasText: 'only the desk' })).toBeVisible()
  })
  await ana.context.close()
  await bruno.context.close()
  await carla.context.close()
})

test('global and zone messages do not show unread indicators', async ({ browser }) => {
  const ana = await newPlayer(browser, 'ChatUnreadAna')
  const bruno = await newPlayer(browser, 'ChatUnreadBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  const label = privateZoneLabel('desk-01')
  const desk = privateZoneCenter('desk-01')
  await teleport(ana.page, desk)
  await teleport(bruno.page, desk)
  await openGlobal(ana.page)

  const brunoPeople = bruno.page.getByRole('button', { name: 'People', exact: true })
  await expect(brunoPeople).toBeVisible()

  await test.step('receiving a global message with the sidebar closed shows no dot or badge', async () => {
    await ana.page.getByRole('textbox', { name: 'Message' }).fill('global ping')
    await ana.page.getByRole('button', { name: 'Send' }).click()
    await expect(ana.page.locator('.message-text', { hasText: 'global ping' })).toBeVisible()
    await expect(brunoPeople.locator('.unread-dot')).toHaveCount(0)

    await brunoPeople.click()
    const brunoMessages = bruno.page.getByRole('button', { name: 'Messages', exact: true })
    await expect(brunoMessages.locator('.unread-badge')).toHaveCount(0)

    await brunoMessages.click()
    await expect(bruno.page.getByRole('button', { name: 'Global' }).locator('.room-preview', { hasText: 'global ping' })).toBeVisible()
    await expect(bruno.page.locator('.room-row .unread-badge')).toHaveCount(0)
    await expect(brunoMessages.locator('.unread-badge')).toHaveCount(0)
    await expect(brunoPeople.locator('.unread-dot')).toHaveCount(0)
  })

  await test.step('receiving a zone message with Messages collapsed shows no dot or badge', async () => {
    await bruno.page.getByRole('button', { name: 'Messages', exact: true }).click()
    await ana.page.getByRole('button', { name: 'Back' }).click()
    await ana.page.getByRole('button', { name: label }).click()
    await ana.page.getByRole('textbox', { name: 'Message' }).fill('zone ping')
    await ana.page.getByRole('button', { name: 'Send' }).click()
    await expect(ana.page.locator('.message-text', { hasText: 'zone ping' })).toBeVisible()

    await expect(brunoPeople.locator('.unread-dot')).toHaveCount(0)
    await expect(bruno.page.getByRole('button', { name: 'Messages', exact: true }).locator('.unread-badge')).toHaveCount(0)

    await bruno.page.getByRole('button', { name: 'Messages', exact: true }).click()
    await expect(bruno.page.getByRole('button', { name: label }).locator('.room-preview', { hasText: 'zone ping' })).toBeVisible()
    await expect(bruno.page.locator('.room-row .unread-badge')).toHaveCount(0)
    await expect(bruno.page.getByRole('button', { name: 'Messages', exact: true }).locator('.unread-badge')).toHaveCount(0)
    await expect(brunoPeople.locator('.unread-dot')).toHaveCount(0)
  })

  await ana.context.close()
  await bruno.context.close()
})
