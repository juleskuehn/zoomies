import { portraits } from './dogs.js'
import { rivals, pace, priority, pairs, monties, type Race } from './rivals.js'
import { Hand, DUEL_STACKS, STACKS, emptyLanes, isDestination, isSource, nearestFree, rank, targets } from './engine.js'

// All deadlines use monotonic seconds. Feedback never delays an accepted drop.
// Keep the original numeric IDs in settings, snapshots and room commands.
export const RELAXED = 3
const LEVELS = [
  { reaction: 1.8, low: 3, high: 5, randomMove: 0.55 },
  { reaction: 1, low: 1.8, high: 3, randomMove: 0.18 },
  { reaction: 0.5, low: 0.9, high: 1.6, randomMove: 0.03 },
  { reaction: 3, low: 4, high: 8, randomMove: 0.55 },
]
// Solo only. Keep Easy's contested reaction time, but shorten idle gaps.
const SOLO_EASY = { ...LEVELS[0], low: 2.65, high: 3.85 }
const MEDIUM = 1
const RAMP_SECONDS = 7
export const roundOptions = [1, 3, 5] as const
type RoundCount = (typeof roundOptions)[number]
const validRounds = (n: unknown): n is RoundCount => roundOptions.some((count) => n === count)
export const STALL_SECONDS = 30
const SHUFFLE_SECONDS = 2
const MIN_DRAG = 0.08,
  MISS_WINDOW = 1.25,
  BOT_REACH = 0.35
export const TICK_MS = 80
export const RUN_MS = 1650
export const now = () => performance.now() / 1000
export const inRange = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
export type Command = Record<string, unknown>
const humanNames = [
  'Biscuit', 'Pickles', 'Tater Tot', 'Pudding', 'Waffles', 'Oatmeal', 'Nacho', 'Clover',
  'Pepper', 'Crumpet', 'Cheddar', 'Sprout', 'Noodle', 'Pebbles', 'Pancake', 'Jellybean',
]
export function suggestName(players: Player[] = []) {
  const free = humanNames.filter((name) => !players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
  return free[Math.floor(Math.random() * free.length)]
}
export function profile(msg: Command) {
  const name = typeof msg.name === 'string' ? [...msg.name.trim()].slice(0, 12).join('') : ''
  return { name: name || suggestName(), avatar: inRange(msg.avatar, 0, portraits.length - 1) ? msg.avatar : 0 }
}

type Reach = { src: number; card: number; started: number; dst: number | null }
type Drag = { src: number; card: number } & ({ x: number; y: number } | { dst: number; ms: number })
type MovePlan = { src: number; dst: number; card: number; version: number }
type Plan = 'draw' | MovePlan
type GameEvent =
  | { kind: 'shuffle' }
  | { kind: 'draw'; who: string }
  | { kind: 'move'; who: string; src: number; dst: number; card: number; losers: string[]; run: number }
const newHighlights = () => ({ bestRun: 0, openings: 0, tens: 0, fetch: 0, stacks: 0 })
type Result = {
  id: string
  highlights: Record<string, ReturnType<typeof newHighlights>>
  high: number
  photo: boolean
  podium?: (ReturnType<Player['seat']> & { crowns: number; bones: number; stats: Player['stats'] })[]
}
export type Update =
  | { room: ReturnType<Room['view']>; hand: ReturnType<Hand['view']> | null; event: GameEvent | null }
  | { room: null; cancelled?: boolean }
  | { error: string }
  | { invitation: { code: string; host: string; name: string; avatar: number } }
  | { reject: number }
  | { motion: string; drag: Drag | null; round: number }
  | { race: number; round: number }
  | { five: [string, string]; round: number }

const randomId = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
  b.toString(16).padStart(2, '0'),
).join('')

export class Player {
  readonly id = randomId(5)
  highlights = newHighlights()
  stackCredits: number[] = []
  run = 0
  lastPlay = 0
  score = 0
  crowns = 0
  bones = 0
  stats: { played: number; points: number }[] = []
  ready = false
  nextGreeting = 0
  room: Room | null = null
  hand!: Hand // dealt before entering play
  intent: Reach | null = null
  drag: Drag | null = null
  previewUntil = 0
  plan: Plan | null = null
  due = 0
  receive: ((message: Update) => void) | null = null

