export type AttentionEffect = 'shake' | 'highlight'

/**
 * How "Get Attention" (#158) announces itself to the person who receives it. A camera shake is a
 * vestibular trigger, so under `prefers-reduced-motion` the screen stays still and the notice
 * carries a static highlight instead.
 */
export function attentionEffect({ reducedMotion }: { reducedMotion: boolean }): AttentionEffect {
  return reducedMotion ? 'highlight' : 'shake'
}
