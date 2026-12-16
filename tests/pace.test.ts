import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hand } from '../shared/engine.js'
import { Player, Room, RELAXED } from '../shared/game.js'

function race(level = RELAXED, fetch = [4, 5, 6], adaptive = true) {
  const owner = new Player('Pup', 1)
  owner.receive = () => {}
  const clock = { t: 0 }
  const room = Room.quick(owner, { bots: 2, level, rounds: 3 }, {
    adaptive, clock: () => clock.t, random: () => .5,
  })
  owner.hand = new Hand([8, 1], [[9], [19], [29]], fetch)
  clock.t = 4
  const [, a, b] = room.players
  a.due = b.due = 10
  return { owner, room, clock, a, b, flip: () => room.draw(owner) }
}

test('cycle lengths match actual rotations for every stock size and discard split', () => {
  for (let n = 0; n <= 32; n++) {
    const cards = Array.from({ length: n }, (_, i) => i)
    for (let used = 0; used <= n; used++) {
      const hand = new Hand([], [], cards.slice(used), cards.slice(0, used))
      const draw = () => { hand.draw(); return hand.top(1) }
      const cycle = Array.from({ length: hand.fetchCycle }, draw)
      assert.equal(new Set(cycle).size, cycle.length)
      assert.deepEqual(Array.from({ length: hand.fetchCycle }, draw), cycle)
      assert.equal(cycle.length, n < 3 ? Math.min(n, 1) : n % 3 ? n : n / 3)
    }
  }
})

test('one pass in threes, but all exposed tops otherwise; network and guided games never opt in', () => {
  for (const level of [RELAXED, 0, 1, 2]) {
    for (const adaptive of [true, false]) {
      for (const n of [3, 6, 25, 26, 27]) {
        const { flip, room, a } = race(level, Array(n).fill(4), adaptive)
        const flips = n % 3 ? n : n / 3
        for (let i = 1; i < flips; i++) {
          flip()
          assert.equal(a.due, 10)
        }
        flip()
        const enabled = adaptive && (level === 0 || level === RELAXED)
        assert.equal(!!room.catchUp?.active, enabled)
        assert.equal(a.due, enabled ? 4.2 : 10)
      }
    }
  }
})

test('never accelerate past a shared play, including one earlier in Fetch', () => {
  for (const hand of [
    new Hand([0], [[9], [19], [29]], [1, 2, 3]),
    new Hand([5], [[0], [19], [29]], [1, 2, 3]),
    new Hand([5], [[9], [19], [29]], [1, 2, 0, 3, 4, 6]),
    new Hand([5], [[9], [19], [29]], [0, 2, 3, 4, 6]),
  ]) {
    const { owner, room, flip } = race()
    owner.hand = hand
    for (let i = 0; i < 12; i++) {
      flip()
      assert.equal(room.catchUp?.active, false)
    }
  }
  // A permanently skipped 1 at a multiple of three should not prevent relief.
  const { room, flip } = race(0, [0, 2, 3])
  flip()
  assert(room.catchUp?.active)
})

test('a new opening cancels even a second accelerated bot due on the same tick', () => {
  for (const level of [RELAXED, 0]) {
    const { room, flip, clock, a, b } = race(level)
    a.hand = new Hand([7, 0], [[9], [19], [29]], [])
    b.hand = new Hand([7, 10], [[9], [19], [29]], [])
    flip()
    clock.t = 4.3
    room.tick()
    assert.equal(a.due, 5.3) // Medium reaction time
    assert(b.plan)
    clock.t = 5.31
    room.tick()
    assert.equal(room.catchUp?.active, false)
    assert.equal(b.hand.played, 0)
    assert.equal(b.plan, null)
    assert.equal(b.drag, null)
    assert.equal(b.intent, null)
    clock.t = 5.6
    room.tick()
    assert.equal(b.due, clock.t + (level === RELAXED ? 4 : 1.8))
  }
})

test('a newly reachable hidden Fetch play also restores normal speed; playing resets the cycle', () => {
  const { room, owner, flip, a } = race(0, [4, 5, 11, 2, 3, 6])
  flip(); flip()
  assert(room.catchUp?.active)
  a.hand = new Hand([9, 10], [[7], [19], [29]], [])
  room.move(a, 3, 3, 10, 0)
  assert.deepEqual(room.catchUp, { flips: 0, active: false })
  flip()
  room.move(owner, 4, 3, 11, 11)
  assert.equal(owner.hand.played, 1)
  assert.equal(room.catchUp?.flips, 0)
  for (let i = 0; i < 4; i++) flip()
  assert.equal(room.catchUp?.active, false)
  flip()
  assert.equal(room.catchUp?.active, true)
  room.finish(null)
  room.begin()
  assert.deepEqual(room.catchUp, { flips: 0, active: false })
})

test('a table shuffle starts a fresh cycle', () => {
  const { room, flip, a, b, clock } = race()
  flip()
  assert(room.catchUp?.active)
  a.hand = new Hand([0], [[7], [19], [29]], [])
  a.due = b.due = 100
  clock.t = room.stall!
  room.tick()
  assert(room.shuffling)
  assert.deepEqual(room.catchUp, { flips: 0, active: false })
})


test('optional stacking gets a full cycle of its own, but not an indefinite veto', () => {
  for (const hand of [
    new Hand([8], [[9], [19], [29]], [1, 2, 3]),
    new Hand([5], [[], [19], [29]], [1, 2, 3]),
    new Hand([5], [[8], [19], [29]], [1, 2, 3]),
    new Hand([5], [[9], [19], [29]], [1, 2, 8, 3, 4, 6]),
  ]) {
    const { owner, room, flip } = race()
    owner.hand = hand
    for (let i = 1; i < 2 * hand.fetchCycle; i++) {
      flip()
      assert.equal(room.catchUp?.active, false)
    }
    flip()
    assert.equal(room.catchUp?.active, true)
    assert.equal(room.stall, 33) // never force an early shuffle past that option
  }
})

test('shifting a card back and forth cannot prevent catch-up', () => {
  const { owner, room, flip } = race()
  owner.hand = new Hand([5], [[19, 8], [39], [29]], [1, 2, 3])
  flip()
  assert(room.catchUp?.active)
})

test('a complete cycle can shorten a proven deadlock but not skip a bot’s hidden move', () => {
  for (const blocked of [true, false]) {
    const { room, a, b, flip, clock } = race(RELAXED, [0, 2, 3, 4, 5, 6])
    a.hand = new Hand([6], [[7], [8], [9]], [4, 5, blocked ? 3 : 0])
    b.hand = new Hand([4], [[7], [8], [9]], [])
    flip()
    assert.equal(room.stall, 33)
    flip()
    assert.equal(room.stall, blocked ? clock.t + 5 : 33)
    clock.t += 5
    room.tick()
    assert.equal(room.shuffling, blocked)
  }
})

test('solo bots flip privately without a full play delay, but wait to claim the card', () => {
  for (const level of [RELAXED, 0]) {
    for (const adaptive of [true, false]) {
      const { room, a, clock } = race(level, [5, 6, 7], adaptive)
      a.hand = new Hand([5], [[7], [8], [9]], [1, 2, 0])
      const reaction = level === RELAXED ? 4 : 1.8
      room.botStep(a)
      assert.equal(a.plan, 'draw')
      assert.equal(a.due - clock.t < reaction - .01, adaptive)
      clock.t = a.due
      room.botStep(a)
      clock.t = a.due
      room.botStep(a)
      assert.equal(a.due, clock.t + reaction)
      assert.equal(a.hand.played, 0)
    }
  }
})
