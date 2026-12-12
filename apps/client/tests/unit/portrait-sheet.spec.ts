import type { CharacterSelection } from '@kangeikai/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const composeCharacterSheets = vi.fn()
vi.mock('$lib/character/compose-character', () => ({ composeCharacterSheets: (selection: CharacterSelection) => composeCharacterSheets(selection) }))

function selection(body: number): CharacterSelection {
  return { body, eyes: 1, outfit: { style: 1, variant: 1 }, hairstyle: { style: 1, variant: 1 }, accessory: null }
}

describe('portraitSheetUrl', () => {
  beforeEach(() => {
    vi.resetModules()
    composeCharacterSheets.mockReset()
  })

  it('is the idle sheet composed from the selection', async () => {
    composeCharacterSheets.mockResolvedValue({ idle: 'data:idle', walk: 'data:walk' })
    const { portraitSheetUrl } = await import('$lib/character/portrait-sheet')

    expect(await portraitSheetUrl(selection(1))).toBe('data:idle')
    expect(composeCharacterSheets).toHaveBeenCalledWith(selection(1))
  })

  it('composes a selection once, however many rows and panels ask for it', async () => {
    composeCharacterSheets.mockResolvedValue({ idle: 'data:idle', walk: 'data:walk' })
    const { portraitSheetUrl } = await import('$lib/character/portrait-sheet')

    await Promise.all([portraitSheetUrl(selection(1)), portraitSheetUrl(selection(1))])
    await portraitSheetUrl({ ...selection(1) })

    expect(composeCharacterSheets).toHaveBeenCalledTimes(1)
  })

  it('composes a different selection separately', async () => {
    composeCharacterSheets.mockImplementation(async (chosen: CharacterSelection) => ({ idle: `data:${chosen.body}`, walk: '' }))
    const { portraitSheetUrl } = await import('$lib/character/portrait-sheet')

    expect(await portraitSheetUrl(selection(1))).toBe('data:1')
    expect(await portraitSheetUrl(selection(2))).toBe('data:2')
  })

  it('does not remember a failure: the next ask tries again', async () => {
    composeCharacterSheets.mockRejectedValueOnce(new Error('broken piece')).mockResolvedValueOnce({ idle: 'data:idle', walk: '' })
    const { portraitSheetUrl } = await import('$lib/character/portrait-sheet')

    await expect(portraitSheetUrl(selection(1))).rejects.toThrow('broken piece')
    expect(await portraitSheetUrl(selection(1))).toBe('data:idle')
  })
})
