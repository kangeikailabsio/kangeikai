import type { AvatarPresence } from '@kangeikai/shared'
import type Phaser from 'phaser'

const LABEL_OFFSET_Y = 40
const LABEL_HORIZONTAL_PADDING = 9
const LABEL_VERTICAL_PADDING = 5
const LABEL_CORNER_RADIUS = 4
const LABEL_ARROW_WIDTH = 10
const LABEL_ARROW_HEIGHT = 5
const LABEL_DEPTH = 10_000
// Amber is reserved for a future "away" status — busy uses red so the two stay visually distinct.
const LABEL_BUSY_DOT_COLOR = 0xEF4444
const LABEL_BUSY_DOT_RADIUS = 3
const LABEL_BUSY_DOT_GAP = 5
// The speech bubble (issue #185) takes the pill's place; the dark edge keeps it off a light floor.
const BUBBLE_COLOR = 0xFFFFFF
const BUBBLE_INK_COLOR = 0x111827
const BUBBLE_EDGE = 2
// The body in two crossed rectangles (stepped corners), then two tail steps down to where the
// pill's arrow points. Each is [x, y, width, height].
const BUBBLE_SHAPE = [
  [-14, -16, 28, 24],
  [-18, -12, 36, 16],
  [-6, 8, 12, 4],
  [-2, 12, 4, 4],
] as const
const BUBBLE_DOT_SIZE = 4
const BUBBLE_DOT_XS = [-10, -2, 6]
const BUBBLE_DOT_Y = -6

/**
 * Persistent identity label anchored above an avatar. Keeping the visual composition in a
 * container lets the busy indicator sit alongside the name: a red dot drawn into the same
 * `Graphics` as the pill, so presence changes never create or destroy game objects. While the
 * person speaks, a speech bubble in the same container shows instead of the pill and the name.
 */
export class AvatarNameLabel {
  private readonly container: Phaser.GameObjects.Container
  private readonly background: Phaser.GameObjects.Graphics
  private readonly name: Phaser.GameObjects.Text
  private readonly bubble: Phaser.GameObjects.Graphics
  private presence: AvatarPresence = 'available'

  constructor(scene: Phaser.Scene, x: number, y: number, text: string) {
    this.name = scene.add.text(0, 0, text, {
      color: '#ffffff',
      fontFamily: 'Arial, sans-serif',
      fontSize: '11px',
    }).setOrigin(0.5)
    this.background = scene.add.graphics()
    this.redraw()
    this.bubble = this.drawBubble(scene).setVisible(false)

    this.container = scene.add.container(x, y - LABEL_OFFSET_Y, [this.background, this.name, this.bubble])
      .setDepth(LABEL_DEPTH)
  }

  setPosition(x: number, y: number): void {
    this.container.setPosition(x, y - LABEL_OFFSET_Y)
  }

  /** Whether the speech bubble is showing: what a test reads instead of the canvas. */
  get speaking(): boolean {
    return this.bubble.visible
  }

  setSpeaking(speaking: boolean): void {
    this.bubble.setVisible(speaking)
    this.background.setVisible(!speaking)
    this.name.setVisible(!speaking)
  }

  setPresence(presence: AvatarPresence): void {
    if (presence === this.presence) {
      return
    }
    this.presence = presence
    this.redraw()
  }

  /**
   * Rebuilds the whole pill: `Graphics.clear()` also wipes the arrow, so the rounded rect, the
   * arrow and the busy dot are always drawn together, sized to the current content.
   */
  private redraw(): void {
    const busy = this.presence === 'busy'
    const contentWidth = this.name.width + (busy ? LABEL_BUSY_DOT_RADIUS * 2 + LABEL_BUSY_DOT_GAP : 0)
    const width = contentWidth + LABEL_HORIZONTAL_PADDING * 2
    const height = this.name.height + LABEL_VERTICAL_PADDING * 2
    this.name.setX(contentWidth / 2 - this.name.width / 2)

    this.background
      .clear()
      .fillStyle(0x111827, 0.88)
      .fillRoundedRect(-width / 2, -height / 2, width, height, LABEL_CORNER_RADIUS)
      .fillTriangle(
        -LABEL_ARROW_WIDTH / 2,
        height / 2 - 1,
        LABEL_ARROW_WIDTH / 2,
        height / 2 - 1,
        0,
        height / 2 + LABEL_ARROW_HEIGHT,
      )

    if (busy) {
      this.background
        .fillStyle(LABEL_BUSY_DOT_COLOR)
        .fillCircle(-contentWidth / 2 + LABEL_BUSY_DOT_RADIUS, 0, LABEL_BUSY_DOT_RADIUS)
    }
  }

  /** A white bubble with stepped corners, a two-step tail and three dots, all in whole pixels. */
  private drawBubble(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
    const bubble = scene.add.graphics().fillStyle(BUBBLE_INK_COLOR)
    for (const [x, y, width, height] of BUBBLE_SHAPE)
      bubble.fillRect(x - BUBBLE_EDGE, y - BUBBLE_EDGE, width + BUBBLE_EDGE * 2, height + BUBBLE_EDGE * 2)
    bubble.fillStyle(BUBBLE_COLOR)
    for (const [x, y, width, height] of BUBBLE_SHAPE)
      bubble.fillRect(x, y, width, height)
    bubble.fillStyle(BUBBLE_INK_COLOR)
    for (const x of BUBBLE_DOT_XS)
      bubble.fillRect(x, BUBBLE_DOT_Y, BUBBLE_DOT_SIZE, BUBBLE_DOT_SIZE)
    return bubble
  }

  destroy(): void {
    this.container.destroy(true)
  }
}
