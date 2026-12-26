import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hand, emptyLanes } from '../shared/engine.js'
import { Player, Room, type Update } from '../shared/game.js'

// Clock and deal stream are explicit so bot/race tests never sleep.
function seeded(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
}
function human(name = 'A', avatar = 0) {
  const p = new Player(name, avatar)
  const events: Update[] = []
  p.receive = (msg) => events.push(structuredClone(msg))
  return Object.assign(p, { events })
}
function game() {
  const a = human(),
    b = human('B', 1)
  const time = { t: 100 }
  const r = new Room(a, { clock: () => time.t, random: seeded(765) })
  r.add(b)
  a.events.length = b.events.length = 0
  return { a, b, r, time }
}

test('stale drop and non-owner controls rejected', () => {
  const { a, b, r } = game()
  r.handle(b, { op: 'bot' })
  r.handle(b, { op: 'privacy' })
  assert.equal(r.players.length, 2)
  assert(r.public)
  r.phase = 'play'
  r.lanes[1] = 17
  for (const p of [a, b]) {
    p.hand = new Hand([2, 4], [[17], [1], [12]], [])
  }
  for (const p of [a, b]) r.aim(p, 0, 4)
  const msg = { op: 'move', src: 0, dst: 4, version: 17, card: 17, round: 0 }
  for (const p of [a, b, b]) r.handle(p, msg)
  assert.deepEqual([a.hand.played, b.hand.played, b.hand.top(0), b.intent, r.lanes[1]], [1, 0, 17, null, 18])
})

test('45 bot rounds finish without losing or duplicating cards', () => {
  const random = seeded(765)
  for (const n of [2, 3, 4])
    for (let j = 0; j < 15; j++) {
      let t = 100
      const a = new Player('A', 0, true)
      const r = new Room(a, { random, clock: () => t, level: j % 3 })
      for (let i = 1; i < n; i++) r.addBot()
      r.begin()
      t += 3
      for (let i = 0; i < 2000 && r.phase === 'play'; i++) {
        t += 0.5
        r.tick()
      }
      assert.equal(r.phase, 'result')
      for (const p of r.players) {
        const h = p.hand
        const cards = [...h.wood, ...h.discard, ...h.reserve, ...h.stacks.flat()]
        assert.equal(new Set(cards).size, cards.length)
        assert.equal(cards.length, 40 - h.played)
        assert.equal(p.score, h.played - 2 * h.reserve.length)
      }
      const old = a.score
      r.begin()
      assert.deepEqual([a.score, a.hand.played, r.round], [old, 0, 2])
    }
})

test('deals are independent and have no forced opening', () => {
  const r = new Room(new Player('A', 0, true), { random: seeded(1) })
  for (let i = 0; i < 3; i++) r.addBot()
  r.begin()
  const decks = r.players.map(({ hand: h }) => [...h.reserve, ...h.stacks.flat(), ...h.wood])
  assert.equal(new Set(decks.map((d) => d.join(','))).size, 4)
  for (const d of decks)
    assert.deepEqual(
      d.slice().sort((a, b) => a - b),
      Array.from({ length: 40 }, (_, i) => i),
    )
  assert.deepEqual(r.lanes, emptyLanes())
})

test('aim is bound to one specific pile', () => {
  const { a, b, r } = game()
  r.phase = 'play'
  r.lanes.fill(1)
  for (const p of [a, b]) p.hand = new Hand([2, 4], [[1], [5], [9]], [])
  r.aim(a, 0, 3)
  r.aim(b, 0, 7)
  r.move(a, 0, 3, 1, 1)
  assert.equal(b.intent?.dst, 7)
  r.move(b, 0, 7, 1, 1)
  assert.deepEqual([a.hand.played, b.hand.played, a.hand.reserve, a.hand.top(0)], [1, 1, [2], 4])
})

for (const [level, wait] of [1.8, 1, 0.5, 3].entries())
  test(`fresh reaction on level ${level}`, () => {
    let t = 100
    const bot = new Player('Bot', 0, true)
    const r = new Room(bot, { level, clock: () => t })
    r.phase = 'play'
    bot.hand = new Hand([5, 2], [[1], [5], [7]], [])
    r.lanes[0] = 1
    r.tick()
    assert(bot.plan && bot.due === 100 + wait)
    t += wait - 0.01
    r.tick()
    assert.equal(r.lanes[0], 1)
    assert.equal(bot.intent?.dst, 3)
    t += 0.02
    r.tick()
    assert.deepEqual([r.lanes[0], bot.hand.top(0)], [2, 2])
    t = bot.due + 0.01
    r.tick()
    assert(bot.due >= t + wait)
  })

