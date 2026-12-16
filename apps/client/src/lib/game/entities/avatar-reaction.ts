import type Phaser from 'phaser'
import { sampleReactionMotion } from '$lib/reactions/reaction-motion'

const REACTION_OFFSET_Y = 72
const REACTION_DEPTH = 10_001
const REACTION_CANVAS_SIZE = 48
const REACTION_DISPLAY_SIZE = 32
const EMOJI_TEXTURE_PREFIX = 'emoji-'

function loadSvgImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Failed to load reaction SVG: ${url}`))
    image.src = url
  })
}

function rasterizeToCanvas(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = REACTION_CANVAS_SIZE
  canvas.height = REACTION_CANVAS_SIZE
  const context = canvas.getContext('2d')
  context?.drawImage(image, 0, 0, REACTION_CANVAS_SIZE, REACTION_CANVAS_SIZE)
  return canvas
}

/**
 * Ephemeral Twemoji reaction rendered above `AvatarNameLabel` (`y - 72`, depth > `LABEL_DEPTH`).
 * Caches rasterized 48×48 textures in `scene.textures` and discards stale async loads if another
 * reaction replaces this one or the avatar is destroyed before decoding finishes.
 */
export class AvatarReaction {
  private readonly scene: Phaser.Scene
  private readonly container: Phaser.GameObjects.Container
  private readonly image: Phaser.GameObjects.Image
  private anchorX: number
  private anchorY: number
  private currentCodepoint: string | undefined
  private startedAt = 0
  private lastNow = 0
  private currentOffsetY = 0
  private generation = 0
  private destroyed = false

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene
    this.anchorX = x
    this.anchorY = y
    this.image = scene.add.image(0, 0, '__DEFAULT')
      .setDisplaySize(REACTION_DISPLAY_SIZE, REACTION_DISPLAY_SIZE)
      .setVisible(false)

    this.container = scene.add.container(x, y - REACTION_OFFSET_Y, [this.image])
      .setDepth(REACTION_DEPTH)
  }

  get activeCodepoint(): string | undefined {
    return this.currentCodepoint
  }

  setPosition(x: number, y: number): void {
    this.anchorX = x
    this.anchorY = y
    this.container.setPosition(x, y - REACTION_OFFSET_Y + this.currentOffsetY)
  }

  show(codepoint: string, now: number): void {
    if (this.destroyed) {
      return
    }
    const token = ++this.generation
    this.currentCodepoint = codepoint
    this.startedAt = now
    this.lastNow = now

    const textureKey = `${EMOJI_TEXTURE_PREFIX}${codepoint}`
    if (this.scene.textures.exists(textureKey)) {
      this.applyTexture(textureKey, now)
      return
    }

    this.image.setVisible(false)
    void loadSvgImage(`/emojis/${codepoint}.svg`)
      .then((svgImage) => {
        if (this.destroyed || this.generation !== token) {
          return
        }
        if (!this.scene.textures.exists(textureKey)) {
          this.scene.textures.addCanvas(textureKey, rasterizeToCanvas(svgImage))
        }
        this.applyTexture(textureKey, this.lastNow)
      })
      .catch(() => {
        if (!this.destroyed && this.generation === token) {
          this.clear()
        }
      })
  }

  update(now: number): void {
    this.lastNow = now
    if (!this.currentCodepoint) {
      return
    }
    this.applyMotion(now)
  }

  clear(): void {
    this.generation += 1
    this.currentCodepoint = undefined
    this.currentOffsetY = 0
    this.image.setVisible(false)
  }

  destroy(): void {
    if (this.destroyed) {
      return
    }
    this.destroyed = true
    this.clear()
    this.container.destroy()
  }

  private applyTexture(textureKey: string, now: number): void {
    this.image.setTexture(textureKey)
    this.image.setDisplaySize(REACTION_DISPLAY_SIZE, REACTION_DISPLAY_SIZE)
    this.image.setVisible(true)
    this.applyMotion(now)
  }

  private applyMotion(now: number): void {
    const reducedMotion = typeof window !== 'undefined'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const sample = sampleReactionMotion({
      elapsedMs: now - this.startedAt,
      reducedMotion,
    })
    if (sample.done) {
      this.clear()
      return
    }
    const baseScale = REACTION_DISPLAY_SIZE / REACTION_CANVAS_SIZE
    this.currentOffsetY = sample.offsetY
    this.image.setAlpha(sample.alpha)
    this.image.setScale(baseScale * sample.scale)
    this.container.setPosition(this.anchorX, this.anchorY - REACTION_OFFSET_Y + sample.offsetY)
  }
}
