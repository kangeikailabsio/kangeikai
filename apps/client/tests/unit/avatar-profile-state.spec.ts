import { avatarProfileState } from '$lib/people/avatar-profile-state.svelte'
import { afterEach, describe, expect, it } from 'vitest'

afterEach(() => avatarProfileState.close())

/** The state only keeps the reference; the tests run without a DOM. */
const aRow = (): HTMLElement => ({}) as HTMLElement

describe('avatarProfileState', () => {
  it('opens for the given person and closes', () => {
    avatarProfileState.open('abc')
    expect(avatarProfileState.selected).toBe('abc')

    avatarProfileState.close()
    expect(avatarProfileState.selected).toBeUndefined()
  })

  it('remembers the element that opened it, so focus can go back there', () => {
    const row = aRow()

    avatarProfileState.open('abc', row)

    expect(avatarProfileState.opener).toBe(row)
  })

  it('opened from the map it has no opener: clicking an avatar must not move focus', () => {
    avatarProfileState.open('abc', aRow())

    avatarProfileState.open('def')

    expect(avatarProfileState.opener).toBeUndefined()
  })

  it('forgets the opener when it closes', () => {
    avatarProfileState.open('abc', aRow())

    avatarProfileState.close()

    expect(avatarProfileState.opener).toBeUndefined()
  })
})
