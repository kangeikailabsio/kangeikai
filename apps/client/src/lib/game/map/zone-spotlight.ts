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
/** The zone's name sits above the dimming, so it is not dimmed with the rest. */
const NAME_DEPTH = SPOTLIGHT_DEPTH + 1
// The name is drawn like the avatar nameplates (`AvatarNameLabel`): white Arial on a dark pill.
const NAME_HORIZONTAL_PADDING = 9
const NAME_VERTICAL_PADDING = 5
const NAME_CORNER_RADIUS = 4
/** From the zone's top edge up to the centre of the pill. */
const NAME_OFFSET_ABOVE_ZONE = 16

/** The dimming fades unless the person asked for less motion: then it switches at once. */
function fadeDuration(): number {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SPOTLIGHT_FADE_MS
}

export class ZoneSpotlight {
  private readonly graphics: Phaser.GameObjects.Graphics
  /** The zone dimmed around as of the last call, or `null` — only redraws/re-fades on a change, not every frame. */
  private targetId: number | null = null
  private tween: Phaser.Tweens.Tween | undefined
  private readonly name: Phaser.GameObjects.Text
  private readonly namePill: Phaser.GameObjects.Graphics
  private readonly nameTag: Phaser.GameObjects.Container
  private nameTween: Phaser.Tweens.Tween | undefined
  private label: string | undefined
  private nameLabel: string | undefined
  private nameZoneId: number | null = null

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly mapWidthPx: number,
    private readonly mapHeightPx: number,
  ) {
    this.graphics = scene.add.graphics()
    this.graphics.setDepth(SPOTLIGHT_DEPTH)
    this.graphics.setAlpha(0)

    this.name = scene.add.text(0, 0, '', { color: '#ffffff', fontFamily: 'Arial, sans-serif', fontSize: '11px' }).setOrigin(0.5)
    this.namePill = scene.add.graphics()
    this.nameTag = scene.add.container(0, 0, [this.namePill, this.name]).setDepth(NAME_DEPTH).setAlpha(0)
  }

  /** The label of the zone dimmed around, if any: what a test reads instead of the canvas. */
  get targetLabel(): string | undefined {
    return this.label
  }

  /** The name shown (or fading in) above a zone, if any: likewise. */
  get shownName(): string | undefined {
    return this.nameLabel
  }

  /**
   * Dims everything outside `zone` (or lifts the dimming when it is `null`) and shows `named`'s
   * name above its top edge (or hides it when `named` is `null`). Calling it again with the same
   * arguments does nothing.
   */
  setTarget(zone: PrivateZone | null, named: PrivateZone | null = null): void {
    this.setDimming(zone)
    this.setName(named)
  }

  private setDimming(zone: PrivateZone | null): void {
    const zoneId = zone?.id ?? null
    if (zoneId === this.targetId) {
      return
    }
    this.targetId = zoneId

    if (zone) {
      this.drawFrame(zone)
    }
    this.label = zone?.label

    this.tween?.stop()
    this.tween = this.scene.tweens.add({ targets: this.graphics, alpha: zone ? SPOTLIGHT_ALPHA : 0, duration: fadeDuration() })
  }

  private setName(zone: PrivateZone | null): void {
    const zoneId = zone?.id ?? null
    if (zoneId === this.nameZoneId) {
      return
    }
    this.nameZoneId = zoneId

    if (zone) {
      this.showName(zone)
    }
    this.nameLabel = zone?.label

    this.nameTween?.stop()
    this.nameTween = this.scene.tweens.add({ targets: this.nameTag, alpha: zone ? 1 : 0, duration: fadeDuration() })
  }

  /** Writes the zone's name into the pill and puts it above the zone's top edge, centred (inside the map). */
  private showName(zone: PrivateZone): void {
    this.name.setText(zone.label)
    const width = this.name.width + NAME_HORIZONTAL_PADDING * 2
    const height = this.name.height + NAME_VERTICAL_PADDING * 2
    this.namePill.clear().fillStyle(0x111827, 0.88).fillRoundedRect(-width / 2, -height / 2, width, height, NAME_CORNER_RADIUS)
    this.nameTag.setPosition(zone.x + zone.width / 2, Math.max(zone.y - NAME_OFFSET_ABOVE_ZONE, height / 2))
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
