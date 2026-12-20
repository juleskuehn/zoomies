import { legacyPair, type Race } from './rivals.js'
// Browser adapter. No network, separate rules or simulated socket: use the same
// commands and isolated snapshots as a player in a server-owned room.
import { Hand } from './engine.js'
import { Player, Room, STALL_SECONDS, TICK_MS, now, profile, type Command, type Update } from './game.js'

const key = 'zoomies.quick.v1'

// Only this tab's Quick play can be resumed. Never persist a multiplayer hand.
function snapshot(room: Room) {
  const { phase, level, round, winner, result, lanes, start, stall } = room
  return {
    phase,
    catchUp: room.catchUp,
    rival: room.rival,
    pair: room.pair,
    monty: room.monty,
    level,
    round,
    rounds: room.rounds,
    winner,
    result,
    lanes,
    start,
    stall,
    shuffling: room.shuffling,
    pausedAt: room.pausedAt ?? now(),
    fives: [...room.fives],
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      bot: p.bot,
      score: p.score,
      crowns: p.crowns,
      bones: p.bones,
      stats: p.stats,
      highlights: p.highlights,
      stackCredits: p.stackCredits,
      hand: p.hand,
      plan: p.plan,
      due: p.due,
      intent: p.bot ? p.intent : null,
    })),
  }
}

function restore(data: ReturnType<typeof snapshot> & { week?: number }) {
  const { players, fives, pausedAt, week, ...state } = data
  if (week != null) state.pair = legacyPair(week)
  const owner = new Player(players[0].name, players[0].avatar)
  const room = new Room(owner, { public: false })
  for (const { hand, ...seat } of players) {
    const p = seat.bot ? new Player(seat.name, seat.avatar, true) : owner
    if (seat.bot) room.add(p, false)
    // Restore after seating: joining resets the championship score.
    Object.assign(p, seat)
    if (hand) p.hand = new Hand(hand.reserve, hand.stacks, hand.wood, hand.discard, hand.played)
  }
  Object.assign(room, state, { fives: new Set(fives) })
  // Older snapshots stored a seven-second cut deadline, not a shuffle.
  if (data.shuffling == null) room.stall = Math.max(pausedAt, room.start) + STALL_SECONDS
  // Resume shifts all deadlines from the old page's clock to this page's clock.
  if (room.phase === 'play') room.pausedAt = pausedAt
  return room
}

export class LocalGame {
  private timer?: ReturnType<typeof setInterval>
  private constructor(private room: Room) {}

  static create(user: Command, settings: Command) {
    const { name, avatar } = profile(user)
    const owner = new Player(name, avatar)
    owner.receive = () => {} // seated before the first deal
    return new LocalGame(Room.quick(owner, settings, { adaptive: true }))
  }

  static challenge(user: Command, race: Race) {
    const { name, avatar } = profile(user)
    const owner = new Player(name, avatar)
    owner.receive = () => {}
    return new LocalGame(Room.challenge(owner, race))
  }

  static load() {
    const saved = sessionStorage.getItem(key)
    if (!saved) return null
    try {
      return new LocalGame(restore(JSON.parse(saved)))
    } catch {
      sessionStorage.removeItem(key)
      return null
    }
  }

  start(receive: (message: Update) => void) {
    const { room } = this
    room.owner.receive = (message) => {
      // Finish the current input handler before repainting or replacing the board.
      const copy = structuredClone(message)
      queueMicrotask(() => {
        if ('room' in copy) {
          if (copy.room?.phase === 'play' && !copy.room.paused) {
            this.timer ??= setInterval(() => room.tick(), TICK_MS)
          } else {
            clearInterval(this.timer)
            this.timer = undefined
          }
          try {
            if (copy.room) sessionStorage.setItem(key, JSON.stringify(snapshot(room)))
            else sessionStorage.removeItem(key)
          } catch {
            /* storage limits must not interrupt a game */
          }
        }
        receive(copy)
      })
    }
    room.sync()
    return room.owner.id
  }

  send(message: Command) {
    this.room.handle(this.room.owner, message)
  }
}