test('four green ones with the same stale cell all land', () => {
  const { r } = game()
  r.add(human('C', 2))
  r.add(human('D', 3))
  r.phase = 'play'
  for (const p of r.players) {
    p.hand = new Hand([6, 7], [[30], [19], [22]], [])
    r.aim(p, 0, 6)
    assert.equal(p.intent, null)
  }
  for (const p of r.players) {
    r.handle(p, { op: 'move', src: 0, dst: 6, card: 30, version: 0, round: 0 })
    assert.equal(p.hand.played, 1)
  }
  assert.deepEqual(
    r.lanes.flatMap((v, i) => (v === 31 ? [i] : [])),
    [2, 3, 6, 7],
  )
})

test('bot openings choose from all empty cells', () => {
  const bot = new Player('Bot', 0, true)
  const r = new Room(bot, { random: seeded(74) })
  r.phase = 'play'
  const cells = new Set<number>()
  for (let i = 0; i < 250; i++) {
    r.lanes = emptyLanes()
    r.lanes[6] = 31
    r.lanes[12] = 11
    bot.hand = new Hand([5, 30], [[9], [19], [29]], [])
    r.botStep(bot)
    r.botStep(bot)
    assert.deepEqual([r.lanes[6], r.lanes[12]], [31, 11])
    const changed = r.lanes.flatMap((v, i) => (v === 31 && i !== 6 ? [i] : []))
    assert.equal(changed.length, 1)
    cells.add(changed[0])
  }
  assert.equal(cells.size, 14)
})

test('aim and drop ignore unrelated piles', () => {
  const a = human(),
    r = new Room(a)
  a.hand = new Hand([5, 31], [[7], [19], [29]], [])
  r.phase = 'play'
  r.lanes[15] = r.lanes[0] = 31
  r.lanes[11] = 11
  for (const wrong of [14, 10]) {
    r.aim(a, 3, wrong)
    assert(!a.intent)
  }
  r.move(a, 3, 14, 31, 11)
  assert.equal(a.hand.played, 0)
  r.aim(a, 3, 18)
  assert.deepEqual(a.view().aim, 18)
  r.move(a, 3, 18, 31, 31)
  assert.deepEqual([r.lanes[15], r.lanes[0], r.lanes[11], a.hand.played], [32, 31, 11, 1])
})

for (const late of ['move', 'miss', 'redirect', 'cancel', 'too-fast', 'expired', 'no-drag'])
  test(`finish feedback: ${late}`, () => {
    const { r, a, b, time } = game(),
      c = human('C')
    r.add(c)
    r.phase = 'play'
    r.lanes[5] = r.lanes[8] = 7
    for (const p of r.players) {
      p.hand = new Hand([3, 5], [[7], [15], [28]], [])
      if (p !== b || late !== 'no-drag') r.aim(p, 0)
    }
    time.t += late === 'too-fast' ? 0.015 : 0.14
    r.move(a, 0, 8, 7, 7)
    const cues = () => a.events.filter((m) => 'race' in m)
    assert.equal(cues().length, 0)
    assert.equal(a.hand.played, 1)
    if (late === 'cancel') r.aim(b, -1)
    if (late === 'expired') time.t += 1.5
    if (late === 'no-drag') {
      time.t += 0.02
      r.aim(b, 0)
      time.t += 0.2
    }
    if (late === 'move') r.aim(b, 0, 8)
    r.handle(b, {
      op: ['move', 'redirect'].includes(late) ? 'move' : 'miss',
      src: 0,
      dst: late === 'redirect' ? 11 : 8,
      card: 7,
      version: 7,
      round: 0,
    })
    assert.deepEqual(cues(), ['move', 'miss'].includes(late) ? [{ race: 8, round: 0 }] : [])
    assert.equal(b.hand.played, Number(late === 'redirect'))
    if (cues().length) {
      r.move(c, 0, 8, 7, 7)
      assert.equal(cues().length, 1)
    }
  })

