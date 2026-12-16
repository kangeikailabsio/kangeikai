import { reactionCodepointSchema } from '@kangeikai/shared'
import * as v from 'valibot'

/** Single `localStorage` key storing the participant's 5 positional favorite reaction slots. */
export const EMOJI_FAVORITES_STORAGE_KEY = 'kangeikai:emoji-favorites'

/** Fixed 5-slot positional tuple of Twemoji codepoints (`null` = empty slot). */
export type EmojiFavoriteSlots = [
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
]

/** Default favorites for keys 1–5: 👍, ❤️, 😂, 👏, 🎉. */
export const DEFAULT_EMOJI_FAVORITES: readonly [string, string, string, string, string] = [
  '1f44d',
  '2764',
  '1f602',
  '1f44f',
  '1f389',
]

function cloneDefaultFavorites(): EmojiFavoriteSlots {
  return [...DEFAULT_EMOJI_FAVORITES] as EmojiFavoriteSlots
}

const favoriteSlotSchema = v.nullable(reactionCodepointSchema)

const storedFavoritesSchema = v.fallback(
  v.tuple([
    favoriteSlotSchema,
    favoriteSlotSchema,
    favoriteSlotSchema,
    favoriteSlotSchema,
    favoriteSlotSchema,
  ]),
  cloneDefaultFavorites,
)

/**
 * Wraps `localStorage` for the 5 positional favorite emoji reaction slots.
 * Corrupted payloads, invalid codepoints, wrong lengths, or blocked storage degrade safely
 * to `DEFAULT_EMOJI_FAVORITES` on read and a silent no-op on write.
 */
export class EmojiFavoritesStore {
  load(): EmojiFavoriteSlots {
    try {
      const raw = localStorage.getItem(EMOJI_FAVORITES_STORAGE_KEY)
      if (raw === null) {
        return cloneDefaultFavorites()
      }
      return v.parse(storedFavoritesSchema, JSON.parse(raw))
    }
    catch {
      return cloneDefaultFavorites()
    }
  }

  /** Best-effort — a thrown/disabled `localStorage` silently does nothing. */
  save(slots: EmojiFavoriteSlots): void {
    try {
      localStorage.setItem(EMOJI_FAVORITES_STORAGE_KEY, JSON.stringify(slots))
    }
    catch {
      // Storage unavailable — the choice still applies for this session, it just won't stick.
    }
  }
}
