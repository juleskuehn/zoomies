import { test } from 'node:test'
import assert from 'node:assert/strict'
import { today, restoreProgress, nextPair, standing, goals, finishRound, emptyProgress, type Round } from '../shared/progress.js'

const deal: Round = { id: '1', cards: 13, score: 7, first: false, bestRun: 2, openings: 1, tens: 1, fetch: 5 }

test('XP counts cards, positive score and first out, never takes points away', () => {
  const p = emptyProgress()
  const first = finishRound(p, { ...deal, score: -5 }, 0)
  assert.equal(first.xp, 13)
  assert.deepEqual(first.records, ['Best streak: 2'])
  const next = finishRound(p, { ...deal, id: '2', first: true }, 1)
  assert.equal(next.xp, 25)
  assert.deepEqual(next.records, ['Best score: 7'])
  assert.equal(p.firsts, 1)
  assert.equal(p.bestRun, 2)
  assert.equal(p.bestScore, 7)
  assert.equal(p.rounds, 2)
})

test('all nine friends host a quest every three days', () => {
  const p = emptyProgress()
  const hosts = [8, 9, 10].flatMap(day => goals(p, day).map(q => q.host))
  assert.deepEqual(hosts.sort(), ['Daisy', 'Helen', 'Howie', 'Kylo', 'Maddox', 'Nora', 'Otis', 'Penny', 'Zepple'])
})

test('daily tricks accumulate, require real single-round streaks, pay once and reset at local midnight', () => {
  const p = emptyProgress()
  finishRound(p, deal, 0)
  const second = finishRound(p, { ...deal, id: '2' }, 0)
  assert.deepEqual(second.completed, ['Play 25 cards in the center'])
  assert.deepEqual(p.counts, [25, 2, 0])
  assert(second.levelUp)
  const third = finishRound(p, { ...deal, id: '3', first: true, bestRun: 3 }, 0)
  assert.equal(third.xp, 55)
  assert.equal(third.completed.length, 2)
  assert.deepEqual(goals(p, 1).map((g) => g.count), [0, 0, 0])
  assert.deepEqual(finishRound(p, deal, 1), p.recent[2])
  assert.equal(p.day, 0)
  assert.equal(p.rounds, 3)
  assert.equal(today(new Date(2026, 11, 31, 23, 59)) + 1, today(new Date(2027, 0, 1)))
})

test('a negative score does not set negative progress, card targets cannot leak across rounds', () => {
  const p = emptyProgress()
  finishRound(p, { ...deal, score: -5 }, 3)
  assert.equal(p.counts[1], 0)
  for (let i = 2; i < 54; i++) finishRound(p, { ...deal, id: String(i) }, 6)
  assert.deepEqual(p.counts, [25, 13, 0])
  assert.equal(p.recent.length, 32)
  assert.equal(standing(p.xp).level, 6)
  assert.equal(standing(p.xp).percent, 100)
})

test('medals require first out in a dedicated race, not a high score or an ordinary solo win', () => {
  const p = emptyProgress()
  finishRound(p, { ...deal, first: true }, 0)
  finishRound(p, { ...deal, id: '2', rival: 0, score: 35 }, 0)
  assert.deepEqual(p.medals, [])
  assert(finishRound(p, { ...deal, id: '3', first: true, rival: 0 }, 0).medal)
  assert(!finishRound(p, { ...deal, id: '4', first: true, rival: 0 }, 0).medal)
  assert.deepEqual(p.medals, [0])
})

test('each result retains its own daily quest gains across a replay and midnight', () => {
  const p = emptyProgress()
  const first = finishRound(p, deal, 0)
  const next = finishRound(p, { ...deal, id: '2', first: true }, 0)
  assert.deepEqual(first.before, [0, 0, 0])
  assert.deepEqual(first.after, [13, 2, 0])
  assert.deepEqual(next.before, first.after)
  assert.deepEqual(next.after, [25, 2, 1])
  const morning = finishRound(p, { ...deal, id: '3' }, 1)
  assert.deepEqual(morning.before, [0, 0, 0])
  assert.deepEqual(finishRound(p, deal, 1), first)
  assert.equal(p.rounds, 3)
})