for (const remaining of [0.9, 0.15])
  test(`bot reach with ${remaining}s remaining`, () => {
    const a = human(),
      bot = new Player('Bot', 1, true)
    let t = 10
    const r = new Room(a, { clock: () => t })
    r.add(bot)
    r.phase = 'play'
    r.lanes[4] = 7
    for (const p of [a, bot]) p.hand = new Hand([23, 7], [[4], [14], [24]], [])
    r.botStep(bot)
    t = bot.due - remaining
    r.move(a, 3, 7, 7, 7)
    const last = a.events.at(-1)
    assert(last && 'event' in last && last.event?.kind === 'move')
    assert.deepEqual(last.event.losers, remaining === 0.15 ? [bot.id] : [])
    assert.equal(bot.plan, null)
    assert.equal(bot.hand.played, 0)
  })

test('only shared exposed cards are previewed', () => {
  const { a, b, r } = game()
  r.phase = 'play'
  a.hand = new Hand([12, 27], [[0], [15], [17]], [30, 28, 14])
  b.hand = Hand.deal()
  for (const [src, x, y] of [
    [0, null, null],
    [1, 0, 1001],
    [1, true, 40],
    [4, 0, 0],
    [5, 0, 0],
  ]) {
    r.handle(a, { op: 'aim', src, x, y, round: 0 })
    assert.equal(a.drag, null)
  }
  assert.equal(b.events.length, 0)
  r.handle(a, { op: 'aim', src: 0, dst: 3, x: 12, y: 14, round: 0, card: 33 })
  assert.deepEqual(b.events, [{ motion: a.id, drag: { src: 0, card: 0, x: 12, y: 14 }, round: 0 }])
  assert(!a.intent)
  r.move(a, 0, 3, 0, 0)
  assert.equal(r.lanes[0], 1)
  assert.equal(a.view().drag, null)
})

test('a stalled green 1 preview expires without playing or blocking a later drop', () => {
  const { a, b, r, time } = game()
  r.phase = 'play'
  a.hand = new Hand([8, 30], [[2], [15], [17]], [])
  b.hand = new Hand([9, 31], [[8], [18], [28]], [])
  const aim = { op: 'aim', round: 0, src: 3, dst: 8, x: 375, y: 375 }
  r.handle(a, aim)
  time.t += .8
  r.handle(a, { ...aim, x: 376 })
  time.t += .4
  r.tick()
  assert.equal(a.view().drag?.card, 30)
  time.t += .8
  r.tick()
  assert.deepEqual(b.events.at(-1), { motion: a.id, drag: null, round: 0 })
  assert.equal(a.view().drag, null)
  assert.equal(r.lanes[5], 0)
  assert(!b.hand.legal(3, 8, r.lanes))

  // The player can still release after a long hold. Only then is the 2 legal.
  r.handle(a, { op: 'move', round: 0, src: 3, dst: 8, card: 30, version: 0 })
  assert.equal(r.lanes[5], 31)
  r.handle(b, { op: 'move', round: 0, src: 3, dst: 8, card: 31, version: 31 })
  assert.equal(r.lanes[5], 32)
})

test('two opening bots aim at distinct empty cells even if their original choice was taken', () => {
  let t = 12
  const a = human(), b = human('B'), c = new Player('C', 2, true), d = new Player('D', 3, true)
  const r = new Room(a, { clock: () => t, random: () => 0 })
  for (const p of [b, c, d]) r.add(p)
  for (const [i, p] of r.players.entries()) p.hand = new Hand([6, i * 10], [[9], [29], [15]], [])
  r.phase = 'play'
  r.tick() // Both bots initially pick the top-left corner.
  const due = c.due
  r.move(a, 3, 3, 0, 0)
  t = due - .25
  r.tick()
  const openings = [c, d].map(bot => {
    const drag = bot.view().drag
    assert(drag && 'dst' in drag)
    assert.equal(r.lanes[drag.dst - 3], 0)
    return drag.dst
  })
  assert.notEqual(openings[0], openings[1])
  assert.equal(r.lanes.filter(Boolean).length, 1)
  t = due + .01
  r.tick()
  assert.deepEqual(openings.map(dst => r.lanes[dst - 3]), [21, 31])
})

