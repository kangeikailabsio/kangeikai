import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import { CHAT_MAX_MESSAGE_LENGTH, chatTextSchema, normalizeChatText } from '../src/chat'

describe('normalizeChatText', () => {
  it('turns \\r\\n into \\n and leaves a lone \\r alone', () => {
    expect(normalizeChatText('a\r\nb\r\n\r\nc')).toBe('a\nb\n\nc')
    expect(normalizeChatText('a\rb')).toBe('a\rb')
  })
})

describe('chatTextSchema', () => {
  it('accepts ordinary text and keeps it untrimmed', () => {
    expect(v.parse(chatTextSchema, ' olá ')).toBe(' olá ')
  })

  it('normalizes line breaks in the output', () => {
    expect(v.parse(chatTextSchema, 'a\r\nb')).toBe('a\nb')
  })

  it('refuses empty and whitespace-only text', () => {
    for (const bad of ['', ' ', ' \t\n ', '\r\n']) {
      expect(v.safeParse(chatTextSchema, bad).success).toBe(false)
    }
  })

  it('refuses non-strings', () => {
    expect(v.safeParse(chatTextSchema, 42).success).toBe(false)
    expect(v.safeParse(chatTextSchema, undefined).success).toBe(false)
  })

  it('accepts exactly the limit and refuses one more', () => {
    expect(v.safeParse(chatTextSchema, 'a'.repeat(CHAT_MAX_MESSAGE_LENGTH)).success).toBe(true)
    expect(v.safeParse(chatTextSchema, 'a'.repeat(CHAT_MAX_MESSAGE_LENGTH + 1)).success).toBe(false)
  })

  it('measures the limit after normalizing line breaks', () => {
    // 500 × "a\r\n" is 1500 raw but 1000 normalized: fits only because of normalization.
    expect(v.safeParse(chatTextSchema, 'a\r\n'.repeat(500)).success).toBe(true)
    // 1000 × "a\r\n" is 3000 raw but 2000 normalized: still too long.
    expect(v.safeParse(chatTextSchema, 'a\r\n'.repeat(1000)).success).toBe(false)
    // 600 × "\r\n" + 400 "a" = 1600 raw, 1000 normalized: fits only because of normalization.
    expect(v.safeParse(chatTextSchema, `${'\r\n'.repeat(600)}${'a'.repeat(400)}`).success).toBe(true)
    // 1001 after normalizing (600 × "\r\n" + 401 "a") is refused.
    expect(v.safeParse(chatTextSchema, `${'\r\n'.repeat(600)}${'a'.repeat(401)}`).success).toBe(false)
  })

  it('counts the limit in UTF-16 code units, so an emoji weighs 2', () => {
    expect(v.safeParse(chatTextSchema, '😀'.repeat(500)).success).toBe(true)
    expect(v.safeParse(chatTextSchema, '😀'.repeat(501)).success).toBe(false)
  })

  it('judges emptiness with String#trim: U+00A0 is whitespace, U+200B is not', () => {
    expect(v.safeParse(chatTextSchema, '\u00A0').success).toBe(false)
    expect(v.safeParse(chatTextSchema, '\u200B').success).toBe(true)
  })
})
