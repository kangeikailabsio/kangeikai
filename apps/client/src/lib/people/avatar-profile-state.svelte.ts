import type { HoverTarget } from '$lib/game/entities/avatar-hover'

/**
 * Which avatar's profile panel (issue #127) is currently open, if any — `'local'` for the
 * player's own avatar, a sessionId for someone else's, or `undefined` when closed. Purely
 * local UI state, never synced. Clicking a different avatar while the panel is already open
 * just overwrites this instead of requiring a close first (#127's grill).
 *
 * `opener` is the element a keyboard or screen-reader user opened it from (a People row, #311):
 * the panel takes focus then and hands it back on close. A click on the map has no opener, so it
 * never moves focus.
 */
function createAvatarProfileState() {
  let selected = $state<HoverTarget | undefined>(undefined)
  let opener = $state.raw<HTMLElement | undefined>(undefined)

  return {
    get selected(): HoverTarget | undefined {
      return selected
    },
    get opener(): HTMLElement | undefined {
      return opener
    },
    open(target: HoverTarget, from?: HTMLElement): void {
      selected = target
      opener = from
    },
    close(): void {
      selected = undefined
      opener = undefined
    },
  }
}

export const avatarProfileState = createAvatarProfileState()