test('bot preview precedes commit without reserving the opening', () => {
  let t = 12
  const a = human(),
    bot = new Player('Bot', 1, true),
    r = new Room(a, { clock: () => t })
  r.add(bot)
  a.hand = new Hand([6, 0], [[9], [29], [15]], [])
  bot.hand = new Hand([6, 30], [[9], [29], [15]], [])
  r.phase = 'play'
  r.tick()
  assert.equal(bot.drag, null)
  assert(bot.plan && bot.plan !== 'draw')
  const { dst } = bot.plan
  t = bot.due - 0.25
  r.tick()
  assert.deepEqual(bot.drag, { src: 3, card: 30, dst, ms: 250 })
  assert(!r.lanes.some(Boolean))
  const due = bot.due
  t = due - .15
  r.move(a, 3, dst, 0, 0)
  const redirected = bot.view().drag
  assert(redirected && 'dst' in redirected)
  assert.equal(redirected.ms, 150)
  assert.equal(r.lanes[redirected.dst - 3], 0)
  assert.equal(bot.due, due)
  t = due + 0.01
  r.tick()
  assert.equal(bot.drag, null)
  assert.equal(r.lanes[redirected.dst - 3], 31)
  assert.equal(r.lanes[dst - 3], 1)
  assert.equal(r.lanes.filter((v) => v === 31).length, 1)
})

test('opponents see only exposed cards and counts', () => {
  const p = human()
  p.hand = new Hand([25, 34], [[16, 5], [0], [13]], [37, 26, 24], [3, 19])
  const before = p.view()
  assert.deepEqual(before.cards, [5, 0, 13, 34, 19])
  assert.deepEqual([before.wood, before.left], [3, 2])
  p.hand.wood.reverse()
  p.hand.reserve[0] = 10
  p.hand.discard[0] = 2
  assert.deepEqual(p.view(), before)
  assert(!('cards' in p.seat()))
  p.hand.draw()
  assert.equal(p.view().cards[4], 37)
})

test('ready is optional and scoped to the finished round', () => {
  const { r, a, b } = game(),
    other = human('Other')
  r.add(other)
  r.begin()
  const signal = { op: 'ready', round: 1 }
  r.handle(b, signal)
  assert(!b.ready)
  r.finish(b.id)
  r.handle(b, signal)
  assert(b.seat().ready && !other.ready)
  r.handle(b, { op: 'start' })
  assert.equal(r.phase, 'result')
  r.handle(a, { op: 'start' })
  assert.equal(r.phase, 'play')
  assert(!b.ready)
  r.finish(a.id)
  r.handle(b, signal)
  assert(!b.ready)
})

test('rematch waits for missing player to reconnect', () => {
  const { r, a, b } = game()
  r.begin()
  r.finish(a.id)
  b.receive = null
  r.handle(a, { op: 'start' })
  assert.equal(r.phase, 'result')
  const last = a.events.at(-1)
  assert(last && 'error' in last && last.error.includes('B to reconnect'))
  b.receive = () => {}
  r.handle(a, { op: 'start' })
  assert.equal(r.phase, 'play')
  assert.equal(r.round, 2)
})

test('solo pause freezes countdown, moves, plans and deadlines', () => {
  const { r, a, b, time } = game()
  r.remove(b)
  r.addBot()
  const bot = r.players[1]
  r.begin()
  time.t++
  const pause = { op: 'pause', round: 1 },
    resume = { op: 'resume', round: 1 }
  r.handle(a, pause)
  assert.equal(r.pausedAt, time.t)
  const due = bot.due
  time.t += 90
  r.handle(a, { ...resume, round: 0 })
  r.tick()
  assert(bot.plan === null && r.pausedAt !== null)
  r.handle(a, resume)
  assert.equal(r.start, time.t + 2)
  assert.equal(bot.due, due + 90)
  time.t = bot.due + 0.01
  r.tick()
  const plan = bot.plan,
    deadline = bot.due,
    stall = r.stall!
  assert.notEqual(plan, null)
  r.handle(a, pause)
  const before = structuredClone(a.hand.view())
  time.t += 300
  r.tick()
  r.handle(a, { op: 'draw', round: 1 })
  assert.deepEqual(a.hand.view(), before)
  assert.equal(bot.plan, plan)
  r.handle(a, resume)
  assert.equal(bot.due, deadline + 300)
  assert.equal(r.stall, stall + 300)
})

test('multiplayer disconnect cannot enable pause', () => {
  const { a, b, r, time } = game()
  r.addBot()
  const bot = r.players[2]
  r.begin()
  b.receive = null
  r.pause()
  r.handle(a, { op: 'pause', round: 1 })
  assert(!r.solo && r.pausedAt === null)
  time.t = bot.due + 0.1
  r.tick()
  assert(bot.plan)
})

