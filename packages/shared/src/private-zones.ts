import { rectsOverlap } from './movement'

export interface TiledObjectProperty {
  name: string
  value: unknown
}

/** Just the fields `resolvePrivateZones` reads off a Tiled object-layer object. */
export interface TiledSpaceObject {
  id: number
  name: string
  x?: number
  y?: number
  width?: number
  height?: number
  properties?: readonly TiledObjectProperty[]
}

export interface PrivateZone {
  /** The Tiled object's own `id` — unique and stable, unlike `name` (author-typed, may repeat or be blank). Used as the zone's LiveKit room identity. */
  id: number
  name: string
  /** What people read on the map (#337): the object's `label` property, else a readable version of `name`. */
  label: string
  /** The line the zone counts under in a summary of who is where (#345): "Desks" for every desk, its own label for a room. The object's `group` property, else the label. */
  group: string
  x: number
  y: number
  width: number
  height: number
}

/**
 * A zone's name as text for people: separators become spaces, the zeros in front of numbers go and
 * the first letter is a capital ("desk-01" → "Desk 1", "living room" → "Living room"). The Tiled
 * names are for whoever draws the map, so the `label` property is the proper way to name a zone;
 * this is only the fallback for one without it.
 */
export function humanizeZoneName(name: string): string {
  const words = name.replace(/[-_\s]+/g, ' ').trim().replace(/\b0+(\d)/g, '$1')
  return words === '' ? 'Private area' : words.charAt(0).toUpperCase() + words.slice(1)
}

function textProperty(object: TiledSpaceObject, name: string): string | undefined {
  const value = object.properties?.find(property => property.name === name)?.value
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

function zoneLabel(object: TiledSpaceObject): string {
  return textProperty(object, 'label') ?? humanizeZoneName(object.name)
}

function isPrivate(object: TiledSpaceObject): boolean {
  return object.properties?.some(property => property.name === 'private' && property.value === true) ?? false
}

/**
 * Every object in the `spaces` layer flagged `private: true` in Tiled, as a rectangle zone.
 * Objects without the flag are ignored — there's no other kind of zone any more.
 */
export function resolvePrivateZones(objects: readonly TiledSpaceObject[]): PrivateZone[] {
  return objects.filter(isPrivate).map(object => ({
    id: object.id,
    name: object.name,
    label: zoneLabel(object),
    group: textProperty(object, 'group') ?? zoneLabel(object),
    x: object.x ?? 0,
    y: object.y ?? 0,
    width: object.width ?? 0,
    height: object.height ?? 0,
  }))
}

/**
 * Every pair of zones whose rectangles overlap. Zones that only share an edge do not count (but
 * `privateZoneAt` treats edges as inside, so a point exactly on a shared edge still goes to the
 * first zone). A test runs this on the real map, so an authoring slip fails in CI.
 */
export function findOverlappingZones(zones: readonly PrivateZone[]): [PrivateZone, PrivateZone][] {
  return zones.flatMap((zone, index) => zones.slice(index + 1).filter(other => rectsOverlap(zone, other)).map((other): [PrivateZone, PrivateZone] => [zone, other]))
}

/**
 * The private zone containing (x, y), or `null` if outside every zone. Zones must not overlap
 * (`findOverlappingZones`, checked against the real map in CI): if they did, the first one in the
 * list would silently win.
 */
export function privateZoneAt(zones: readonly PrivateZone[], x: number, y: number): PrivateZone | null {
  const zone = zones.find(z => x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height)
  return zone ?? null
}
