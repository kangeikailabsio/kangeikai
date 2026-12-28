import * as v from 'valibot'

/**
 * Longest chat message accepted, counted in UTF-16 code units (what `String#length` counts, so an
 * emoji weighs 2), after line-break normalization. This follows ADR D3 (`v.maxLength`).
 */
export const CHAT_MAX_MESSAGE_LENGTH = 1000

/** Chat is plain text: Windows line breaks (`\r\n`) become `\n`. A lone `\r` is left alone. */
export function normalizeChatText(text: string): string {
  return text.replaceAll('\r\n', '\n')
}

/**
 * The text of a chat message: normalized, then checked. Empty or whitespace-only text and text
 * longer than `CHAT_MAX_MESSAGE_LENGTH` are refused. Surrounding whitespace is only used to judge
 * emptiness; the delivered text is not trimmed.
 */
export const chatTextSchema = v.pipe(
  v.string(),
  v.transform(normalizeChatText),
  v.check(text => text.trim().length > 0, 'Chat message must not be empty'),
  v.maxLength(CHAT_MAX_MESSAGE_LENGTH),
)