test('Dogpile penalty on stalemate, no bones for zero high score', () => {
  const { a, b, r } = game()
  r.begin()
  a.hand.played = 5
  a.hand.reserve = [0, 1, 2]
  b.hand.played = 2
  b.hand.reserve = [0]
  r.finish(null)
  assert.deepEqual(
    [a.view().roundPoints, a.score, b.score, r.result?.high, a.bones, b.bones],
    [-1, -1, 0, 0, 0, 0],
  )
})

test('five round podium uses points only and remains frozen until a successful restart', () => {
  const { a, b, r } = game()
  r.add(human('C', 2))
  for (let i = 0; i < 5; i++) {
    r.begin()
    r.players.forEach((p, j) => {
      p.hand.played = [1, 4, 6][j]
      p.hand.reserve = [0, 1].slice(0, j)
    })
    r.finish(a.id)
    assert(r.result?.photo)
    r.add(human('Late', 4))
    assert.equal(r.players.length, 3)
    assert.equal(!!r.result?.podium, i === 4)
  }
  const podium = r.result!.podium!
  assert.deepEqual(podium[0].stats, Array(5).fill({ played: 4, points: 2 }))
  assert.deepEqual(
    podium.map((p) => [p.score, p.crowns, p.bones]),
    [
      [10, 0, 5],
      [10, 0, 5],
      [5, 5, 0],
    ],
  )
  b.receive = null
  r.begin()
  assert.equal(r.round, 5)
  assert.equal(r.result?.podium, podium)
  r.remove(b)
  assert.equal(r.result!.podium![0].id, b.id)
  r.begin()
  assert.equal(r.round, 1)
  assert.equal(r.result, null)
  assert(r.players.every((p) => !p.score && !p.crowns && !p.bones && !p.stats.length))
  r.finish(null)
  r.handle(a, { op: 'lobby' })
  assert.deepEqual([r.round, r.phase, r.result], [0, 'lobby', null])
})

test('paw fives are scoped to sender, recipient and round', () => {
  const { r, a, b } = game()
  r.begin()
  const msg = { op: 'five', round: 1, id: b.id }
  r.handle(a, msg)
  assert(!r.fives.size)
  r.finish(a.id)
  b.events.length = 0
  r.handle(a, msg)
  r.handle(a, msg)
  r.handle(b, msg)
  r.handle(a, { ...msg, id: 'nonplayer' })
  assert.deepEqual(b.events, [{ five: [a.id, b.id], round: 1 }])
  r.begin()
  r.finish(b.id)
  r.handle(a, msg)
  assert(!r.fives.size)
  r.handle(a, { ...msg, round: 2 })
  assert.equal(r.fives.size, 1)
})

test('ordinary bots avoid both occupied portraits and player nicknames', () => {
  const r = new Room(human('nOra', 1), { random: () => 0 })
  r.addBot()
  assert.notEqual(r.players[1].name, 'Nora')
  assert.notEqual(r.players[1].avatar, 1)
  assert.equal(r.owner.name, 'nOra')
})

for (const [settings, count, level] of [
  [{}, 3, 1],
  [{ bots: 1, level: 0 }, 1, 0],
  [{ bots: 2, level: 3 }, 2, 3],
  [{ bots: 2, level: 4 }, 2, 1],
  [{ bots: 9, level: null }, 3, 1],
] as const) {
  test(`private Quick play: ${JSON.stringify(settings)}`, () => {
    const p = human(),
      r = Room.quick(p, settings)
    assert.deepEqual([r.phase, r.round, r.solo, r.public], ['play', 1, true, false])
    assert.equal(p.events.length, 1)
    assert.equal(r.players.length, count + 1)
    assert.equal(r.level, level)
    assert.equal(new Set(r.players.map((q) => q.avatar)).size, count + 1)
  })
}

test('only the host can set a supported round count before dealing', () => {
  const { a, b, r } = game()
  const choose = (rounds: unknown, p = a) => r.handle(p, { op: 'rounds', rounds })
  choose(3)
  choose(1, b)
  for (const invalid of [0, 2, 6, '1', null]) choose(invalid)
  assert.equal(r.view().rounds, 3)
  for (let i = 1; i <= 3; i++) {
    r.begin()
    choose(1)
    r.finish(a.id)
    choose(1)
    assert.equal(r.rounds, 3)
    assert.equal(!!r.result?.podium, i === 3)
  }
  r.handle(a, { op: 'lobby' })
  assert.equal(r.rounds, 3)
  choose(1)
  assert.equal(r.rounds, 1)
})

