import type { EmojiFavoriteSlots } from './emoji-favorites-store'
import { EmojiFavoritesStore } from './emoji-favorites-store'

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
    reload(): void {
      slots = store.load()
    },
  }
}

export const emojiFavoritesState = createEmojiFavoritesState()
