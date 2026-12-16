import { Hand, emptyLanes } from './engine.js'

// Shuffle a legal sequence of twelve center plays into three face-up stacks.
// For each color, ranks increase in sequence order. For each stack, the
// earliest remaining card is on top. Thus even after *any* legal choice the
// earliest unplayed card is both exposed and playable: no restarts for luck.
export function dashDeal(day: number) {
  let seed = day
  function pick(n: number) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return Math.floor(seed * n / 2 ** 32)
  }
  function take(pool: number[]) {
    return pool.splice(pick(pool.length), 1)[0]
  }
  const lanes = emptyLanes(), colors = [0, 1, 2, 3]
  // Starting ranks 1..7 leave space to add three cards per pile.
  for (let i = 0; i < 4; i++) lanes[i] = take(colors) * 10 + 1 + pick(7)
  const next = lanes.slice(0, 4)
  const destinations = [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3]
  const sources = [0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2]
  const stacks: number[][] = [[], [], []]
  while (sources.length) stacks[take(sources)].unshift(next[take(destinations)]++)
  return { lanes, hand: new Hand([], stacks, []) }
}