  constructor(
    public name: string,
    public avatar: number,
    readonly bot = false,
  ) {}

  get online() {
    return this.bot || this.receive !== null
  }
  send(message: Update) {
    this.receive?.(message)
  }

  resetScores() {
    this.score = this.crowns = this.bones = 0
    this.stats = []
    this.ready = false
  }

  // Count committed center plays only. One clock drives sounds, rival cues and records.
  scored(time: number, src: number, card: number) {
    this.run = (time - this.lastPlay) * 1000 < RUN_MS ? this.run + 1 : 1
    this.lastPlay = time
    const h = this.highlights
    h.bestRun = Math.max(h.bestRun, this.run)
    if (rank(card) === 1) h.openings++
    if (rank(card) === 10) h.tens++
    if (src === this.hand.count + 1) h.fetch++
  }

  seat() {
    const { id, name, avatar, bot, online, score, ready } = this
    return { id, name, avatar, bot, online, score, ready }
  }

  view() {
    // No reserve order, face-down stock or buried discards in a rival's view.
    const h = this.hand
    return {
      ...this.seat(),
      left: h.reserve.length,
      cards: Array.from({ length: h.count + 2 }, (_, i) => h.top(i)),
      wood: h.wood.length,
      played: h.played,
      roundPoints: h.roundPoints,
      aim: this.intent?.dst ?? null,
      drag: this.drag,
    }
  }
}

interface RoomOptions {
  adaptive?: boolean
  code?: string
  public?: boolean
  rounds?: unknown
  level?: unknown
  bots?: number
  changed?: (room: Room) => void
  clock?: () => number
  random?: () => number
}

export class Room {
  // Only the local solo adapter opts in. Never inferred from the number of
  // humans (a hosted game can also be down to one human).
  catchUp?: { flips: number; ramp?: { since: number; last: number } }
  rival?: number
  pair?: number
  monty?: boolean
  readonly code: string
  public: boolean
  players: Player[] = []
  level: number
  phase: 'lobby' | 'play' | 'result' = 'lobby'
  rounds: RoundCount
  round = 0
  winner: string | null = null
  result: Result | null = null
  fives = new Set<string>()
  lanes = emptyLanes()
  private finishes = new Map<string, { winner: Player; when: number }>()
  start = 0
  pausedAt: number | null = null
  shuffling = false
  stall: number | null = null
  private readonly clock: () => number
  private readonly random: () => number
  private readonly changed?: (room: Room) => void

  constructor(
    public owner: Player,
    options: RoomOptions = {},
  ) {
    this.code = options.code ?? ''
    this.public = options.public ?? true
    // Pre-selector clients and their saved championships always played five.
    this.rounds = validRounds(options.rounds) ? options.rounds : 5
    this.level = inRange(options.level, 0, LEVELS.length - 1) ? options.level : 1
    this.clock = options.clock ?? now
    this.random = options.random ?? Math.random
    this.changed = options.changed
    this.add(owner, false)
    if (options.bots) {
      // Quick play never publishes an intermediate lobby or partial roster.
      for (let i = 0; i < options.bots; i++) this.addBot(false)
      this.begin()
    }
  }

  static quick(owner: Player, settings: Command, options: RoomOptions = {}) {
    const bots = inRange(settings.bots, 1, 3) ? settings.bots : 3
    const room = new Room(owner, { ...options, public: false, bots, level: settings.level, rounds: settings.rounds })
    if (options.adaptive && (room.level === RELAXED || room.level === 0)) room.catchUp = { flips: 0 }
    return room
  }

  static challenge(owner: Player, race: Race, options: RoomOptions = {}) {
    const room = new Room(owner, { ...options, public: false, rounds: 1 })
    if (race === 'monty') room.monty = true
    else if (typeof race === 'number') room.rival = race
    else room.pair = race.pair
    const visitors = race === 'monty' ? monties
      : typeof race === 'number' ? [rivals[race]]
      : pairs[race.pair].map(i => rivals[i])
    for (const rival of visitors) {
      room.add(new Player(rival.name, rival.avatar, true), false)
    }
    room.begin()
    return room
  }

  get solo() {
    return this.players.filter((p) => !p.bot).length === 1
  }

