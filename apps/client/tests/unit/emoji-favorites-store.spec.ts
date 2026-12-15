import {
  DEFAULT_EMOJI_FAVORITES,
  EMOJI_FAVORITES_STORAGE_KEY,
  EmojiFavoritesStore,
} from '$lib/reactions/emoji-favorites-store'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

function createMemoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: key => data.get(key) ?? null,
    key: index => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key)
    },
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

describe('emoji favorites store', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns the 5 default codepoints when nothing is stored', () => {
    const store = new EmojiFavoritesStore()
    expect(store.load()).toEqual(DEFAULT_EMOJI_FAVORITES)
  })

  it('persists and restores positional slots including empty (null) slots', () => {
    const store = new EmojiFavoritesStore()
    store.save(['1f525', null, '1f602', null, '1f680'])
    expect(store.load()).toEqual(['1f525', null, '1f602', null, '1f680'])
  })

  it('recovers to defaults when stored JSON is malformed, wrong length, or contains invalid codepoints', () => {
    const store = new EmojiFavoritesStore()

    localStorage.setItem(EMOJI_FAVORITES_STORAGE_KEY, '{not-json')
    expect(store.load()).toEqual(DEFAULT_EMOJI_FAVORITES)

    localStorage.setItem(EMOJI_FAVORITES_STORAGE_KEY, JSON.stringify(['1f44d', '2764']))
    expect(store.load()).toEqual(DEFAULT_EMOJI_FAVORITES)

    localStorage.setItem(
      EMOJI_FAVORITES_STORAGE_KEY,
      JSON.stringify(['1f44d', 'INVALID', '1f602', '1f44f', '1f389']),
    )
    expect(store.load()).toEqual(DEFAULT_EMOJI_FAVORITES)

    localStorage.setItem(
      EMOJI_FAVORITES_STORAGE_KEY,
      JSON.stringify(['👍', '2764', '1f602', '1f44f', '1f389']),
    )
    expect(store.load()).toEqual(DEFAULT_EMOJI_FAVORITES)
  })

  it('degrades safely when localStorage throws on read or write', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    })

    const store = new EmojiFavoritesStore()
    expect(store.load()).toEqual(DEFAULT_EMOJI_FAVORITES)
    expect(() => store.save(['1f44d', null, null, null, null])).not.toThrow()
  })
})
