const REACTION_SLOT_BY_CODE: Readonly<Record<string, number>> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
  Digit5: 4,
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
  Numpad4: 3,
  Numpad5: 4,
}

export type ReactionShortcutKeyEvent = Pick<KeyboardEvent, 'code' | 'repeat' | 'ctrlKey' | 'metaKey' | 'altKey'>

/**
 * Maps `1`–`5` (top row or numpad) to a 0-based favorite slot index (`0..4`).
 * Ignores key auto-repeat and Ctrl/Meta/Alt shortcuts so browser/OS chords still work.
 */
export function reactionSlotFromKeyEvent(event: ReactionShortcutKeyEvent): number | undefined {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
    return undefined
  }
  return REACTION_SLOT_BY_CODE[event.code]
}