  pause() {
    if (this.phase !== 'play' || !this.solo || this.pausedAt !== null) return
    this.pausedAt = this.clock()
    for (const p of this.players) {
      p.run = 0
      p.drag = null
      if (!p.bot) p.intent = null
    }
  }

  resume() {
    if (this.pausedAt === null) return
    const elapsed = this.clock() - this.pausedAt
    this.pausedAt = null
    this.start += elapsed
    if (this.stall !== null) this.stall += elapsed
    for (const p of this.players) {
      p.due += elapsed
      if (p.intent) p.intent.started += elapsed
    }
  }

  private pick<T>(items: T[]) {
    return items[Math.floor(this.random() * items.length)]
  }

  private availableDog() {
    // Saved nicknames can still match a character even with a different portrait.
    return this.pick(portraits.filter(({ avatar, name }) => !this.players.some((p) =>
      p.avatar === avatar || p.name.toLowerCase() === name.toLowerCase(),
    )))
  }

  addBot(notify = true) {
    if (this.players.length >= 4) return
    const { name, avatar } = this.availableDog()
    this.add(new Player(name, avatar, true), notify)
  }

  private canJoin(p: Player) {
    if (this.phase === 'lobby' && this.players.length < 4) return true
    p.send({ error: 'This game is full or has already started.' })
    return false
  }

  inviteGuest(p: Player) {
    // A first visit doesn't reserve a seat. Check availability again on Join.
    if (this.canJoin(p)) {
      const name = this.players.some((q) => q.name === p.name) ? suggestName(this.players) : p.name
      p.send({ invitation: { code: this.code, host: this.owner.name, name, avatar: this.availableDog().avatar } })
    }
  }

  add(p: Player, notify = true) {
    if (!this.canJoin(p)) return
    this.players.push(p)
    p.room = this
    p.resetScores()
    if (notify) {
      this.sync()
      this.changed?.(this)
    }
  }

  remove(p: Player) {
    this.players = this.players.filter((q) => q !== p)
    p.room = p.intent = p.drag = null
    p.send({ room: null })
    const humans = this.players.filter((q) => !q.bot)
    if (humans.length) {
      if (p === this.owner) this.owner = humans.find((q) => q.online) ?? humans[0]
      if (this.players.length < 2 && !(this.result && this.round === this.rounds)) this.resetSeries()
      else if (!this.owner.online) this.pause()
      this.sync()
    }
    this.changed?.(this)
  }

  resetSeries() {
    this.phase = 'lobby'
    this.round = 0
    this.pausedAt = this.winner = this.result = null
    for (const p of this.players) p.resetScores()
  }

  view() {
    const { code, level, phase, solo, round, result, lanes, winner } = this
    const clock = this.pausedAt ?? this.clock()
    return {
      code,
      rival: this.rival,
      pair: this.pair,
      monty: this.monty,
      public: this.public,
      owner: this.owner.id,
      level,
      phase,
      solo,
      paused: this.pausedAt !== null,
      round,
      rounds: this.rounds,
      result,
      lanes,
      winner,
      shuffling: this.shuffling && clock < this.start,
      delay: Math.max(0, Math.trunc((this.start - clock) * 1000)),
      players: this.players.map((p) => (phase === 'lobby' ? p.seat() : p.view())),
    }
  }

  sync(event: GameEvent | null = null) {
    const room = this.view()
    for (const p of this.players) {
      if (!p.bot) p.send({ room, hand: this.phase === 'lobby' ? null : p.hand.view(), event })
    }
  }

  private rivalFor(p: Player) {
    // Local races have fixed seats, including on resume: owner, then visitors.
    if (this.monty) return monties[this.players.indexOf(p) - 1]?.style
    return this.pair == null ? this.rival : pairs[this.pair][this.players.indexOf(p) - 1]
  }

  private pace(p: Player) {
    const rival = this.rivalFor(p)
    if (rival != null) return pace(rival, p.hand.reserve.length, p.run)
    return this.catchUp && this.level === 0 ? SOLO_EASY : LEVELS[this.level]
  }

