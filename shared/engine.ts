// Cards 0..39, in red, yellow, blue, green order. A shared lane stores
// its top card ID + 1, or zero when empty. Hands use null for missing tops.
export const STACKS = 3,
  RESERVE = STACKS,
  DISCARD = STACKS + 1
const SIDE = 4
export const CELLS = SIDE * SIDE
export const color = (c: number) => Math.floor(c / 10)
export const rank = (c: number) => 1 + (c % 10)
export const isSource = (src: number) => Number.isInteger(src) && src >= 0 && src <= DISCARD
export const isDestination = (dst: number) => Number.isInteger(dst) && dst >= 0 && dst < STACKS + CELLS
export const emptyLanes = (): number[] => Array(CELLS).fill(0)

export function fits(card: number, base: number | null, src?: number) {
  // Leaving the slot open changes when it refills, not what can fill it.
  if (base == null) return src === RESERVE
  return rank(base) === rank(card) + 1 && color(card) % 2 !== color(base) % 2
}

export function targets(card: number | null, lanes: number[]): number[] {
  if (card == null) return []
  // For 2–10 the preceding card's encoded value equals this card's ID.
  const required = rank(card) === 1 ? 0 : card
  const result: number[] = []
  lanes.forEach((value, i) => {
    if (value === required) result.push(STACKS + i)
  })
  return result
}

export function nearestFree(lanes: number[], dst: number) {
  const cell = dst - STACKS
  let best = -1,
    distance = Infinity
  lanes.forEach((value, i) => {
    if (value) return
    const dx = (i % SIDE) - (cell % SIDE)
    const dy = Math.floor(i / SIDE) - Math.floor(cell / SIDE)
    const d = dx * dx + dy * dy
    if (d < distance) {
      distance = d
      best = i + STACKS
    }
  })
  return best
}

export class Hand {
  constructor(
    public reserve: number[],
    public stacks: number[][],
    public wood: number[],
    public discard: number[] = [],
    public played = 0,
  ) {}

  static deal(random = Math.random) {
    const cards = Array.from({ length: 40 }, (_, i) => i)
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[cards[i], cards[j]] = [cards[j], cards[i]]
    }
    return new Hand(
      cards.slice(0, 10),
      cards.slice(10, 10 + STACKS).map((c) => [c]),
      cards.slice(10 + STACKS),
    )
  }

  get roundPoints() {
    return this.played - 2 * this.reserve.length
  }

  draw() {
    // Discard is chronological: oldest comes first on turnover.
    if (this.wood.length < 3) this.wood.push(...this.discard.splice(0))
    this.discard.push(...this.wood.splice(0, 3))
  }

  source(index: number) {
    if (index < STACKS) return this.stacks[index]
    return index === RESERVE ? this.reserve : this.discard
  }

  top(index: number) {
    return this.source(index).at(-1) ?? null
  }

  view() {
    return {
      stacks: this.stacks,
      reserve: this.top(RESERVE),
      discard: this.top(DISCARD),
      left: this.reserve.length,
      wood: this.wood.length,
      used: this.discard.length,
    }
  }

  legal(src: number, dst: number, lanes: number[]) {
    if (!isSource(src) || !isDestination(dst)) return false
    const card = this.top(src)
    if (card == null) return false
    return dst >= STACKS ? targets(card, lanes).includes(dst) : fits(card, this.top(dst), src)
  }

  move(src: number, dst: number, lanes: number[], autoFill = true) {
    if (!this.legal(src, dst, lanes)) return false
    const card = this.source(src).pop()!
    if (dst >= STACKS) {
      lanes[dst - STACKS] = card + 1
      this.played++
    } else this.stacks[dst].push(card)
    if (autoFill && src < STACKS && !this.stacks[src].length && this.reserve.length) {
      this.stacks[src].push(this.reserve.pop()!)
    }
    return true
  }

  *options(lanes: number[]): Generator<[number, number]> {
    for (const src of [RESERVE, 0, 1, 2, DISCARD]) {
      const card = this.top(src)
      if (card == null) continue
      for (const dst of targets(card, lanes)) yield [src, dst]
      // Only dismantle runs to expose a shared play, avoiding loops.
      const buried = this.stacks[src]?.at(-2)
      if (buried != null && !targets(buried, lanes).length) continue
      for (let dst = 0; dst < STACKS; dst++) {
        if (this.legal(src, dst, lanes)) yield [src, dst]
      }
    }
  }

  reachable(lanes: number[]) {
    if (!this.options(lanes).next().done) return true
    const test = new Hand(this.reserve, this.stacks, [...this.wood], [...this.discard])
    for (let i = 0; i < this.wood.length + this.discard.length; i++) {
      test.draw()
      const card = test.top(DISCARD)!
      if (targets(card, lanes).length || this.stacks.some((_, d) => fits(card, this.top(d)))) return true
    }
    return false
  }
}
