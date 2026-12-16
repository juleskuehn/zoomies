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
  week?: number
  bestRun: number
  openings: number
  tens: number
  fetch: number
  stacks?: number
}

// A calendar day, not a 24-hour timer. DST and the user's UTC offset don't move midnight.
export const today = (date = new Date()) =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
// Monday local midnight. Day zero was a Thursday.
export const weekFor = (day: number) => Math.floor((day + 3) / 7)
export const trickXP = 15
const tricks = [
  [
    { key: 'cards', text: 'Play 25 cards in the center', goal: 25, icon: 'paw' },
    { key: 'openings', text: 'Start 4 center piles', goal: 4, icon: 'plus' },
    { key: 'fetch', text: 'Play 8 Fetch cards in the center', goal: 8, icon: 'turn' },
  ],
  [
    { key: 'bestRun', text: 'Get a 3-card streak', goal: 3, icon: 'bolt' },
    { key: 'score', text: 'Score 10 points in one round', goal: 10, icon: 'bone' },
    { key: 'cards', text: 'Play 15 cards in one round', goal: 15, icon: 'bolt' },
  ],
  [
    { key: 'first', text: 'Empty your Dogpile first', goal: 1, icon: 'crown' },
    { key: 'tens', text: 'Play two 10s', goal: 2, icon: 'lock' },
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
  weekly?: { week: number; best: number; won: boolean }
  bestRun: number
  bestScore: number | null
  day: number
  counts: number[]
  recent: Receipt[]
}
export function emptyProgress(): Progress {
  return { xp: 0, rounds: 0, firsts: 0, stacks: 0, tens: 0, openings: 0, medals: [], bestRun: 0, bestScore: null, day: -1, counts: [], recent: [] }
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
  // A race resumed next week still earns regular XP but cannot set a
  // record against a different pair. Keep first out separate from score.
  if (round.week === weekFor(day)) {
    const old = p.weekly?.week === round.week ? p.weekly : undefined
    const won = round.first || !!old?.won
    const best = Math.max(old?.best ?? round.score, round.score)
    p.weekly = { week: round.week, best, won }
    if (round.first && !old?.won) records.unshift('Weekly Double won!')
    else if (old && best > old.best) records.unshift(`Weekly best: ${best}`)
  }
  const medal = round.week == null && round.first && round.rival != null && !p.medals.includes(round.rival)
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
