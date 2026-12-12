import type { CharacterSelection } from '@kangeikai/shared'
import { composeCharacterSheets } from '$lib/character/compose-character'

const sheets = new Map<string, Promise<string>>()

/**
 * The idle sheet of a customised character, for portraits (the People list and the profile
 * panel). Composing draws a canvas per piece, so each selection is composed once and shared by
 * every row and panel that shows it; a failure is not kept, so the next ask tries again.
 */
export function portraitSheetUrl(selection: CharacterSelection): Promise<string> {
  const key = JSON.stringify(selection)
  let sheet = sheets.get(key)
  if (!sheet) {
    sheet = composeCharacterSheets(selection).then(composed => composed.idle)
    sheets.set(key, sheet)
    sheet.catch(() => sheets.delete(key))
  }
  return sheet
}
