// Local, non-competitive progress. No XP ever enters a Room or affects a deal.
export const ranks = [
  { title: 'New pup', xp: 0 },
  { title: 'Ball chaser', xp: 50 },
  { title: 'Trail scout', xp: 130 },
  { title: 'Pace setter', xp: 260 },
  { title: 'Pack leader', xp: 450 },
  { title: 'Park legend', xp: 700 },
]
export function standing(xp: number) {
  const index = ranks.filter((r) => r.xp <= xp).length - 1
  const current = ranks[index], next = ranks[index + 1]
  const percent = next ? (xp - current.xp) / (next.xp - current.xp) * 100 : 100
  return { ...current, level: index + 1, next, percent }
}

export type Round = {
  id: string
  cards: number
  score: number
  first: boolean
  rival?: number
  bestRun: number
  openings: number
  tens: number
  fetch: number
}

// A calendar day, not a 24-hour timer. DST and the user's UTC offset don't move midnight.
export const today = (date = new Date()) =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
export const trickXP = 15
const tricks = [
  [
    { key: 'cards', text: 'Play 25 center cards', goal: 25, icon: 'paw' },
    { key: 'openings', text: 'Start 4 piles', goal: 4, icon: 'plus' },
    { key: 'fetch', text: 'Play 8 Fetch cards to center', goal: 8, icon: 'turn' },
  ],
  [
    { key: 'bestRun', text: 'Hit a 3-card streak', goal: 3, icon: 'bolt' },
    { key: 'score', text: 'Score 10 in one round', goal: 10, icon: 'bone' },
    { key: 'cards', text: 'Play 15 in one round', goal: 15, icon: 'bolt' },
  ],
  [
    { key: 'first', text: 'Empty your Dogpile first', goal: 1, icon: 'crown' },
    { key: 'tens', text: 'Close 2 piles with 10s', goal: 2, icon: 'lock' },
  ],
] as const
export function daily(day: number) {
  return [tricks[0][day % 3], tricks[1][Math.floor(day / 3) % 3], tricks[2][day % 2]]
}

type Receipt = {
  id: string
  xp: number
  total: number
  levelUp: boolean
  medal: boolean
  day: number
  before: number[]
  after: number[]
  records: string[]
  completed: string[]
}
export type Progress = {
  xp: number
  rounds: number
  firsts: number
  medals: number[]
  bestRun: number
  bestScore: number | null
  day: number
  counts: number[]
  recent: Receipt[]
}
export function emptyProgress(): Progress {
  return { xp: 0, rounds: 0, firsts: 0, medals: [], bestRun: 0, bestScore: null, day: -1, counts: [], recent: [] }
}
export function goals(p: Progress, day: number) {
  return daily(day).map((goal, i) => ({ ...goal, count: p.day === day ? p.counts[i] : 0 }))
}

// Called only at the finish line. A result may be delivered repeatedly (Ready,
// reconnect, reload). Retain a bounded set of receipts, not names or hands.
export function finishRound(p: Progress, round: Round, day: number) {
  const existing = p.recent.find((item) => item.id === round.id)
  if (existing) return existing
  const records = [], completed: string[] = []
  if (round.bestRun > p.bestRun && round.bestRun >= 2) records.push(`Best streak: ${round.bestRun}`)
  if (p.bestScore !== null && round.score > p.bestScore) records.push(`Best score: ${round.score}`)
  p.bestScore = Math.max(p.bestScore ?? round.score, round.score)
  p.bestRun = Math.max(p.bestRun, round.bestRun)
  const medal = round.first && round.rival != null && !p.medals.includes(round.rival)
  if (medal) p.medals.push(round.rival!)
  p.rounds++
  if (round.first) p.firsts++
  const quests = goals(p, day)
  const before = quests.map(q => q.count)
  p.counts = quests.map(({ key, count, goal, text }, i) => {
    const value = Number(round[key])
    // The middle challenge is a single-round personal target, not a total.
    const next = Math.min(goal, i === 1 ? Math.max(value, count) : count + value)
    if (count < goal && next === goal) completed.push(text)
    return next
  })
  p.day = day
  const xp = round.cards + Math.max(0, round.score) + (round.first ? 5 : 0) + trickXP * completed.length
  const levelUp = standing(p.xp).level < standing(p.xp + xp).level
  p.xp += xp
  const receipt = {
    id: round.id, xp, total: p.xp, records, completed, levelUp, medal,
    day, before, after: p.counts,
  }
  p.recent = [receipt, ...p.recent.slice(0, 31)]
  return receipt
}
