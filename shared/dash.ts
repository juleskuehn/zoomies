import { Hand, color, emptyLanes } from './engine.js'

// Each uninterrupted run of a color needs one center pile. Its first card's
// ID is also the encoded lane value for the card just below it. The lowest
// remaining rank is always exposed (Stacks descend) and has its predecessor
// on the table. This stays true after *any* legal choice, not just one route.
export function dashDeal(day: number, hard = false) {
  let seed = day
  function pick(n: number) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return Math.floor(seed * n / 2 ** 32)
  }
  function mix<T>(items: T[]) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = pick(i + 1)
      ;[items[i], items[j]] = [items[j], items[i]]
    }
    return items
  }
  const lengths = hard ? [3, 3, 2, 2, 2] : [4, 4, 4]
  // Bound deal generation even for unlucky seeds. Both fallback layouts are
  // valid deals; the positions of the Stacks and center piles still vary.
  let stacks = hard ? [[14, 23, 12], [19, 28, 17], [27, 16], [33, 22], [3, 32]]
                    : [[25, 34, 23, 12], [26, 15, 24, 13], [27, 16, 5, 14]]
  function starts(rows: number[][]) {
    const cards = rows.flat()
    return cards.filter(c => !cards.includes(c - 1))
  }
  for (let attempt = 0; attempt < 512; attempt++) {
    const offset = pick(4), symbol = pick(2)
    const rows = lengths.map((length, i) => {
      // Stagger the normal Stacks by one rank to create longer color runs.
      const first = 1 + (hard ? pick(10 - length) : offset + i)
      const icon = hard ? pick(2) : symbol
      return Array.from({ length }, (_, j) => {
        const suit = (icon + j) % 2 + 2 * pick(2)
        return suit * 10 + first + j
      }).reverse()
    })
    if (new Set(rows.flat()).size !== 12) continue
    const piles = starts(rows)
    if (piles.length !== (hard ? 8 : 4) || new Set(piles.map(color)).size !== 4) continue
    stacks = rows
    break
  }
  const lanes = emptyLanes()
  mix(starts(stacks)).forEach((value, i) => { lanes[i] = value })
  return { lanes, hand: new Hand([], mix(stacks), []) }
}
