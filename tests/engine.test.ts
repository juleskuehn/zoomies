import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DISCARD, Hand, STACKS, emptyLanes, fits, targets } from '../shared/engine.js'

for (let left = 0; left < 3; left++) {
  test(`wrap with ${left} left in Fetch`, () => {
    const cards = [1, 2, 3, 4, 5]
    const h = new Hand([], [[], [], []], cards.slice(0, left), cards.slice(left))
    h.draw()
    assert.deepEqual(h.discard, [1, 2, 3])
    assert.equal(h.top(DISCARD), 3)
    assert.deepEqual(h.wood, [4, 5])
  })
  test(`draw repeatedly with ${left} total`, () => {
    const cards = [0, 1].slice(0, left)
    const h = new Hand([], [[], [], []], cards.slice(0, 1), cards.slice(1))
    for (let i = 0; i < 5; i++) {
      h.draw()
      assert.deepEqual(h.discard, cards)
      assert.deepEqual(h.wood, [])
    }
  })
}

test('draw order survives discard plays', () => {
  const h = new Hand([6], [[1], [2], [3]], [8, 9, 10, 11, 12, 13, 14])
  h.draw()
  assert(h.move(4, 4, emptyLanes()))
  h.draw()
  assert.deepEqual(h.discard, [8, 9, 11, 12, 13])
  h.draw()
  assert.deepEqual(h.discard, [14, 8, 9])
  assert.deepEqual(h.wood, [11, 12, 13])
})

test('Fetch plays count with a full Dogpile', () => {
  const h = new Hand(
    Array.from({ length: 10 }, (_, i) => i + 20),
    [[30], [31], [32]],
    [2, 1, 0, 5, 4, 3, 8, 7, 6, 11, 10, 9],
  )
  const lanes = emptyLanes()
  for (let i = 0; i < 12; i++) {
    if (i % 3 === 0) h.draw()
    assert(h.move(DISCARD, STACKS + Math.floor(i / 10), lanes))
  }
  assert.deepEqual([h.played, h.reserve.length, h.roundPoints], [12, 10, -8])
})

test('alternating symbols, one card at a time', () => {
  for (const a of [0, 1, 2, 3])
    for (const b of [0, 1, 2, 3]) {
      assert.equal(fits(10 * a + 6, 10 * b + 7), a % 2 !== b % 2)
      assert(!fits(10 * a + 6, 10 * b + 8))
    }
  const h = new Hand([1, 2], [[7, 16, 25], [36], [18]], [])
  assert(h.move(0, 1, emptyLanes()))
  assert.deepEqual(h.stacks, [[7, 16], [36, 25], [18]])
  assert(!h.move(0, 2, emptyLanes()))
})

test('freeing a buried card can be productive', () => {
  const h = new Hand([28], [[3, 12], [23], [21]], [])
  const lanes = emptyLanes()
  lanes[0] = 3
  assert([...h.options(lanes)].some(([s, d]) => s === 0 && d === 1))
  assert(h.reachable(lanes))
})

test('all sixteen independent piles and no rollover from ten to one', () => {
  const h = Hand.deal(),
    lanes = emptyLanes()
  assert.deepEqual([h.reserve.length, h.stacks.length, h.wood.length], [10, 3, 27])
  const order = [15, 7, 2, 4, 0, 8, 3, 1, 12, 6, 10, 14, 9, 11, 13, 5]
  order.forEach((cell, j) => {
    const card = (j % 4) * 10
    assert.deepEqual(new Set(targets(card, lanes)), new Set(order.slice(j).map((i) => 3 + i)))
    h.discard = [card]
    assert(h.move(4, cell + 3, lanes))
  })
  assert.deepEqual(
    order.map((i) => lanes[i]),
    order.map((_, j) => (j % 4) * 10 + 1),
  )
  assert.deepEqual(targets(0, lanes), [])
  assert.deepEqual(targets(1, lanes), [3, 12, 15, 18])
  for (let card = 1; card <= 9; card++) {
    h.discard = [card]
    assert(h.move(4, 18, lanes))
  }
  assert.equal(lanes[15], 10)
  assert.deepEqual(targets(1, lanes), [3, 12, 15])
  assert.deepEqual(targets(10, lanes), [])
})

test('manual stacks leave a 4 in the Dogpile while playing 1, 2, 3', () => {
  const h = new Hand([7, 3], [[2], [1], [0]], [], [9])
  const lanes = emptyLanes()
  for (const src of [2, 1, 0]) {
    assert(h.move(src, 3, lanes, false))
    assert.equal(h.top(3), 3)
    assert.equal(h.top(src), null)
    assert(!h.legal(DISCARD, src, lanes))
    assert(!h.legal(0, src, lanes))
  }
  assert(h.move(3, 3, lanes, false))
  assert.equal(h.played, 4)
  assert(h.reachable(lanes)) // The only move left is a manual refill.
  assert(h.move(3, 1, lanes, false))
  assert.deepEqual(h.stacks, [[], [7], []])
  assert.equal(h.reserve.length, 0)
})

test('only manual refill can split a Stack, moving one exposed card and leaving the Dogpile alone', () => {
  for (const count of [3, 5]) {
    const lanes = emptyLanes()
    lanes[0] = 4 // Red 5 will fit as soon as we uncover it.
    const h = new Hand([7], [[15, 4, 13], [9], ...Array.from({ length: count - 2 }, () => [])], [], [16])
    const slot = count - 1
    assert(!h.move(0, slot, lanes))
    assert(!h.move(0, slot, lanes, true))
    assert(!h.move(count + 1, slot, lanes, false)) // Fetch
    assert(!h.move(1, slot, lanes, false)) // lone card
    assert(!h.move(0, 1, lanes, false)) // occupied: normal rules still apply
    assert(h.move(0, slot, lanes, false))
    assert.deepEqual(h.stacks[slot], [13])
    assert.deepEqual(h.stacks[0], [15, 4])
    assert.deepEqual(h.reserve, [7])
    assert.equal(h.played, 0)
    assert(h.move(0, count, lanes, false))
    assert.equal(lanes[0], 5)
    assert.equal(h.played, 1)
  }
})

test('a Fetch shuffle rescues the only playable card even when every draw skips it', () => {
  for (const size of [2, 3, 6, 9]) {
    const hand = new Hand([19], [[29], [39], [9]], [0, 1, 2, 3, 4, 5, 6, 7, 11].slice(0, size))
    const lanes = emptyLanes()
    assert(!hand.reachable(lanes))
    assert(hand.shuffleFetch(lanes, () => .999)) // Force identity permutation before the cut.
    hand.draw()
    assert.equal(hand.top(DISCARD), 0)
  }
})
