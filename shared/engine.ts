// Cards 0..39, in red, yellow, blue, green order. A shared lane stores
// its top card ID + 1, or zero when empty. Hands use null for missing tops.
export const STACKS = 3,
  RESERVE = STACKS,
  DISCARD = STACKS + 1
// The number of Stacks is fixed at deal time, even if a player leaves.
// Sources: Stacks, Dogpile, Fetch. Destinations: Stacks, then center cells.
export const DUEL_STACKS = 5
const SIDE = 4
export const CELLS = SIDE * SIDE
export const color = (c: number) => Math.floor(c / 10)
export const rank = (c: number) => 1 + (c % 10)
export const isSource = (src: number, count = STACKS) => Number.isInteger(src) && src >= 0 && src <= count + 1
export const isDestination = (dst: number, count = STACKS) => Number.isInteger(dst) && dst >= 0 && dst < count + CELLS
export const emptyLanes = (): number[] => Array(CELLS).fill(0)

export function fits(card: number, base: number | null, src?: number, count = STACKS) {
  if (base == null) return src === count
  return rank(base) === rank(card) + 1 && color(card) % 2 !== color(base) % 2
}

// Manual house rule: uncover a buried card by moving just the top card
// into an empty slot. A lone card and the Fetch pile cannot fill it.
export function canStack(stacks: number[][], src: number, dst: number, card: number, autoFill: boolean) {
  const base = stacks[dst].at(-1) ?? null
  if (base == null && autoFill === false && stacks[src]?.length > 1) return true
  return fits(card, base, src, stacks.length)
}

export function targets(card: number | null, lanes: number[], count = STACKS): number[] {
  if (card == null) return []
  // For 2–10 the preceding card's encoded value equals this card's ID.
  const required = rank(card) === 1 ? 0 : card
  const result: number[] = []
  lanes.forEach((value, i) => {
    if (value === required) result.push(count + i)
  })
  return result
}

export function nearestFree(lanes: number[], dst: number, count = STACKS) {
  const cell = dst - count
  let best = -1,
    distance = Infinity
  lanes.forEach((value, i) => {
    if (value) return
    const dx = (i % SIDE) - (cell % SIDE)
    const dy = Math.floor(i / SIDE) - Math.floor(cell / SIDE)
    const d = dx * dx + dy * dy
    if (d < distance) {
      distance = d
      best = i + count
    }
  })
  return best
}

function shuffle(cards: number[], random: () => number) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
}

export class Hand {
  constructor(
    public reserve: number[],
    public stacks: number[][],
    public wood: number[],
    public discard: number[] = [],
    public played = 0,
  ) {}

  static deal(random = Math.random, count = STACKS) {
    const cards = Array.from({ length: 40 }, (_, i) => i)
    shuffle(cards, random)
    return new Hand(
      cards.slice(0, 10),
      cards.slice(10, 10 + count).map((c) => [c]),
      cards.slice(10 + count),
    )
  }

  get count() { return this.stacks.length }
  get sources() { return [this.count, ...this.stacks.keys(), this.count + 1] }

  get roundPoints() {
    return this.played - 2 * this.reserve.length
  }

  // Each flip rotates the remaining cards by three. A multiple of three
  // repeats after one pass; otherwise every position eventually comes up.
  // With a partial packet only, drawing takes the whole packet at once.
  get fetchCycle() {
    const n = this.wood.length + this.discard.length
    return n < 3 ? Math.min(n, 1) : n % 3 === 0 ? n / 3 : n
  }

  draw() {
    // Discard is chronological: oldest comes first on turnover.
    if (this.wood.length < 3) this.wood.push(...this.discard.splice(0))
    this.discard.push(...this.wood.splice(0, 3))
  }

  source(index: number) {
    if (index < this.count) return this.stacks[index]
    return index === this.count ? this.reserve : this.discard
  }

  top(index: number) {
    return this.source(index).at(-1) ?? null
  }

  view() {
    return {
      stacks: this.stacks,
      reserve: this.top(this.count),
      discard: this.top(this.count + 1),
      left: this.reserve.length,
      wood: this.wood.length,
      used: this.discard.length,
    }
  }

  legal(src: number, dst: number, lanes: number[], autoFill = true) {
    if (!isSource(src, this.count) || !isDestination(dst, this.count)) return false
    const card = this.top(src)
    if (card == null) return false
    if (dst >= this.count) return targets(card, lanes, this.count).includes(dst)
    return canStack(this.stacks, src, dst, card, autoFill)
  }

  move(src: number, dst: number, lanes: number[], autoFill = true) {
    if (!this.legal(src, dst, lanes, autoFill)) return false
    const card = this.source(src).pop()!
    if (dst >= this.count) {
      lanes[dst - this.count] = card + 1
      this.played++
    } else this.stacks[dst].push(card)
    if (autoFill && src < this.count && !this.stacks[src].length && this.reserve.length) {
      this.stacks[src].push(this.reserve.pop()!)
    }
    return true
  }

  *options(lanes: number[]): Generator<[number, number]> {
    for (const src of this.sources) {
      const card = this.top(src)
      if (card == null) continue
      for (const dst of targets(card, lanes, this.count)) yield [src, dst]
      // Only dismantle runs to expose a shared play, avoiding loops.
      const buried = this.stacks[src]?.at(-2)
      if (buried != null && !targets(buried, lanes).length) continue
      for (let dst = 0; dst < this.count; dst++) {
        if (this.legal(src, dst, lanes)) yield [src, dst]
      }
    }
  }

  private canUseFetch(card: number, lanes: number[]) {
    return targets(card, lanes).length > 0 || this.stacks.some((_, d) => fits(card, this.top(d)))
  }

  // House rule: collect only Fetch cards. If flipping in threes would still
  // skip every useful card, cut the shuffled deck to a playable alignment.
  shuffleFetch(lanes: number[], random: () => number) {
    if (this.wood.length + this.discard.length <= 1) return this.reachable(lanes)
    this.wood.push(...this.discard.splice(0))
    shuffle(this.wood, random)
    if (this.reachable(lanes)) return true
    const index = this.wood.findIndex(card => this.canUseFetch(card, lanes))
    if (index < 0) return false
    const cut = (index + this.wood.length - Math.min(2, this.wood.length - 1)) % this.wood.length
    this.wood.push(...this.wood.splice(0, cut))
    return true
  }

  reachable(lanes: number[], sharedOnly = false) {
    if (sharedOnly) {
      if (this.sources.some(src => targets(this.top(src), lanes).length)) return true
    } else if (!this.options(lanes).next().done) return true
    const test = new Hand(this.reserve, this.stacks, [...this.wood], [...this.discard])
    for (let i = 0; i < this.fetchCycle; i++) {
      test.draw()
      const card = test.top(this.count + 1)!
      if (sharedOnly ? targets(card, lanes).length : this.canUseFetch(card, lanes)) return true
    }
    return false
  }
}
