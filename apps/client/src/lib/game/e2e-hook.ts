/**
 * A small handle for end-to-end tests (issue #227), only present in builds made with
 * `VITE_E2E=true`. The caller guards it with a direct `import.meta.env.VITE_E2E === 'true'`,
 * which Vite replaces at build time: in a production build (variable unset) the branch is dead
 * code and this module is dropped from the bundle.
 *
 * It exists because getting an avatar to a given spot by walking depends on collisions and speed,
 * which makes tests slow and flaky. Real keyboard movement still has its own test.
 */
export interface ActiveReaction {
  name: string
  codepoint: string
}

export interface E2eHook {
  /** Puts the local avatar at the given map position (px); the next frame syncs it to the server like any move. */
  teleport: (x: number, y: number) => void
  position: () => { x: number, y: number }
  /** Which LiveKit room the call is in: `private` only once a private room is actually connected (a nearby person's tile shows up in the office long before that). */
  activeRoom: () => 'office' | 'private'
  /** Shows a toast, so a test can check how notices stack without first reaching a state that raises one. */
  toast: (message: string) => void
  /** The label of the zone the map is spotlighting right now (the dimming and the name above it), if any. */
  spotlightZone: () => string | undefined
  /** The name shown above a zone right now, if any (not for the zone the avatar is in). */
  zoneName: () => string | undefined
  /** The names of the people whose avatar shows a speech bubble right now. */
  speakingNames: () => string[]
  /** The participant names and emoji codepoints currently showing a reaction over their avatar. */
  activeReactions: () => ActiveReaction[]
  /** Where on the page the centre of the zone with this label is, to put the mouse there. */
  zonePoint: (label: string) => { x: number, y: number } | undefined
}

declare global {
  interface Window {
    __kangeikaiE2E?: E2eHook
  }
}

/** Returns a function that removes the hook, unless a newer scene has replaced it in the meantime. */
export function registerE2eHook(hook: E2eHook): () => void {
  window.__kangeikaiE2E = hook
  return () => {
    if (window.__kangeikaiE2E === hook)
      delete window.__kangeikaiE2E
  }
}