test('a single round ends without a podium, and Play again resets the scores', () => {
  const a = human()
  const r = Room.quick(a, { rounds: 1, bots: 1 })
  r.finish(a.id)
  assert.equal(r.view().rounds, 1)
  assert.equal(r.result?.podium, undefined)
  r.begin()
  assert.equal(r.round, 1)
  assert(r.players.every((p) => !p.score && !p.crowns && !p.bones && !p.stats.length))
})

test('runs use accepted center plays, include the winning card, and reset on a rematch', () => {
  const { a, r, time } = game()
  r.begin()
  time.t += 4
  a.hand = new Hand([9], [[0], [12], [3]], [], [1])
  r.move(a, 0, 3, 0, 0, false)
  time.t += 1
  r.move(a, 1, 2, 12, 0, false) // private move
  r.move(a, 4, 3, 1, 4) // stale
  time.t += .7
  r.move(a, 4, 3, 1, 1)
  assert.equal(a.run, 1)
  time.t += 1.64
  r.lanes[1] = 9
  r.move(a, 3, 4, 9, 9)
  const last = a.events.at(-1)
  assert(last && 'event' in last && last.event?.kind === 'move')
  assert.equal(last.event.run, 2)
  const result = r.result!
  assert.deepEqual(result.highlights[a.id], { bestRun: 2, fetch: 1, openings: 1, tens: 1, stacks: 1 })
  assert.equal(a.score, 3)
  r.sync()
  assert.equal(r.view().result!.id, result.id)
  r.begin()
  assert.equal(a.run, 0)
  assert.equal(a.highlights.bestRun, 0)
  r.finish(null)
  assert.notEqual(r.result!.id, result.id)
})

test('duels deal five Stacks and keep both extra slots distinct from Fetch and center', () => {
  const { r, a, b } = game()
  r.begin()
  for (const p of [a, b]) {
    assert.equal(p.hand.stacks.length, 5)
    assert.equal(p.hand.wood.length, 25)
    assert.equal(p.view().cards.length, 7)
  }
  a.hand = new Hand([28, 19, 7], [[5], [16], [36], [0], [1]], [], [2])
  r.move(a, 3, 20, 0, 0, false)
  r.move(a, 5, 3, 7, -1)
  r.aim(a, 4, 20)
  assert.equal(a.intent?.dst, 20)
  r.move(a, 4, 20, 1, 1)
  r.move(a, 6, 20, 2, 2)
  assert.deepEqual(a.view().cards, [5, 16, 36, 7, 19, 28, null])
  assert.equal(a.highlights.fetch, 1)
  assert.equal(a.hand.played, 3)
  assert.equal(r.lanes[15], 3)
  r.resetSeries()
  r.addBot()
  r.begin()
  assert.equal(a.hand.count, 3)
  assert.equal(a.hand.wood.length, 27)
})

test('plays restart the stall clock, draws do not; both players wait for the same shuffle', () => {
  const { r, a, b, time } = game()
  r.begin()
  for (const p of [a,b]) p.hand = new Hand([29, 6], [[0], [9], [19]], [20, 4, 5, 2, 12, 13])
  time.t = r.start + 28
  r.move(a, 0, 3, 0, 0)
  const deadline = time.t + 30
  time.t = deadline - .1
  r.draw(b)
  r.tick()
  assert.equal(r.stall, deadline)
  assert.equal(b.hand.discard.length, 3)
  r.preview(b, 4, 100, 100)
  time.t = deadline
  r.tick()
  for (const p of [a,b]) {
    const msg = p.events.at(-1)!
    assert('room' in msg && msg.room && msg.room.shuffling && msg.event?.kind === 'shuffle')
    assert.equal(msg.room.delay, 2000)
    assert.equal(p.drag, null)
    assert.deepEqual(p.hand.wood.slice().sort((a,b) => a-b), [2,4,5,12,13,20])
    assert.equal(p.hand.discard.length, 0)
    r.handle(p, { op: 'draw', round: 1 })
    assert.equal(p.hand.wood.length, 6)
  }
  assert.deepEqual(a.hand.reserve, [29])
  assert.equal(a.hand.top(0), 6)
  assert.equal(r.lanes[0], 1)
  time.t += 2
  r.handle(b, { op: 'draw', round: 1 })
  assert.equal(b.hand.wood.length, 3)
  assert.equal(r.view().shuffling, false)
})

