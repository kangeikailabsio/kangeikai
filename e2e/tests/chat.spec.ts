import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { leavePrivateZone } from '../support/calls'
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

  await test.step('People sizes to its content and keeps Messages pinned directly below', async () => {
    const sidebarBox = await page.locator('.members-sidebar').boundingBox()
    const peopleBox = await page.locator('.people-accordion').boundingBox()
    const messagesHeaderBox = await page.locator('.members-header', { has: messages }).boundingBox()
    const bodyMetrics = await page.locator('.members-body').evaluate((el) => {
      const contentHeight = Array.from(el.children).reduce((sum, child) => {
        const style = getComputedStyle(child)
        return sum + child.getBoundingClientRect().height + Number.parseFloat(style.marginTop) + Number.parseFloat(style.marginBottom)
      }, 0)
      return {
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        contentHeight,
      }
    })
    expect(sidebarBox).not.toBeNull()
    expect(peopleBox).not.toBeNull()
    expect(messagesHeaderBox).not.toBeNull()
    expect(bodyMetrics.scrollHeight).toBeLessThanOrEqual(bodyMetrics.clientHeight)
    expect(Math.abs(bodyMetrics.clientHeight - bodyMetrics.contentHeight)).toBeLessThanOrEqual(2)
    expect(peopleBox!.height).toBeLessThanOrEqual(sidebarBox!.height / 2 + 1)
    expect(Math.abs(messagesHeaderBox!.y - (peopleBox!.y + peopleBox!.height))).toBeLessThanOrEqual(2)
    expect(messagesHeaderBox!.y + messagesHeaderBox!.height).toBeLessThan(sidebarBox!.y + sidebarBox!.height - 100)
  })

  await test.step('People caps at 50% of drawer height and scrolls vertically on overflow', async () => {
    const originalViewport = page.viewportSize()
    await page.setViewportSize({ width: originalViewport?.width ?? 1280, height: 220 })
    await expect.poll(async () => (await page.locator('.members-sidebar').boundingBox())?.height).toBe(220)

    const sidebarBox = await page.locator('.members-sidebar').boundingBox()
    const peopleBox = await page.locator('.people-accordion').boundingBox()
    const messagesHeaderBox = await page.locator('.members-header', { has: messages }).boundingBox()
    const bodyMetrics = await page.locator('.members-body').evaluate(el => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }))
    expect(sidebarBox).not.toBeNull()
    expect(peopleBox).not.toBeNull()
    expect(messagesHeaderBox).not.toBeNull()
    expect(peopleBox!.height).toBeLessThanOrEqual(sidebarBox!.height / 2 + 1)
    expect(bodyMetrics.clientHeight).toBeGreaterThan(0)
    expect(bodyMetrics.scrollHeight).toBeGreaterThan(bodyMetrics.clientHeight)
    await expect(page.locator('.members-body')).toHaveCSS('overflow-y', 'auto')
    expect(Math.abs(messagesHeaderBox!.y - (peopleBox!.y + peopleBox!.height))).toBeLessThanOrEqual(2)

    const restoredViewport = originalViewport ?? { width: 1280, height: 720 }
    await page.setViewportSize(restoredViewport)
    await expect.poll(async () => (await page.locator('.members-sidebar').boundingBox())?.height).toBe(restoredViewport.height)
  })

  await test.step('both can be open at once, each with its own scroll', async () => {
    await messages.click()
    await expect(messages).toHaveAttribute('aria-expanded', 'true')
    await expect(people).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('.members-body')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Global' })).toBeVisible()
    await expect(page.locator('.members-body')).toHaveCSS('overflow-y', 'auto')
    await expect(page.locator('.messages-scroll')).toHaveCSS('overflow-y', 'auto')
    const peopleBox = await page.locator('.people-accordion').boundingBox()
    const messagesHeaderBox = await page.locator('.members-header', { has: messages }).boundingBox()
    expect(Math.abs(messagesHeaderBox!.y - (peopleBox!.y + peopleBox!.height))).toBeLessThanOrEqual(2)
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
    await page.locator('#messages-panel').getByRole('button', { name: label }).click()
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
  await ana.page.locator('#messages-panel').getByRole('button', { name: label }).click()
  await bruno.page.locator('#messages-panel').getByRole('button', { name: label }).click()

  await test.step('sent right after entering, the message is not dropped and reaches the zone only', async () => {
    await ana.page.getByRole('textbox', { name: 'Message' }).fill('only the desk')
    await ana.page.getByRole('button', { name: 'Send' }).click()
    await expect(ana.page.locator('.message-text', { hasText: 'only the desk' })).toBeVisible()
    await expect(bruno.page.locator('.message-text', { hasText: 'only the desk' })).toBeVisible()
    await expect(carla.page.locator('#messages-panel').getByRole('button', { name: label })).toHaveCount(0)
    await carla.page.getByRole('button', { name: 'Global' }).click()
    await expect(carla.page.locator('.message')).toHaveCount(0)
  })

  await test.step('leaving and coming back shows the earlier history', async () => {
    await teleport(ana.page, OUTSIDE_ZONES)
    await expect(ana.page.getByRole('button', { name: 'Back' })).toHaveCount(0)
    await teleport(ana.page, desk)
    await ana.page.locator('#messages-panel').getByRole('button', { name: label }).click()
    await expect(ana.page.locator('.message-text', { hasText: 'only the desk' })).toBeVisible()
  })
  await leavePrivateZone(ana.page, bruno.page)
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
    await ana.page.locator('#messages-panel').getByRole('button', { name: label }).click()
    await ana.page.getByRole('textbox', { name: 'Message' }).fill('zone ping')
    await ana.page.getByRole('button', { name: 'Send' }).click()
    await expect(ana.page.locator('.message-text', { hasText: 'zone ping' })).toBeVisible()

    await expect(brunoPeople.locator('.unread-dot')).toHaveCount(0)
    await expect(bruno.page.getByRole('button', { name: 'Messages', exact: true }).locator('.unread-badge')).toHaveCount(0)

    await bruno.page.getByRole('button', { name: 'Messages', exact: true }).click()
    await expect(bruno.page.locator('#messages-panel').getByRole('button', { name: label }).locator('.room-preview', { hasText: 'zone ping' })).toBeVisible()
    await expect(bruno.page.locator('.room-row .unread-badge')).toHaveCount(0)
    await expect(bruno.page.getByRole('button', { name: 'Messages', exact: true }).locator('.unread-badge')).toHaveCount(0)
    await expect(brunoPeople.locator('.unread-dot')).toHaveCount(0)
  })

  await leavePrivateZone(ana.page, bruno.page)
  await ana.context.close()
  await bruno.context.close()
})

