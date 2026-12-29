export const MOVES = ['first', 'up', 'down'] as const
export type Move = (typeof MOVES)[number]

/** The list with one entry moved. Null when the entry is not in it. */
export function moved(list: string[], id: string, move: Move): string[] | null {
  const at = list.indexOf(id)
  if (at < 0) return null
  const rest = list.filter((other) => other !== id)
  rest.splice(move === 'first' ? 0 : move === 'up' ? Math.max(0, at - 1) : at + 1, 0, id)
  return rest
}
