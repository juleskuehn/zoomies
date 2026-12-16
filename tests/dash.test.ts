import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dashDeal } from '../shared/dash.js'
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
