export type Presence = 'available' | 'busy'

/** [x, y, width, height] cells on a 7×12 grid. */
export type FigureCells = readonly (readonly [number, number, number, number])[]

/** The body of the figure: a head, shoulders with arms, a torso and two legs. No face. */
export const FIGURE_BODY: FigureCells = [[2, 0, 3, 3], [0, 3, 7, 1], [0, 4, 1, 3], [6, 4, 1, 3], [1, 4, 5, 4], [1, 8, 2, 4], [4, 8, 2, 4]]

/** The bar across a busy figure, so the shape tells busy from available without the colour. */
export const BUSY_BAR: FigureCells = [[0, 5, 7, 2]]

export const FIGURE_SIZE = { columns: 7, rows: 12 } as const

/** The bar each state draws over the body, if any. */
export function presenceBar(presence: Presence): FigureCells {
  return presence === 'busy' ? BUSY_BAR : []
}