  private updatePace(action: 'flip' | 'play' | 'bot') {
    const state = this.catchUp
    if (!state) return
    const hand = this.owner.hand
    if (action === 'play') state.flips = 0
    if (action === 'flip') state.flips++
    // Check the entire rotation before easing up, even if the player has
    // flipped only three times. An optional Stack still gets two full passes.
    const cycle = hand.fetchCycle
    const sharedOnly = cycle > 0 && state.flips >= 2 * cycle
    const blocked = state.flips >= Math.min(3, cycle) && !hand.reachable(this.lanes, sharedOnly)
    // Shorten a proven deadlock only after a complete pass, never just
    // because the player skipped a Stack or started the speed ramp.
    if (blocked && state.flips >= cycle && this.stall != null &&
        (action === 'bot' || state.flips === cycle || !state.ramp) &&
        this.players.every(p => !p.hand.reachable(this.lanes))) {
      this.stall = Math.min(this.stall, this.clock() + 5)
    }
    if (blocked === !!state.ramp) return
    const t = this.clock()
    if (blocked) {
      // Relative to the deal so pausing and restoring also freeze the ramp.
      state.ramp = { since: t - this.start, last: t - this.start }
      return
    }
    this.catchUp = { flips: 0 }
    for (const bot of this.players) {
      if (!bot.bot) continue
      // Even a second bot due this tick must observe the new opening again.
      bot.intent = bot.drag = bot.plan = null
      bot.due = t + .4 * this.random()
    }
  }

  private easeBotWaits(t: number) {
    const ramp = this.catchUp?.ramp
    if (!ramp) return
    // Run down existing waits a little faster each tick. Don't snap all the
    // bots to a common deadline or shorten an already visible card flight.
    const elapsed = t - this.start
    const progress = Math.min(1, (elapsed - ramp.since) / RAMP_SECONDS)
    const extra = (elapsed - ramp.last) * progress * (this.level === RELAXED ? 1 : .45)
    ramp.last = elapsed
    for (const bot of this.players) {
      if (bot.bot && !bot.drag) bot.due -= extra
    }
  }

  begin() {
    if (this.players.length < 2)
      return this.owner.send({ error: 'Add a bot or invite a friend to start a round.' })
    const away = this.players.find((p) => !p.online)
    if (away)
      return this.owner.send({ error: `Waiting for ${away.name} to reconnect. Try again when they're back.` })
    if (this.round === this.rounds) this.resetSeries()
    this.pausedAt = this.result = this.winner = null
    this.fives.clear()
    this.finishes.clear()
    this.round++
    if (this.catchUp) this.catchUp = { flips: 0 }
    this.phase = 'play'
    this.start = this.clock() + 3
    this.shuffling = false
    this.stall = this.start + STALL_SECONDS
    this.lanes = emptyLanes()
    for (const p of this.players) {
      p.ready = false
      p.highlights = newHighlights()
      p.stackCredits = []
      p.run = 0
      p.hand = Hand.deal(this.random, this.players.length === 2 ? DUEL_STACKS : STACKS)
      p.intent = p.plan = p.drag = null
      p.due = this.start + (0.1 + 0.55 * this.random()) * this.pace(p).reaction
    }
    this.sync()
    this.changed?.(this)
  }

  finish(winner: string | null) {
    this.phase = 'result'
    this.winner = winner
    const high = Math.max(...this.players.map((p) => p.hand.roundPoints))
    for (const p of this.players) {
      p.score += p.hand.roundPoints
      p.stats.push({ played: p.hand.played, points: p.hand.roundPoints })
      if (p.id === winner) p.crowns++
      if (high > 0 && p.hand.roundPoints === high) p.bones++
      p.intent = p.plan = p.drag = null
    }
    this.result = {
      id: randomId(12),
      highlights: Object.fromEntries(this.players.map((p) => [p.id, p.highlights])),
      high,
      photo: !!winner && this.players.some((p) => p.id !== winner && p.hand.reserve.length === 1),
    }
    if (this.rounds > 1 && this.round === this.rounds) {
      // Snapshot the finish line, not who's still online watching it.
      this.result.podium = [...this.players]
        .sort((a, b) => b.score - a.score)
        .map((p) => ({ ...p.seat(), crowns: p.crowns, bones: p.bones, stats: p.stats }))
    }
  }

  draw(p: Player) {
    p.intent = p.drag = null
    p.hand.draw()
    if (p === this.owner) this.updatePace('flip')
    this.sync({ kind: 'draw', who: p.id })
  }

