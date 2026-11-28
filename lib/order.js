/**
 * Sibling order as numbers: insert between neighbours by averaging, append by +1.
 * Renumbering happens when neighbours get too close, which keeps the document readable.
 */

const MIN_GAP = 1e-6

/** Order key for a node appended after the current last sibling. */
export function orderAfter(last) {
  return (typeof last === 'number' && Number.isFinite(last) ? last : 0) + 1
}

/** Order key for a node inserted before the current first sibling. */
export function orderBefore(first) {
  return (typeof first === 'number' && Number.isFinite(first) ? first : 1) - 1
}

/**
 * Order key strictly between two neighbours. `null` means "no neighbour on that side".
 * Throws when the two are the same, which would make the order ambiguous.
 */
export function orderBetween(prev, next) {
  if (prev === null || prev === undefined) return orderBefore(next)
  if (next === null || next === undefined) return orderAfter(prev)
  if (!(prev < next)) throw new Error(`orderBetween: ${String(prev)} is not before ${String(next)}`)
  const mid = (prev + next) / 2
  if (!(prev < mid && mid < next)) throw new Error('orderBetween: no representable key between neighbours; renumber first')
  return mid
}

/** Whether a sibling list needs renumbering: duplicates, non-finite values, or exhausted gaps. */
export function needsRenumber(orders) {
  for (let i = 0; i < orders.length; i++) {
    if (typeof orders[i] !== 'number' || !Number.isFinite(orders[i])) return true
    if (i > 0 && !(orders[i - 1] < orders[i])) return true
    if (i > 0 && orders[i] - orders[i - 1] < MIN_GAP) return true
  }
  return false
}

/** Evenly spaced order keys for one sibling list, in its current order. */
export function renumber(count) {
  return Array.from({ length: count }, (_, i) => i + 1)
}
