import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dashDeal } from '../shared/dash.js'
import { targets } from '../shared/engine.js'

test('Daily Dash repeats for a day, changes tomorrow and can be cleared in any legal order', () => {
  for (let day = 20800; day < 21166; day++) {
    const { lanes, hand } = dashDeal(day)
    assert.deepEqual({ lanes, hand }, dashDeal(day))
    assert.notDeepEqual(hand, dashDeal(day + 1).hand)
    assert.equal(new Set(hand.stacks.flat()).size, 12)
    const visited = new Set<string>()
    function solve() {
      if (!hand.stacks.some(s => s.length)) return
      const key = hand.stacks.map(s => s.length).join('')
      if (visited.has(key)) return
      visited.add(key)
      let legal = 0
      for (const [src, stack] of hand.stacks.entries()) {
        for (const dst of targets(hand.top(src), lanes)) {
          legal++
          const prior = lanes[dst - 3]
          assert(hand.move(src, dst, lanes))
          solve()
          stack.push(prior)
          lanes[dst - 3] = prior
          hand.played--
        }
      }
      assert(legal, `stuck on day ${day}, stacks ${key}`)
    }
    solve()
  }
})
