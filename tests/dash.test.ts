import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dashDeal, challengeHash, parseChallenge, dashSeconds } from '../shared/dash.js'
import { fits, targets } from '../shared/engine.js'

for (const hard of [false, true]) {
  test(`Daily Dash (${hard ? 'hard' : 'normal'}) uses legal Stacks and clears in any order`, () => {
    for (let day = 20800; day < 21166; day++) {
      const { lanes, hand } = dashDeal(day, hard)
      assert.deepEqual({ lanes, hand }, dashDeal(day, hard))
      assert.notDeepEqual({ lanes, hand }, dashDeal(day + 1, hard))
      assert.equal(new Set(hand.stacks.flat()).size, 12)
      assert.equal(hand.count, hard ? 5 : 3)
      assert.equal(lanes.filter(Boolean).length, hard ? 8 : 4)
      for (const stack of hand.stacks) {
        for (let i = 1; i < stack.length; i++) assert(fits(stack[i], stack[i - 1]))
      }
      const visited = new Set<string>()
      function solve() {
        if (!hand.stacks.some(s => s.length)) return
        const key = hand.stacks.map(s => s.length).join('')
        if (visited.has(key)) return
        visited.add(key)
        let legal = 0
        for (const [src, stack] of hand.stacks.entries()) {
          for (const dst of targets(hand.top(src), lanes, hand.count)) {
            legal++
            const prior = lanes[dst - hand.count]
            assert(prior > 0)
            assert(hand.move(src, dst, lanes))
            solve()
            stack.push(prior)
            lanes[dst - hand.count] = prior
            hand.played--
          }
        }
        assert(legal, `stuck on day ${day}, stacks ${key}`)
      }
      solve()
    }
  })
}

test('friend races preserve the seed, mode and all splits, not the sender’s profile', () => {
  for (const hard of [true, false]) {
    const splits = Array.from({ length: 12 }, (_, i) => i * i * 145)
    const challenge = { day: 20866, hard, splits }
    const hash = challengeHash(challenge)
    assert.deepEqual(parseChallenge(hash), challenge)
    for (const invalid of [hash.slice(0, -6), hash + '.0', hash.replace('2', '1'), hash + '<',
      challengeHash({ ...challenge, splits: splits.slice().reverse() }), hash.replace(/\.[^.]+$/, '.zzzzzz')]) {
      assert.equal(parseChallenge(invalid), undefined)
    }
  }
})

test('displayed Dash times survive sharing on both sides of a rounding boundary', () => {
  const splits = [0, 205, 444.9, 700, 1015, 1244.5, 1350, 1655.1, 1800, 2111, 2210, 2344.9]
  const link = challengeHash({ day: 20866, hard: true, splits })
  const replay = parseChallenge(link)!
  assert.deepEqual(replay.splits.map(dashSeconds), splits.map(dashSeconds))
  assert.equal(dashSeconds(replay.splits[1]), '0.21s')
  assert.equal(dashSeconds(replay.splits[11]), '2.34s')
})
