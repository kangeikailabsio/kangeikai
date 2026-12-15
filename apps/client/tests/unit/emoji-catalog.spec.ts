import type { RawCompactEmoji } from '$lib/reactions/emoji-catalog'
import {
  buildEmojiCatalog,
  DEFAULT_EMOJI_SEARCH_LIMIT,
  emojiSvgUrl,
  loadEmojiCatalog,
  normalizeSearchText,
  searchEmojiCatalog,
  toTwemojiCodepoint,
} from '$lib/reactions/emoji-catalog'
import { describe, expect, it } from 'vitest'

const SAMPLE_RAW: RawCompactEmoji[] = [
  { hexcode: '2764-FE0F', label: 'red heart', unicode: '❤️', tags: ['love', 'heart'], order: 20 },
  { hexcode: '1F499', label: 'heart', unicode: '💙', shortcodes: ['blue_heart'], order: 30 },
  { hexcode: '1F493', label: 'heartbeat', unicode: '💓', tags: ['pulse'], order: 10 },
  { hexcode: '1F60D', label: 'sweetheart face', unicode: '😍', tags: ['adoration'], order: 5 },
  { hexcode: '1F970', label: 'smiling face with hearts', unicode: '🥰', shortcodes: ['heart_smile'], order: 15 },
  { hexcode: '2615', label: 'café beverage', unicode: '☕', tags: ['crème', 'coffee'], order: 40 },
  { hexcode: '1F44D', label: 'thumbs up', unicode: '👍', tags: ['approve'], shortcodes: ['+1'], order: 1 },
  { hexcode: '1F3C3-200D-2640-FE0F', label: 'woman running', unicode: '🏃‍♀️', order: 50 },
]

describe('emoji-catalog', () => {
  it('normalizes search text case-insensitively and without diacritics', () => {
    expect(normalizeSearchText('  CAFÉ Crème  ')).toBe('cafe creme')
    expect(normalizeSearchText('HeArT')).toBe('heart')
  })

  it('converts Emojibase hexcodes to self-hosted Twemoji codepoints and URLs', () => {
    expect(toTwemojiCodepoint('2764-FE0F')).toBe('2764')
    expect(toTwemojiCodepoint('1F44D')).toBe('1f44d')
    expect(toTwemojiCodepoint('1F3C3-200D-2640-FE0F')).toBe('1f3c3-200d-2640-fe0f')
    expect(emojiSvgUrl('2764')).toBe('/emojis/2764.svg')
  })

  it('skips invalid codepoints and sorts entries by order', () => {
    const catalog = buildEmojiCatalog([
      ...SAMPLE_RAW,
      { hexcode: 'not-valid!', label: 'broken', unicode: '?', order: 0 },
    ])
    expect(catalog.map(entry => entry.codepoint)).toEqual([
      '1f44d',
      '1f60d',
      '1f493',
      '1f970',
      '2764',
      '1f499',
      '2615',
      '1f3c3-200d-2640-fe0f',
    ])
  })

  it('ranks exact and prefix matches before tag/word-prefix and substring matches', () => {
    const catalog = buildEmojiCatalog(SAMPLE_RAW)
    const results = searchEmojiCatalog(catalog, 'heart')
    expect(results.map(entry => entry.label)).toEqual([
      'heart', // exact label
      'heartbeat', // label startsWith
      'smiling face with hearts', // shortcode startsWith ('heart_smile')
      'red heart', // exact tag & word prefix
      'sweetheart face', // substring in label
    ])
  })

  it('matches diacritic queries, tags, and shortcodes', () => {
    const catalog = buildEmojiCatalog(SAMPLE_RAW)
    expect(searchEmojiCatalog(catalog, 'cafe').map(e => e.codepoint)).toEqual(['2615'])
    expect(searchEmojiCatalog(catalog, 'creme').map(e => e.codepoint)).toEqual(['2615'])
    expect(searchEmojiCatalog(catalog, '+1').map(e => e.codepoint)).toEqual(['1f44d'])
    expect(searchEmojiCatalog(catalog, 'adoration').map(e => e.codepoint)).toEqual(['1f60d'])
    expect(searchEmojiCatalog(catalog, 'nonexistent-xyz')).toEqual([])
  })

  it('respects result limits for empty and non-empty queries', () => {
    const catalog = buildEmojiCatalog(SAMPLE_RAW)
    expect(searchEmojiCatalog(catalog, '', 3)).toHaveLength(3)
    expect(searchEmojiCatalog(catalog, 'heart', 2)).toHaveLength(2)
    expect(searchEmojiCatalog(catalog, 'heart', 0)).toEqual([])
    expect(DEFAULT_EMOJI_SEARCH_LIMIT).toBeGreaterThan(0)
  })

  it('lazily loads the full emojibase-data compact catalog and caches the promise', async () => {
    const first = loadEmojiCatalog()
    const second = loadEmojiCatalog()
    expect(first).toBe(second)

    const catalog = await first
    expect(catalog.length).toBeGreaterThan(1000)
    const heartResults = searchEmojiCatalog(catalog, 'heart')
    expect(heartResults.length).toBeGreaterThan(0)
    expect(emojiSvgUrl(heartResults[0].codepoint)).toMatch(/^\/emojis\/[0-9a-f-]+\.svg$/)
  })
})