test('all four decks can be blocked even with every Fetch card available', () => {
  const { r, time } = game()
  r.add(human('C', 2))
  r.add(human('D', 3))
  r.begin()
  for (const p of r.players) {
    const deck = Array.from({length: 40}, (_, i) => i)
    // All four 1s are buried in the Dogpile, all exposed tops are 2s.
    const reserve = [0, 10, 20, 30, 7, 8, 9, 6, 5, 1]
    p.hand = new Hand(reserve, [[11], [21], [31]], deck.filter(c => !reserve.includes(c) && c % 10 !== 1))
  }
  time.t = r.start + 30
  r.tick()
  assert.equal(r.phase, 'result')
  assert.equal(r.winner, null)
  assert(r.players.every(p => p.score === -20 && p.crowns === 0))
})


test('skill patches count only successful combinations, not refills or shuttling', () => {
  for (const auto of [false, true]) {
    const { a, r } = game()
    r.begin()
    a.hand = new Hand([8, 1, 22], [[5], [16], [13], [36], [0]], [])
    r.move(a, 0, 1, 5, 0, auto)
    assert.equal(a.highlights.stacks, 1)
    r.move(a, 1, 3, 5, 0, auto) // move the top of a pair
    if (!auto) r.move(a, 5, 0, 22, 0, auto)
    r.move(a, 5, 2, 1, 0, auto) // not one lower
    assert.equal(a.highlights.stacks, 1)
    r.move(a, 0, 2, 22, 0, auto)
    assert.equal(a.highlights.stacks, 2)
    a.hand.reserve = [2]
    r.move(a, 5, 2, 2, 0, auto) // wrong suit
    assert.equal(a.highlights.stacks, 2)
    a.hand.reserve = [11]
    r.move(a, 5, 2, 11, 0, auto)
    assert.equal(r.result!.highlights[a.id].stacks, 3)
    assert.equal(a.hand.played, 0)
  }
})

test('room requires manual refill to split and does not count split/restack loops', () => {
  const { r, a, time } = game()
  r.begin()
  time.t = r.start + 1
  a.hand = new Hand([7], [[13], [4], [9], [19], [29]], [])
  const move = { op: 'move', round: r.round, card: 13, src: 0, dst: 1, autoFill: false }
  r.handle(a, move)
  assert.equal(a.highlights.stacks, 1)
  const split = { ...move, src: 1, dst: 0 }
  for (const autoFill of [true, undefined, 0]) {
    r.handle(a, { ...split, autoFill })
    assert.equal(a.hand.top(0), null)
  }
  r.handle(a, { ...split, card: 4 }) // not the exposed card
  assert.equal(a.hand.top(0), null)
  for (let i = 0; i < 3; i++) {
    r.handle(a, split)
    assert.equal(a.hand.top(1), 4)
    assert.equal(a.hand.top(0), 13)
    r.handle(a, move)
    assert.equal(a.hand.top(0), null)
  }
  assert.equal(a.highlights.stacks, 1)
  assert.equal(a.run, 0)
  assert.equal(a.hand.roundPoints, -2)
  r.handle(a, { ...move, card: 7, src: 5, dst: 0 })
  assert.equal(r.winner, a.id)
  assert.equal(r.result!.highlights[a.id].stacks, 1)
})

test('lobby greetings are human-only, throttled per sender and separate from results', () => {
  const { a, b, r, time } = game()
  r.addBot()
  a.events.length = b.events.length = 0
  const greet = { op: 'five', round: 0, id: a.id }
  r.handle(b, { ...greet, id: r.players[2].id })
  r.handle(b, { ...greet, round: 1 })
  r.handle(b, greet)
  r.handle(b, greet)
  assert.deepEqual(a.events, [{ five: [b.id, a.id], round: 0 }])
  r.handle(a, { ...greet, id: b.id })
  time.t += 4
  r.handle(b, greet)
  assert.equal(a.events.length, 3)
  assert.deepEqual(b.events, a.events)
  assert.equal(r.fives.size, 0)
  r.begin()
  a.events.length = 0
  r.handle(b, { ...greet, round: r.round })
  assert.equal(a.events.length, 0)
})