  preview(p: Player, src: number, x?: unknown, y?: unknown) {
    let drag: Drag | null = null
    if (isSource(src, p.hand.count) && inRange(x, 0, 1000) && inRange(y, 0, 1000)) {
      const card = p.hand.top(src)
      if (card != null) drag = { src, card, x, y }
    }
    if (!drag && !p.drag) return
    if (drag) p.previewUntil = this.clock() + 1
    if (
      drag &&
      p.drag &&
      'x' in p.drag &&
      p.drag.src === src &&
      p.drag.card === drag.card &&
      p.drag.x === x &&
      p.drag.y === y
    )
      return
    p.drag = drag
    for (const q of this.players) {
      if (q !== p && !q.bot) q.send({ motion: p.id, drag, round: this.round })
    }
  }

  aim(p: Player, src: number, dst = -1) {
    // Crossing cells must not restart a reach or claim multiple piles.
    const prev = p.intent
    p.intent = null
    const card = isSource(src, p.hand.count) ? p.hand.top(src) : null
    if (card != null && rank(card) > 1) {
      const same = prev && prev.src === src && prev.card === card
      const started = same ? prev.started : this.clock()
      const valid = targets(card, this.lanes, p.hand.count).includes(dst)
      // A delayed hover can arrive after the winning drop.
      if (valid || dst === -1 || same) p.intent = { src, card, started, dst: valid ? dst : null }
    }
    if ((prev?.dst ?? null) !== (p.intent?.dst ?? null)) this.sync()
  }

  private confirmMiss(
    p: Player,
    reach: Reach | null,
    src: number,
    dst: number,
    card: number,
    version: number,
  ) {
    const key = `${dst}:${card}`
    const finish = this.finishes.get(key)
    if (!finish || !reach || reach.src !== src || reach.card !== card) return
    const { winner, when } = finish
    const t = this.clock()
    if (
      winner !== p &&
      winner.room === this &&
      (reach.dst === null || reach.dst === dst) &&
      version === card &&
      p.hand.top(src) === card &&
      reach.started <= when &&
      t - when <= MISS_WINDOW &&
      t - reach.started >= MIN_DRAG &&
      t - reach.started <= 3
    ) {
      this.finishes.delete(key)
      winner.send({ race: dst, round: this.round })
    }
  }

  move(p: Player, src: number, dst: number, card: number, version: number, autoFill = true) {
    const reach = p.intent
    p.intent = p.drag = null
    const clearedStack = isSource(src, p.hand.count) && p.hand.stacks[src]?.length === 1
    // An opening is an allocation, never a contest. Resolve stale cells at commit.
    if (isDestination(dst, p.hand.count) && dst >= p.hand.count && inRange(card, 0, 39) && rank(card) === 1) {
      dst = nearestFree(this.lanes, dst, p.hand.count)
      version = 0
    }
    if (
      !isSource(src, p.hand.count) ||
      !isDestination(dst, p.hand.count) ||
      p.hand.top(src) !== card ||
      (dst >= p.hand.count && this.lanes[dst - p.hand.count] !== version) ||
      !p.hand.move(src, dst, this.lanes, autoFill)
    ) {
      this.confirmMiss(p, reach, src, dst, card, version)
      p.send({ reject: card })
      this.sync()
      return
    }
    const losers: string[] = []
    if (dst >= p.hand.count && rank(card) === 1) {
      // A player can take the spot mid-flight. Redirect the bot in this
      // same update, before anyone sees its 1 covering the new pile.
      const t = this.clock()
      for (const q of this.players) {
        if (q.bot && q.drag && q.plan && q.plan !== 'draw' && q.plan.dst === dst) {
          this.previewBot(q, q.plan, t)
        }
      }
    } else if (dst >= p.hand.count) {
      const t = this.clock()
      for (const q of this.players) {
        if (q.intent?.dst !== dst) continue
        if (q.bot) {
          if (q.due - t <= BOT_REACH) losers.push(q.id)
          q.intent = q.plan = q.drag = null
        } else q.intent.dst = null
      }
      if (!losers.length && !p.bot) this.finishes.set(`${dst}:${card}`, { winner: p, when: t })
    }
    this.stall = this.clock() + STALL_SECONDS
    if (dst >= p.hand.count) p.scored(this.clock(), src, card)
    // A manual split can recreate a singleton. Don't let repeatedly
    // splitting and recombining it earn more Stacker credit.
    else if (p.hand.stacks[dst].length > 1 && (src === p.hand.count || clearedStack) &&
      !p.stackCredits.includes(card)) {
      p.stackCredits.push(card)
      p.highlights.stacks = (p.highlights.stacks ?? 0) + 1
    }
    if (!p.hand.reserve.length) this.finish(p.id)
    else this.updatePace(p === this.owner ? 'play' : 'bot')
    this.sync({ kind: 'move', who: p.id, card, src, dst, losers, run: dst >= p.hand.count ? p.run : 0 })
  }

