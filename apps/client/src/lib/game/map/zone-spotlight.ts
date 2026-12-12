import type { PrivateZone } from '@kangeikai/shared'
import type Phaser from 'phaser'

/**
 * "Spotlight" dimming (issue #151, Gather-style): while a private zone is the target, everything
 * outside it — terrain and other avatars alike — dims under a semi-transparent overlay, drawn as
 * four rectangles framing the zone's own (always axis-aligned) bounds rather than any Phaser mask:
 * `GeometryMask` is Canvas-renderer only, and this game runs WebGL, but a rectangle-minus-rectangle
 * "picture frame" needs no masking API at all.
 */
const SPOTLIGHT_ALPHA = 0.5
const SPOTLIGHT_FADE_MS = 250
/** Above `AvatarNameLabel`'s `LABEL_DEPTH` (10_000) — dims labels and sprites alike, not just tiles. */
const SPOTLIGHT_DEPTH = 20_000

export class ZoneSpotlight {
  private readonly graphics: Phaser.GameObjects.Graphics
  /** The zone dimmed around as of the last call, or `null` — only redraws/re-fades on a change, not every frame. */
  private targetId: number | null = null
  private tween: Phaser.Tweens.Tween | undefined

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly mapWidthPx: number,
    private readonly mapHeightPx: number,
  ) {
    this.graphics = scene.add.graphics()
    this.graphics.setDepth(SPOTLIGHT_DEPTH)
    this.graphics.setAlpha(0)
  }

  /** Dims everything outside `zone`, or lifts the dimming when it is `null`; calling it again with the same zone does nothing. */
  setTarget(zone: PrivateZone | null): void {
    const zoneId = zone?.id ?? null
    if (zoneId === this.targetId) {
      return
    }
    this.targetId = zoneId

    if (zone) {
      this.drawFrame(zone)
    }

    this.tween?.stop()
    this.tween = this.scene.tweens.add({
      targets: this.graphics,
      alpha: zone ? SPOTLIGHT_ALPHA : 0,
      duration: SPOTLIGHT_FADE_MS,
    })
  }

  /**
   * Draws the dimmed area as four rectangles framing `zone`'s bounds. The shape itself is opaque
   * black; the tween on the Graphics object's own alpha is what fades it in/out and caps its final
   * darkness.
   */
  private drawFrame(zone: PrivateZone): void {
    const { graphics, mapWidthPx, mapHeightPx } = this
    graphics.clear()
    graphics.fillStyle(0x000000, 1)
    graphics.fillRect(0, 0, mapWidthPx, zone.y) // above the zone
    graphics.fillRect(0, zone.y + zone.height, mapWidthPx, mapHeightPx - (zone.y + zone.height)) // below
    graphics.fillRect(0, zone.y, zone.x, zone.height) // left of the zone, same row
    graphics.fillRect(zone.x + zone.width, zone.y, mapWidthPx - (zone.x + zone.width), zone.height) // right
  }
}