test('permanent skill patches grow after level six, survive midnight and never award XP twice', () => {
  const p = { ...emptyProgress(), bestScore: 22, xp: 850 }
  const first = finishRound(p, { ...deal, stacks: 3, bestRun: 5 }, 0)
  assert.deepEqual(first.patches, ['Bronze Stacker', 'Bronze Rocket'])
  assert.equal(p.xp, 850 + first.xp)
  assert.equal(finishRound(p, deal, 1), first)
  assert.equal(p.stacks, 3)
  const next = finishRound(p, { ...deal, id: 'new', stacks: 3, score: 30 }, 1)
  assert.deepEqual(next.patches, ['Gold Top dog'])
  assert.equal(p.stacks, 6)
  assert.equal(p.tens, 2)
  assert.equal(p.openings, 2)
})

test('pair bests and wins persist independently with no wait, bonus XP or duel medals', () => {
  const p = emptyProgress()
  const first = finishRound(p, { ...deal, pair: 0, score: -3 }, 0)
  assert.equal(first.xp, finishRound(emptyProgress(), { ...deal, score: -3 }, 0).xp)
  assert.deepEqual(p.pairResults[0], { best: -3, won: false })
  assert.equal(nextPair(p, 0), 1)
  finishRound(p, { ...deal, pair: 1, id: '2', first: true }, 0)
  finishRound(p, { ...deal, pair: 0, id: '3', first: true }, 0)
  assert.equal(nextPair(p), 2)
  assert.equal(nextPair(p, 0), 2)
  finishRound(p, { ...deal, pair: 0, id: '4', score: 10 }, 90)
  assert.deepEqual(p.pairResults[0], { best: 10, won: true })
  assert.deepEqual(p.pairResults[1], { best: 7, won: true })
  assert.deepEqual(p.medals, [])
})

test('all 15 pairs can be beaten in one day, then replayed', () => {
  const p = emptyProgress()
  for (let i = 0; i < 15; i++) {
    assert.equal(nextPair(p), i)
    const item = finishRound(p, { ...deal, id: String(i), pair: i, first: true }, 0)
    if (i === 14) assert.equal(item.records[0], 'You beat every pair!')
  }
  assert.equal(nextPair(p, 14), 0)
  assert.equal(nextPair(p, 0), 1)
})

test('old weekly best carries over to the correct pair without replacing newer results', () => {
  const weekly = { week: 3011, best: 15, won: true } // Penny and Daisy
  const p = restoreProgress({ xp: 70, weekly })
  assert.equal(p.xp, 70)
  assert.deepEqual(p.pairResults[0], { best: 15, won: true })
  assert.equal(nextPair(p), 1)
  finishRound(p, { ...deal, pair: 0, score: 20 }, 5)
  assert.equal(restoreProgress({ ...p, weekly }).pairResults[0].best, 20)
})

test('Monty best score and first-out win persist separately from medals and pair records', () => {
  const p = emptyProgress()
  const first = { ...deal, monty: true }
  finishRound(p, first, 0)
  assert.deepEqual(p.montyResult, { best: 7, won: false })
  const win = { ...first, id: 'win', score: 3, first: true }
  const item = finishRound(p, win, 0)
  assert.equal(item.records[0], 'You beat all three Monties!')
  finishRound(p, win, 0)
  finishRound(p, { ...first, id: 'retry', score: 9 }, 0)
  assert.deepEqual(restoreProgress(p).montyResult, { best: 9, won: true })
  assert.equal(p.rounds, 3)
  assert.deepEqual(p.medals, [])
  assert.deepEqual(p.pairResults, {})
})
