import { expect, test } from '@playwright/test'
import { newPlayer } from '../support/accounts'
import { fakeVoiceFile } from '../support/fake-voice'
import { enterTheOffice, muteButton, speakingNames, teleport, waitForRoom } from '../support/game'

// The fake microphone plays a continuous voice-like sound, so LiveKit's speaker detection hears it.
test.use({
  launchOptions: {
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${fakeVoiceFile()}`],
  },
})

test('a person speaking has a bubble the others see, until they mute', async ({ browser }) => {
  const ana = await newPlayer(browser, 'SpeakAna')
  const bruno = await newPlayer(browser, 'SpeakBruno')
  await enterTheOffice(ana.page, { microphone: false })
  await enterTheOffice(bruno.page, { microphone: true })

  // The speaker sees their own, and so does the other.
  await expect.poll(() => speakingNames(bruno.page), { timeout: 20_000 }).toContain('SpeakBruno')
  await expect.poll(() => speakingNames(ana.page), { timeout: 20_000 }).toContain('SpeakBruno')
  // Someone with the microphone off never has one.
  expect(await speakingNames(ana.page)).not.toContain('SpeakAna')

  await muteButton(bruno.page).click()

  await expect.poll(() => speakingNames(bruno.page)).not.toContain('SpeakBruno')
  await expect.poll(() => speakingNames(ana.page)).not.toContain('SpeakBruno')
  await ana.context.close()
  await bruno.context.close()
})

// Inside Desk 1 (two points of it), and on the open floor.
const DESK_1 = { x: 350, y: 392 }
const DESK_1_TOO = { x: 390, y: 392 }
const OPEN_FLOOR = { x: 330, y: 560 }

test('someone speaking inside a private area has a bubble for people outside it', async ({ browser }) => {
  const ana = await newPlayer(browser, 'ZoneAna')
  const bruno = await newPlayer(browser, 'ZoneBruno')
  const carla = await newPlayer(browser, 'ZoneCarla')
  await enterTheOffice(ana.page, { microphone: false })
  await enterTheOffice(bruno.page, { microphone: true })
  await enterTheOffice(carla.page, { microphone: false })
  await teleport(ana.page, OPEN_FLOOR)
  await teleport(bruno.page, DESK_1)
  await teleport(carla.page, DESK_1_TOO)
  // Bruno has left the office's LiveKit room for the zone's: Ana, outside, can no longer hear them.
  await waitForRoom(bruno.page, 'private')

  await expect.poll(() => speakingNames(ana.page), { timeout: 20_000 }).toContain('ZoneBruno')

  await muteButton(bruno.page).click()
  await expect.poll(() => speakingNames(ana.page)).not.toContain('ZoneBruno')
  await ana.context.close()
  await bruno.context.close()
  await carla.context.close()
})