test('channels show a green unseen dot when a message arrives after leaving the chat context', async ({ browser }) => {
  const ana = await newPlayer(browser, 'ChatUnseenAna')
  const bruno = await newPlayer(browser, 'ChatUnseenBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  const label = privateZoneLabel('desk-01')
  const desk = privateZoneCenter('desk-01')
  await teleport(ana.page, desk)
  await teleport(bruno.page, desk)

  await openGlobal(ana.page)
  await openGlobal(bruno.page)
  await bruno.page.getByRole('button', { name: 'Back' }).click()

  const brunoGlobalRow = bruno.page.locator('.room-row', { hasText: 'Global' })
  const brunoZoneRow = bruno.page.locator('.room-row', { hasText: label })

  await test.step('Global shows the green unseen dot after receiving a new message and clears after viewing again', async () => {
    await expect(brunoGlobalRow.locator('.unseen-dot')).toHaveCount(0)
    await ana.page.getByRole('textbox', { name: 'Message' }).fill('new global msg')
    await ana.page.getByRole('button', { name: 'Send' }).click()
    await expect(ana.page.locator('.message-text', { hasText: 'new global msg' })).toBeVisible()

    await expect(brunoGlobalRow.locator('.unseen-dot')).toBeVisible()
    await expect(brunoGlobalRow.locator('.unread-badge')).toHaveCount(0)

    await brunoGlobalRow.click()
    await expect(bruno.page.locator('.message-text', { hasText: 'new global msg' })).toBeVisible()
    await bruno.page.getByRole('button', { name: 'Back' }).click()
    await expect(brunoGlobalRow.locator('.unseen-dot')).toHaveCount(0)
  })

  await test.step('zone room shows the green unseen dot when a message arrives after leaving it', async () => {
    await brunoZoneRow.click()
    await bruno.page.getByRole('button', { name: 'Back' }).click()
    await expect(brunoZoneRow.locator('.unseen-dot')).toHaveCount(0)

    await ana.page.getByRole('button', { name: 'Back' }).click()
    await ana.page.locator('.room-row', { hasText: label }).click()
    await ana.page.getByRole('textbox', { name: 'Message' }).fill('new zone msg')
    await ana.page.getByRole('button', { name: 'Send' }).click()
    await expect(ana.page.locator('.message-text', { hasText: 'new zone msg' })).toBeVisible()

    await expect(brunoZoneRow.locator('.unseen-dot')).toBeVisible()
    await expect(brunoZoneRow.locator('.unread-badge')).toHaveCount(0)

    await brunoZoneRow.click()
    await expect(bruno.page.locator('.message-text', { hasText: 'new zone msg' })).toBeVisible()
    await bruno.page.getByRole('button', { name: 'Back' }).click()
    await expect(brunoZoneRow.locator('.unseen-dot')).toHaveCount(0)
  })

  await leavePrivateZone(ana.page, bruno.page)
  await ana.context.close()
  await bruno.context.close()
})

/** The profile panel of a person, opened from their row in People. */
function profileOf(page: Page) {
  return page.getByRole('dialog', { name: 'Avatar profile' })
}

test('the chat icon in People opens the private conversation, listed after Global; nobody gets one for themselves', async ({ browser }) => {
  const ana = await newPlayer(browser, 'DmIconAna')
  const bruno = await newPlayer(browser, 'DmIconBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await ana.page.getByRole('button', { name: 'People', exact: true }).click()
  const row = ana.page.getByRole('button', { name: /^DmIconBruno / })
  const icon = ana.page.getByRole('button', { name: 'Message DmIconBruno', exact: true })

  await test.step('the row and the icon are siblings, and there is no icon for yourself', async () => {
    await expect(icon).toBeVisible()
    await expect(ana.page.locator('.member-row button, .member-row .member-message')).toHaveCount(0)
    await expect(ana.page.getByRole('button', { name: /^Message DmIconAna/ })).toHaveCount(0)
    await expect(ana.page.locator('.member-message')).toHaveCount(1)
  })

  await test.step('the profile button still opens the profile and gives focus back', async () => {
    await row.click()
    await expect(profileOf(ana.page)).toBeVisible()
    await ana.page.keyboard.press('Escape')
    await expect(row).toBeFocused()
  })

  await test.step('the icon opens Messages straight on the conversation', async () => {
    await expect(ana.page.locator('#messages-panel')).toBeHidden()
    await icon.click()
    await expect(ana.page.locator('#messages-panel')).toBeVisible()
    await expect(ana.page.getByRole('heading', { name: 'DmIconBruno' })).toBeVisible()
    await ana.page.getByRole('button', { name: 'Back' }).click()
    await expect(ana.page.locator('.room-row .room-title')).toHaveText(['Global', 'DmIconBruno'])
  })
  await ana.context.close()
  await bruno.context.close()
})

test('Message in the profile opens the conversation, two people trade messages, and it is hidden on your own profile', async ({ browser }) => {
  const ana = await newPlayer(browser, 'DmChatAna')
  const bruno = await newPlayer(browser, 'DmChatBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await ana.page.getByRole('button', { name: 'People', exact: true }).click()
  await bruno.page.getByRole('button', { name: 'People', exact: true }).click()

  await test.step('no Message button on your own profile', async () => {
    await ana.page.getByRole('button', { name: /^You / }).click()
    await expect(profileOf(ana.page)).toBeVisible()
    await expect(profileOf(ana.page).getByRole('button', { name: 'Message', exact: true })).toHaveCount(0)
    await ana.page.keyboard.press('Escape')
  })

  await test.step('Message on a remote profile opens Messages on the conversation', async () => {
    await ana.page.getByRole('button', { name: /^DmChatBruno / }).click()
    await profileOf(ana.page).getByRole('button', { name: 'Message', exact: true }).click()
    await expect(ana.page.getByRole('heading', { name: 'DmChatBruno' })).toBeVisible()
  })

  await test.step('messages go both ways in real time', async () => {
    await ana.page.getByRole('textbox', { name: 'Message', exact: true }).fill('psst, bruno')
    await ana.page.getByRole('button', { name: 'Send' }).click()
    await expect(ana.page.locator('.message-text', { hasText: 'psst, bruno' })).toBeVisible()
    // Bruno gets the room listed after Global, without opening it.
    await bruno.page.getByRole('button', { name: 'Messages', exact: true }).click()
    await expect(bruno.page.locator('.room-row .room-title')).toHaveText(['Global', 'DmChatAna'])
    await bruno.page.locator('.room-row', { hasText: 'DmChatAna' }).click()
    await expect(bruno.page.locator('.message-text', { hasText: 'psst, bruno' })).toBeVisible()
    await bruno.page.getByRole('textbox', { name: 'Message', exact: true }).fill('hi ana')
    await bruno.page.getByRole('textbox', { name: 'Message', exact: true }).press('Enter')
    await expect(ana.page.locator('.message-text', { hasText: 'hi ana' })).toBeVisible()
  })
  await ana.context.close()
  await bruno.context.close()
})

test('a Busy peer keeps the conversation readable but blocks sending; the Message button stays enabled', async ({ browser }) => {
  const ana = await newPlayer(browser, 'DmBusyAna')
  const bruno = await newPlayer(browser, 'DmBusyBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await ana.page.getByRole('button', { name: 'People', exact: true }).click()
  await ana.page.getByRole('button', { name: 'Message DmBusyBruno', exact: true }).click()
  const field = ana.page.getByRole('textbox', { name: 'Message', exact: true })
  await field.fill('before busy')
  await ana.page.getByRole('button', { name: 'Send' }).click()
  await expect(ana.page.locator('.message-text', { hasText: 'before busy' })).toBeVisible()

  await bruno.page.getByRole('button', { name: 'Busy', exact: true }).click()

  await expect(ana.page.getByRole('status').filter({ hasText: 'DmBusyBruno is busy' })).toBeVisible()
  await expect(field).toBeDisabled()
  await expect(ana.page.getByRole('button', { name: 'Send' })).toBeDisabled()
  await expect(ana.page.locator('.message-text', { hasText: 'before busy' })).toBeVisible()

  await ana.page.getByRole('button', { name: /^DmBusyBruno Busy/ }).click()
  await expect(profileOf(ana.page).getByRole('button', { name: 'Message', exact: true })).toBeEnabled()

  await bruno.page.getByRole('button', { name: 'Busy', exact: true }).click()
  await expect(field).toBeEnabled()
  await ana.context.close()
  await bruno.context.close()
})

test('when the peer disconnects, the history stays readable with a warning and sending off', async ({ browser }) => {
  const ana = await newPlayer(browser, 'DmGoneAna')
  const bruno = await newPlayer(browser, 'DmGoneBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  await ana.page.getByRole('button', { name: 'People', exact: true }).click()
  await ana.page.getByRole('button', { name: 'Message DmGoneBruno', exact: true }).click()
  const field = ana.page.getByRole('textbox', { name: 'Message', exact: true })
  await field.fill('are you there')
  await field.press('Enter')
  await expect(ana.page.locator('.message-text', { hasText: 'are you there' })).toBeVisible()

  await bruno.context.close()

  // The server keeps a dropped avatar for its reconnection grace period (15s) before removing it.
  await expect(ana.page.getByRole('status').filter({ hasText: 'DmGoneBruno is offline' })).toBeVisible({ timeout: 30_000 })
  await expect(field).toBeDisabled()
  await expect(ana.page.getByRole('button', { name: 'Send' })).toBeDisabled()
  await expect(ana.page.locator('.message-text', { hasText: 'are you there' })).toBeVisible()
  await ana.page.getByRole('button', { name: 'Back' }).click()
  await expect(ana.page.locator('.room-row .room-title')).toHaveText(['Global', 'DmGoneBruno'])
  await ana.context.close()
})

test('when local user is Busy, Messages collapses and is disabled, DM triggers are disabled, People stays accessible, Global and zone messages do not arrive, and DM sending is blocked', async ({ browser }) => {
  const ana = await newPlayer(browser, 'LocalBusyAna')
  const bruno = await newPlayer(browser, 'LocalBusyBruno')
  await enterTheOffice(ana.page)
  await enterTheOffice(bruno.page)
  const label = privateZoneLabel('desk-01')
  const desk = privateZoneCenter('desk-01')
  await teleport(ana.page, desk)
  await teleport(bruno.page, desk)

  await openMessages(ana.page)
  const anaPeopleToggle = ana.page.getByRole('button', { name: /^People \(/ })
  const anaMessagesToggle = ana.page.getByRole('button', { name: 'Messages', exact: true })
  const anaDmIcon = ana.page.getByRole('button', { name: 'Message LocalBusyBruno', exact: true })
  await expect(anaMessagesToggle).toHaveAttribute('aria-expanded', 'true')
  await expect(ana.page.locator('#messages-panel')).toBeVisible()

  await test.step('entering Busy collapses and disables Messages and disables DM triggers while People remains accessible', async () => {
    await ana.page.getByRole('button', { name: 'Busy', exact: true }).click()
    await expect(anaMessagesToggle).toHaveAttribute('aria-expanded', 'false')
    await expect(anaMessagesToggle).toBeDisabled()
    await expect(ana.page.locator('#messages-panel')).toBeHidden()
    await expect(anaDmIcon).toBeDisabled()
    await expect(anaPeopleToggle).toBeVisible()
    await expect(anaPeopleToggle).toHaveAttribute('aria-expanded', 'true')

    await ana.page.getByRole('button', { name: /^LocalBusyBruno / }).click()
    await expect(profileOf(ana.page)).toBeVisible()
    await expect(profileOf(ana.page).getByRole('button', { name: 'Message', exact: true })).toBeDisabled()
    await ana.page.keyboard.press('Escape')
  })

  await test.step('Global and zone messages sent while Ana is Busy do not reach Ana, and DM sending is blocked on the sender UI', async () => {
    await openGlobal(bruno.page)
    await bruno.page.getByRole('textbox', { name: 'Message' }).fill('global while busy')
    await bruno.page.getByRole('button', { name: 'Send' }).click()
    await expect(bruno.page.locator('.message-text', { hasText: 'global while busy' })).toBeVisible()

    await bruno.page.getByRole('button', { name: 'Back' }).click()
    await bruno.page.getByRole('button', { name: label, exact: true }).click()
    await bruno.page.getByRole('textbox', { name: 'Message' }).fill('zone while busy')
    await bruno.page.getByRole('button', { name: 'Send' }).click()
    await expect(bruno.page.locator('.message-text', { hasText: 'zone while busy' })).toBeVisible()

    await bruno.page.getByRole('button', { name: 'Message LocalBusyAna', exact: true }).click()
    await expect(bruno.page.getByRole('status').filter({ hasText: 'LocalBusyAna is busy' })).toBeVisible()
    await expect(bruno.page.getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  await test.step('leaving Busy re-enables Messages and DM triggers, and missed messages do not appear', async () => {
    await ana.page.getByRole('button', { name: 'Busy', exact: true }).click()
    await expect(anaMessagesToggle).toBeEnabled()
    await expect(anaDmIcon).toBeEnabled()
    await expect(ana.page.getByRole('button', { name: 'People', exact: true }).locator('.unread-dot')).toHaveCount(0)

    await anaMessagesToggle.click()
    await expect(anaMessagesToggle).toHaveAttribute('aria-expanded', 'true')
    await expect(ana.page.locator('.room-row .room-title')).toHaveText(['Global', label])

    await ana.page.getByRole('button', { name: 'Global' }).click()
    await expect(ana.page.locator('.message')).toHaveCount(0)
    await ana.page.getByRole('button', { name: 'Back' }).click()

    await ana.page.getByRole('button', { name: label, exact: true }).click()
    await expect(ana.page.locator('.message')).toHaveCount(0)

    await ana.page.getByRole('button', { name: /^LocalBusyBruno / }).click()
    await expect(profileOf(ana.page).getByRole('button', { name: 'Message', exact: true })).toBeEnabled()
  })

  await leavePrivateZone(ana.page, bruno.page)
  await ana.context.close()
  await bruno.context.close()
})
