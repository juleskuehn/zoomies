import type { dogs } from './dogs.js'
import { legacyPair, pairs } from './rivals.js'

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
  pair?: number
  monty?: boolean
  bestRun: number
  openings: number
  tens: number
  fetch: number
  stacks?: number
}

// A calendar day, not a 24-hour timer. DST and the user's UTC offset don't move midnight.
export const today = (date = new Date()) =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
export const trickXP = 15
const tricks = [
  [
    { key: 'cards', text: 'Play 25 cards in the center', goal: 25 },
    { key: 'openings', text: 'Start 4 center piles', goal: 4 },
    { key: 'fetch', text: 'Play 8 Fetch cards in the center', goal: 8 },
  ],
  [
    { key: 'bestRun', text: 'Get a 3-card streak', goal: 3 },
    { key: 'score', text: 'Score 10 points in one round', goal: 10 },
    { key: 'cards', text: 'Play 15 cards in one round', goal: 15 },
  ],
  [
    { key: 'first', text: 'Empty your Dogpile first', goal: 1 },
    { key: 'tens', text: 'Play two 10s', goal: 2 },
  ],
] as const
// Rotate the nine friends independently of the eight goals and saved counts.
const questHosts = [
  ['Helen', 'Kylo', 'Otis'],
  ['Penny', 'Maddox', 'Nora'],
  ['Daisy', 'Howie', 'Zepple'],
] as const satisfies readonly (readonly (keyof typeof dogs)[])[]

export function daily(day: number) {
  const hosts = questHosts[day % questHosts.length]
  const goals = [tricks[0][day % 3], tricks[1][Math.floor(day / 3) % 3], tricks[2][day % 2]]
  return goals.map((goal, i) => ({ ...goal, host: hosts[i] }))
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
  patches?: string[]
}
export type Progress = {
  xp: number
  rounds: number
  firsts: number
  stacks: number
  tens: number
  openings: number
  medals: number[]
  pairResults: Record<number, { best: number; won: boolean }>
  montyResult?: { best: number; won: boolean }
  bestRun: number
  bestScore: number | null
  day: number
  counts: number[]
  recent: Receipt[]
}
export function emptyProgress(): Progress {
  return { xp: 0, rounds: 0, firsts: 0, stacks: 0, tens: 0, openings: 0, medals: [], pairResults: {}, bestRun: 0, bestScore: null, day: -1, counts: [], recent: [] }
}
export function restoreProgress(saved: Partial<Progress> & { weekly?: { week: number; best: number; won: boolean } }) {
  const { weekly, ...rest } = saved
  const p = { ...emptyProgress(), ...rest }
  if (weekly) p.pairResults[legacyPair(weekly.week)] ??= { best: weekly.best, won: weekly.won }
  return p
}

// Skip pairs already beaten, but always offer a different race, even
// after a clean sweep or when the only remaining pair is the current one.
export function nextPair(p: Progress, current = -1) {
  const next = (current + 1) % pairs.length
  for (let i = 0; i < pairs.length; i++) {
    const index = (next + i) % pairs.length
    if (index !== current && !p.pairResults[index]?.won) return index
  }
  return next
}

export function goals(p: Progress, day: number) {
  return daily(day).map((goal, i) => ({ ...goal, count: p.day === day ? p.counts[i] : 0 }))
}

// Each patch has three permanent tiers. Existing bests/firsts count immediately;
// new lifetime totals begin with the first round that records them.
export const tiers = ['Bronze', 'Silver', 'Gold']
const skills = [
  { key: 'stacks', name: 'Stacker', icon: 'stack', goals: [3, 30, 100], text: 'Empty one Stack onto another or put a Dogpile card on a Stack.' },
  { key: 'bestRun', name: 'Rocket', icon: 'bolt', goals: [4, 7, 10], text: 'Play cards quickly in the center.' },
  { key: 'tens', name: 'Closer', icon: 'lock', goals: [5, 25, 75], text: 'Play 10s in the center.' },
  { key: 'openings', name: 'Starter', icon: 'plus', goals: [10, 50, 150], text: 'Start piles with 1s.' },
  { key: 'bestScore', name: 'Top dog', icon: 'bone', goals: [15, 22, 30], text: 'Score points in one round.' },
  { key: 'firsts', name: 'Sprinter', icon: 'crown', goals: [3, 15, 50], text: 'Empty your Dogpile first.' },
] as const
export function patches(p: Progress) {
  return skills.map(skill => {
    const count = Math.max(0, p[skill.key] ?? 0)
    const tier = skill.goals.filter(target => target <= count).length
    return { ...skill, count, tier, target: skill.goals[tier] }
  })
}

// Called only at the finish line. A result may be delivered repeatedly (Ready,
// reconnect, reload). Retain a bounded set of receipts, not names or hands.
export function finishRound(p: Progress, round: Round, day: number) {
  const existing = p.recent.find((item) => item.id === round.id)
  if (existing) return existing
  const previous = patches(p)
  p.stacks = (p.stacks ?? 0) + (round.stacks ?? 0)
  p.tens = (p.tens ?? 0) + round.tens
  p.openings = (p.openings ?? 0) + round.openings
  const records = [], completed: string[] = []
  if (round.bestRun > p.bestRun && round.bestRun >= 2) records.push(`Best streak: ${round.bestRun}`)
  if (p.bestScore !== null && round.score > p.bestScore) records.push(`Best score: ${round.score}`)
  p.bestScore = Math.max(p.bestScore ?? round.score, round.score)
  p.bestRun = Math.max(p.bestRun, round.bestRun)
  if (round.monty) {
    const old = p.montyResult
    const best = Math.max(old?.best ?? round.score, round.score)
    p.montyResult = { best, won: round.first || !!old?.won }
    if (round.first && !old?.won) records.unshift('You beat all three Monties!')
    else if (old && best > old.best) records.unshift(`Best against the Monties: ${best}`)
  } else if (round.pair != null) {
    const old = p.pairResults[round.pair]
    const won = round.first || !!old?.won
    const best = Math.max(old?.best ?? round.score, round.score)
    p.pairResults[round.pair] = { best, won }
    if (round.first && !old?.won) {
      const count = Object.values(p.pairResults).filter(result => result.won).length
      records.unshift(count === pairs.length ? 'You beat every pair!' : `Pairs beaten: ${count}/${pairs.length}`)
    } else if (old && best > old.best) records.unshift(`Best against this pair: ${best}`)
  }
  const medal = round.pair == null && round.first && round.rival != null && !p.medals.includes(round.rival)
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
  const earned = patches(p).filter((s, i) => s.tier > previous[i].tier)
    .map(s => `${tiers[s.tier - 1]} ${s.name}`)
  const receipt = {
    patches: earned,
    id: round.id, xp, total: p.xp, records, completed, levelUp, medal,
    day, before, after: p.counts,
  }
  p.recent = [receipt, ...p.recent.slice(0, 31)]
  return receipt
}