  private previewBot(p: Player, plan: MovePlan, t: number) {
    const { src, card } = plan
    if (rank(card) === 1) {
      // The spot chosen at planning time may no longer be empty. Steer
      // around other bots' flights too, without reserving any real lanes.
      const lanes = this.lanes.slice()
      for (const q of this.players) {
        if (q !== p && q.drag && 'dst' in q.drag) lanes[q.drag.dst - p.hand.count] = 1
      }
      const dst = nearestFree(lanes, plan.dst, p.hand.count)
      if (dst < 0) {
        p.drag = null
        return
      }
      plan.dst = dst
    }
    p.drag = { src, dst: plan.dst, card, ms: Math.max(0, Math.round((p.due - t) * 1000)) }
  }

  botStep(p: Player) {
    // Observe, wait, execute that exact plan. No retargeting on the execution tick.
    const { reaction, randomMove } = this.pace(p)
    if (p.plan) {
      const plan = p.plan
      p.plan = null
      if (plan === 'draw') this.draw(p)
      else this.move(p, plan.src, plan.dst, plan.card, plan.version)
      // A private flip is not a contested play. Look at the next card
      // promptly, then apply the full reaction time if there is a move.
      if (this.catchUp && plan === 'draw') {
        p.due = this.clock() + .12 + this.random() * .18
        return
      }
      const next = this.pace(p)
      p.due = this.clock() + next.low + this.random() * (next.high - next.low) - next.reaction
      return
    }
    const moves = [...p.hand.options(this.lanes)]
    p.due = this.clock() + reaction
    if (!moves.length) {
      p.plan = 'draw'
      if (this.catchUp) {
        const delay = this.level === RELAXED ? 1.4 : .85
        p.due = this.clock() + delay
      } else if (this.level === MEDIUM && this.rivalFor(p) == null) {
        // Give each Fetch top a little more time on screen, not contested plays.
        p.due += .2
      }
      return
    }
    const rival = this.rivalFor(p)
    const preferred = rival == null ? null : priority(rival, p.hand, moves)
    let [src, dst] = preferred ?? (this.random() < randomMove ? this.pick(moves) : moves[0])
    const card = p.hand.top(src)!
    if (dst >= p.hand.count && rank(card) === 1) dst = this.pick(targets(card, this.lanes, p.hand.count))
    p.plan = { src, dst, card, version: dst >= p.hand.count ? this.lanes[dst - p.hand.count] : -1 }
    if (dst >= p.hand.count) this.aim(p, src, dst)
  }

  tick() {
    const t = this.clock()
    if (this.phase !== 'play' || this.pausedAt !== null || t < this.start) return
    this.easeBotWaits(t)
    for (const p of this.players) {
      if (!p.bot) {
        // Release may never arrive. A hovering 1 has no race intent, so it
        // needs its own timeout. Hide only the preview, not the actual move.
        if (p.drag && t >= p.previewUntil) this.preview(p, -1)
        if (p.intent && t - p.intent.started > 3) {
          p.intent = null
          this.sync()
        }
        continue
      }
      const remaining = p.due - t
      if (
        p.plan &&
        p.plan !== 'draw' &&
        p.plan.dst >= p.hand.count &&
        !p.drag &&
        remaining > 0 &&
        remaining <= BOT_REACH
      ) {
        this.previewBot(p, p.plan, t)
        this.sync()
      }
      if (remaining < 0) {
        this.botStep(p)
        if (this.phase !== 'play') return
      }
    }
    if (this.stall !== null && t >= this.stall) this.recover(t)
  }

