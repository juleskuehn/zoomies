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

// Compare what the clock actually shows. Rounding to milliseconds first
// would turn 2344.9 ms (2.34s) into 2345 ms (2.35s) on the receiving phone.
export const dashTime = (ms: number) => 10 * Math.round(ms / 10)
export const dashSeconds = (ms: number) => (dashTime(ms) / 1000).toFixed(2) + 's'

// The fragment never goes to the room server. Version the deal, not just the
// encoding: if dashDeal changes we must not race against a different puzzle.
export type Challenge = { day: number, hard: boolean, splits: number[] }
export function challengeHash({ day, hard, splits }: Challenge) {
  return `#dash=2${hard ? 'h' : 'n'}${day}.` + splits.slice(1).map(ms => Math.floor(ms).toString(36)).join('.')
}
export function parseChallenge(hash: string): Challenge | undefined {
  if (hash.length > 90 || !/^#dash=2[hn]\d{5}(?:\.[0-9a-z]{1,6}){11}$/.test(hash)) return
  const [seed, ...times] = hash.slice(8).split('.')
  const splits = [0, ...times.map(t => parseInt(t, 36))]
  if (splits.some((ms, i) => i && (ms <= splits[i - 1] || ms > 86400000))) return
  return { day: Number(seed), hard: hash[7] === 'h', splits }
}
