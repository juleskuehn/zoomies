import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hand } from '../shared/engine.js'
import { Room, Player } from '../shared/game.js'
import { rivals, pace, priority, pairs } from '../shared/rivals.js'
import { ranks } from '../shared/progress.js'

test('each unlock offers a progressively faster, private one-round duel with a rematch', () => {
  assert.equal(rivals.length, ranks.length)
  for (const [i, rival] of rivals.entries()) {
    const p = new Player('Pup', 0)
    p.receive = () => {}
    const room = Room.challenge(p, i)
    assert.equal(room.players.length, 2)
    assert.equal(room.players[1].name, rival.name)
    assert.equal(room.players[1].avatar, rival.avatar)
    assert.equal(room.public, false)
    assert.equal(room.rounds, 1)
    assert.equal(room.phase, 'play')
    if (i > 0) assert(pace(i, 10, 0).low < pace(i - 1, 10, 0).low)
    room.finish(p.id)
    room.begin()
    assert.equal(room.view().rival, i)
    assert.equal(room.players[1].score, 0)
  }
})

test('Penny opens, Daisy fetches, Otis goes out, Kylo and Howie sprint, Nora sees the setup', () => {
  const hand = new Hand([5], [[0], [12], [13]], [], [8])
  const moves: [number, number][] = [[3, 3], [0, 4], [4, 5], [1, 6]]
  assert.equal(priority(0, hand, moves)?.[0], 0)
  assert.equal(priority(1, hand, moves)?.[0], 4)
  assert.equal(priority(2, hand, moves)?.[0], 3)
  assert(pace(3, 6, 2).high < pace(3, 6, 1).high)
  assert(pace(4, 3, 0).high < pace(4, 4, 0).high)
  assert.equal(priority(5, hand, moves)?.[0], 1)
})

test('network Quick play cannot opt into a Park League medal', () => {
  const p = new Player('Pup', 1)
  p.receive = () => {}
  assert.equal(Room.quick(p, { bots: 1, rival: 5 }).view().rival, undefined)
})

test('Pair races cover every combination, with individual bot tempos and no duel identity', () => {
  const visited = new Set<string>()
  assert.deepEqual(pairs[0], [0, 1])
  for (const [index, pair] of pairs.entries()) {
    assert(pair[0] < pair[1])
    visited.add(pair.join())
    const player = new Player('Pup', 1)
    player.receive = () => {}
    const room = Room.challenge(player, { pair: index }, { clock: () => 10 })
    assert.equal(room.view().rival, undefined)
    assert.equal(room.view().pair, index)
    assert.equal(room.players.length, 3)
    assert.equal(player.hand.count, 3)
    for (const [seat, index] of pair.entries()) {
      const bot = room.players[seat + 1]
      assert.equal(bot.name, rivals[index].name)
      room.botStep(bot)
      assert.equal(bot.due, 10 + rivals[index].reaction)
    }
    room.finish(player.id)
    room.begin()
    assert.equal(room.view().pair, index)
  }
  assert.equal(visited.size, 15)
})

test('The Full Monty has three distinct visitors, with no duel or pair identity even after a rematch', () => {
  const player = new Player('Pup', 3)
  player.receive = () => {}
  const room = Room.challenge(player, 'monty', { clock: () => 10, random: () => .5 })
  assert.equal(room.rounds, 1)
  assert.equal(room.public, false)
  assert.deepEqual(room.players.slice(1).map(p => [p.name, p.avatar]), [
    ['Blonde Monty', 0], ['Black Monty', 17], ['Pom Monty', 5],
  ])
  for (const bot of room.players.slice(1)) room.botStep(bot)
  assert.equal(new Set(room.players.slice(1).map(p => p.due)).size, 3)
  room.finish(player.id)
  room.begin()
  const view = room.view()
  assert.equal(view.monty, true)
  assert.equal(view.pair, undefined)
  assert.equal(view.rival, undefined)
  assert.equal(view.players.length, 4)
})
