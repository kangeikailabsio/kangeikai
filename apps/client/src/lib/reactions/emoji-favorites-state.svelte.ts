import type { EmojiFavoriteSlots } from './emoji-favorites-store'
import { DEFAULT_EMOJI_FAVORITES, EmojiFavoritesStore } from './emoji-favorites-store'

const store = new EmojiFavoritesStore()

/**
 * Reactive façade over `EmojiFavoritesStore` so Svelte UI and keyboard shortcuts share the same
 * 5 positional favorite slots without shifting indices when a slot is cleared.
 */
function createEmojiFavoritesState() {
  let slots = $state<EmojiFavoriteSlots>(store.load())

  return {
    get slots(): EmojiFavoriteSlots {
      return slots
    },
    getSlot(index: number): string | null {
      return slots[index] ?? null
    },
    setSlot(index: number, codepoint: string | null): void {
      if (index < 0 || index >= slots.length) {
        return
      }
      const next = [...slots] as EmojiFavoriteSlots
      next[index] = codepoint
      slots = next
      store.save(next)
    },
    clearSlot(index: number): void {
      this.setSlot(index, null)
    },
    resetDefaults(): void {
      const next = [...DEFAULT_EMOJI_FAVORITES] as EmojiFavoriteSlots
      slots = next
      store.save(next)
    },
    reload(): void {
      slots = store.load()
    },
  }
}

export const emojiFavoritesState = createEmojiFavoritesState()
