export interface RawCompactEmoji {
  hexcode: string
  label: string
  unicode: string
  tags?: readonly string[]
  shortcodes?: readonly string[]
  group?: number
  order?: number
}

export interface EmojiCatalogEntry {
  readonly codepoint: string
  readonly label: string
  readonly unicode: string
  readonly tags: readonly string[]
  readonly shortcodes: readonly string[]
  readonly order: number
  readonly searchLabel: string
  readonly searchTags: readonly string[]
  readonly searchShortcodes: readonly string[]
}

export const DEFAULT_EMOJI_SEARCH_LIMIT = 80

const CODEPOINT_RE = /^[0-9a-f]+(?:-[0-9a-f]+)*$/

/** Normalizes text for case-insensitive and diacritic-insensitive catalog search. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Converts an Emojibase `hexcode` to the self-hosted `@twemoji/svg` filename codepoint.
 * Twemoji strips `fe0f` from non-ZWJ sequences (e.g. `2764-FE0F` -> `2764`), while keeping
 * `fe0f` when a ZWJ (`200d`) is present.
 */
export function toTwemojiCodepoint(hexcode: string): string {
  const lower = hexcode.toLowerCase()
  const parts = lower.split('-')
  return parts.includes('200d') ? lower : parts.filter(part => part !== 'fe0f').join('-')
}

/** Returns the self-hosted Twemoji SVG path for a normalized codepoint. */
export function emojiSvgUrl(codepoint: string): string {
  return `/emojis/${codepoint}.svg`
}

/** Builds normalized, order-sorted catalog entries from raw Emojibase compact JSON records. */
export function buildEmojiCatalog(rawEntries: readonly RawCompactEmoji[]): EmojiCatalogEntry[] {
  const entries: EmojiCatalogEntry[] = []

  for (const raw of rawEntries) {
    const codepoint = toTwemojiCodepoint(raw.hexcode)
    if (!CODEPOINT_RE.test(codepoint)) {
      continue
    }

    const tags = raw.tags ?? []
    const shortcodes = raw.shortcodes ?? []

    entries.push({
      codepoint,
      label: raw.label,
      unicode: raw.unicode,
      tags,
      shortcodes,
      order: raw.order ?? Number.MAX_SAFE_INTEGER,
      searchLabel: normalizeSearchText(raw.label),
      searchTags: tags.map(normalizeSearchText),
      searchShortcodes: shortcodes.map(normalizeSearchText),
    })
  }

  entries.sort((a, b) => a.order - b.order)
  return entries
}

function matchRank(entry: EmojiCatalogEntry, query: string): number {
  if (entry.searchLabel === query || entry.searchShortcodes.includes(query)) {
    return 0
  }
  if (entry.searchLabel.startsWith(query) || entry.searchShortcodes.some(code => code.startsWith(query))) {
    return 1
  }
  if (entry.searchTags.includes(query) || entry.searchLabel.split(/\s+/).some(word => word.startsWith(query))) {
    return 2
  }
  if (entry.searchTags.some(tag => tag.startsWith(query))) {
    return 3
  }
  if (
    entry.searchLabel.includes(query)
    || entry.searchShortcodes.some(code => code.includes(query))
    || entry.searchTags.some(tag => tag.includes(query))
  ) {
    return 4
  }
  return -1
}

/**
 * Searches the emoji catalog across labels, tags, and shortcodes.
 * Exact and prefix matches are ranked before substring matches, capped at `limit`.
 */
export function searchEmojiCatalog(
  catalog: readonly EmojiCatalogEntry[],
  query: string,
  limit: number = DEFAULT_EMOJI_SEARCH_LIMIT,
): EmojiCatalogEntry[] {
  if (limit <= 0) {
    return []
  }

  const normalized = normalizeSearchText(query)
  if (!normalized) {
    return catalog.slice(0, limit)
  }

  const ranked: { entry: EmojiCatalogEntry, rank: number }[] = []
  for (const entry of catalog) {
    const rank = matchRank(entry, normalized)
    if (rank >= 0) {
      ranked.push({ entry, rank })
    }
  }

  ranked.sort((a, b) => a.rank - b.rank || a.entry.order - b.entry.order)
  return ranked.slice(0, limit).map(item => item.entry)
}

let cachedCatalogPromise: Promise<readonly EmojiCatalogEntry[]> | undefined

/**
 * Lazily loads `emojibase-data/en/compact.json` in a separate chunk on first call
 * and caches the built catalog for subsequent opens.
 */
export function loadEmojiCatalog(): Promise<readonly EmojiCatalogEntry[]> {
  if (!cachedCatalogPromise) {
    cachedCatalogPromise = import('emojibase-data/en/compact.json').then(module =>
      buildEmojiCatalog(module.default as readonly RawCompactEmoji[]),
    )
  }
  return cachedCatalogPromise
}
