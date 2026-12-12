/**
 * The office is for a computer (decided in #317): the media bar is about 800px wide, walking needs a
 * keyboard (or a double-click) and a person's profile opens on hover. Below this width the room shows
 * a notice instead (#316). The landing, sign-in and sign-up stay responsive.
 */
export const DESKTOP_MIN_WIDTH = 900

/** A screen wide enough, unless the device is touch-only (a coarse primary pointer that cannot hover). */
export function isDesktop({ width, coarsePointer, canHover }: { width: number, coarsePointer: boolean, canHover: boolean }): boolean {
  return width >= DESKTOP_MIN_WIDTH && !(coarsePointer && !canHover)
}

/** Reads the current window; the room page is client-only (no SSR), so `window` is there. */
export function isDesktopNow(): boolean {
  return isDesktop({
    width: window.innerWidth,
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    canHover: window.matchMedia('(hover: hover)').matches,
  })
}