  private recover(t: number) {
    let playable = false
    let hasFetch = false
    for (const { hand } of this.players) {
      if (hand.wood.length + hand.discard.length > 1) hasFetch = true
      if (hand.shuffleFetch(this.lanes, this.random)) playable = true
    }
    // Even arbitrary Fetch order cannot free a 1 buried in a Dogpile.
    if (!playable) {
      this.finish(null)
      this.sync()
      return
    }
    if (!hasFetch) {
      this.stall = t + STALL_SECONDS
      return
    }
    // Reuse the authoritative start gate so bots, clients and reconnecting
    // players all wait together. Cancel plans based on old Fetch tops.
    this.start = t + SHUFFLE_SECONDS
    this.shuffling = true
    if (this.catchUp) this.catchUp = { flips: 0 }
    this.stall = this.start + STALL_SECONDS
    this.finishes.clear()
    for (const p of this.players) {
      p.plan = p.intent = p.drag = null
      p.run = 0
      p.due = this.start + .1 + this.random() * .55 * this.pace(p).reaction
    }
    this.sync({ kind: 'shuffle' })
  }

  private play(p: Player, msg: Command) {
    const { op, round, src = -1, dst = -1, card = -1, version = -1 } = msg
    if (op === 'pause' || op === 'resume') {
      if (round === this.round && this.solo && this.owner === p) {
        if (op === 'pause') this.pause()
        else this.resume()
        this.sync()
      }
      return
    }
    if (round !== this.round || this.pausedAt !== null || this.clock() < this.start) {
      if (op === 'draw' || op === 'move') p.send({ reject: -1 })
      return
    }
    const integer = (v: unknown): v is number => Number.isInteger(v)
    if (!integer(src) || !integer(dst) || !integer(card) || !integer(version)) return
    if (op === 'aim') {
      this.preview(p, src, msg.x, msg.y)
      this.aim(p, src, dst)
    } else if (op === 'miss') {
      this.preview(p, -1)
      this.confirmMiss(p, p.intent, src, dst, card, version)
      this.aim(p, -1)
    } else if (op === 'draw') this.draw(p)
    else if (op === 'move') this.move(p, src, dst, card, version, msg.autoFill !== false)
  }

  handle(p: Player, msg: Command) {
    if (p.room !== this) return
    const { op, round, id, level } = msg
    if (op === 'leave') return this.remove(p)
    if (this.phase === 'play') return this.play(p, msg)
    if (op === 'five' && round === this.round) {
      const target = this.players.find((q) => q.id === id)
      if (!target?.online || target === p) return
      if (this.phase === 'lobby') {
        const now = this.clock()
        if (target.bot || now < p.nextGreeting) return
        p.nextGreeting = now + 4
      } else {
        const key = `${p.id}:${target.id}`
        if (this.fives.has(key)) return
        this.fives.add(key)
      }
      for (const q of this.players) q.send({ five: [p.id, target.id], round })
      return
    }
    if (this.owner !== p) {
      if (op === 'start') return p.send({ error: 'Only the host can start the next round.' })
      if (op === 'ready' && this.phase === 'result' && round === this.round && !p.ready) {
        p.ready = true
        this.sync()
      }
      return
    }
    if (op === 'start') this.begin()
    else if (op === 'lobby') {
      this.resetSeries()
      this.sync()
      this.changed?.(this)
    } else if (this.phase === 'lobby') {
      if (op === 'cancelGame') {
        // Explicit host cancellation only. Disconnects still allow reconnection.
        for (const q of this.players.splice(0)) {
          q.room = null
          q.send({ room: null, cancelled: q !== p })
        }
        this.changed?.(this)
      } else if (op === 'bot' && this.players.length < 4) this.addBot()
      else if (op === 'remove') {
        const bot = this.players.find((q) => q.bot && q.id === id)
        if (bot) this.remove(bot)
      } else if (op === 'level' && inRange(level, 0, LEVELS.length - 1)) {
        this.level = level
        this.sync()
      } else if (op === 'rounds' && validRounds(msg.rounds)) {
        this.rounds = msg.rounds
        this.sync()
      } else if (op === 'privacy') {
        this.public = !this.public
        this.sync()
        this.changed?.(this)
      }
    }
  }
}
