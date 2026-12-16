import { Hand, rank, STACKS, RESERVE, DISCARD } from './shared/engine.js'
import { Player, Room, RELAXED, TICK_MS } from './shared/game.js'
import { Board } from './board.js'
import { button, cardName, sound } from './ui.js'
import { coach } from './practice.js'

// A short, fair pack per seat. Keep the opening teachable, then let the
// ordinary Room, bot plans and any legal tap or drag decide how it plays out.
function shortHand(reserve, stacks, fetch = []) {
  const placed = new Set([...reserve, ...stacks, ...fetch])
  const shuffled = Hand.deal()
  const rest = [...shuffled.reserve, ...shuffled.stacks.flat(), ...shuffled.wood].filter(c => !placed.has(c))
  return new Hand(reserve, stacks.map(c => [c]), [...fetch, ...rest])
}

function suggest(hand, lanes) {
  const move = hand.options(lanes).next().value
  if (!move) return { text: 'Flip 3 with Fetch. Look for a 1 or a card that fits.' }
  const [src, dst] = move
  const card = hand.top(src), name = cardName(card)
  let text
  if (dst >= STACKS) {
    const goal = rank(card) === 1 ? 'in any empty center space' : `on ${cardName(card - 1)}`
    text = `${name} ${goal}.`
    if (src === DISCARD) text += ' That scores a point!'
    if (src < STACKS && hand.stacks[src].length === 1) text += ' That frees a Stack!'
  } else if (hand.top(dst) == null) {
    text = 'Tap the empty Stack to fill it from your Dogpile.'
  } else {
    const why = src === RESERVE ? 'One less in your Dogpile!' : src < STACKS && hand.stacks[src].length === 1 ?
      'Free a spot for your Dogpile!' : 'Go down one and switch symbols.'
    text = `${name} on ${cardName(hand.top(dst))}. ${why}`
  }
  return { src, dst, text }
}

// Deliberately not a LocalGame: no saved race, XP, quests, medals or room
// traffic. Stop virtual time, not board input, while the learner reads.
export function guided(main, profile) {
  let clock = 0
  const player = new Player(profile.name, profile.avatar)
  player.receive = () => {} // seated before the first deal
  const room = Room.quick(player, { bots: 2, level: RELAXED, rounds: 1 }, { clock: () => clock })
  clock = room.start
  player.hand = shortHand([23, 22, 37, 31, 30], [25, 16, 29], [4, 5, 19, 17, 9, 20, 33, 6, 21])
  room.players[1].hand = shortHand([26, 8, 36, 1, 0], [14, 32, 7])
  room.players[2].hand = shortHand([39, 5, 27, 11, 10], [35, 2, 18])
  const board = new Board(main, (op, args) => room.handle(player, { op, round: room.round, ...args }),
    player.id, { ...profile, hints: false })
  const guide = document.createElement('section')
  guide.className = 'coaching'
  guide.innerHTML = `<button type="button" class="plain ask">${coach}<span>Ask Bean</span></button>
    <span class="bubble" role="status"></span>`
  main.append(guide)
  const ask = guide.querySelector('.ask'), bubble = guide.querySelector('.bubble')
  let waiting = false, idle = 0, skipped = 0
  const clear = () => {
    waiting = false
    idle = skipped = 0
    ask.lastElementChild.textContent = 'Ask Bean'
    bubble.hidden = true
    main.querySelectorAll('.coach, .landing').forEach(el => el.classList.remove('coach', 'landing'))
  }
  function explain(intro = false) {
    const { src, dst, text } = suggest(player.hand, room.lanes)
    waiting = true
    ask.lastElementChild.textContent = 'Resume'
    bubble.textContent = intro ? 'I’ll pause the race when you need me. Start with the green 1 in the center!' : text
    bubble.hidden = false
    main.querySelector(src == null ? '.wood' : `[data-src="${src}"]`).classList.add('coach')
    if (dst != null && (dst < STACKS || room.lanes[dst - STACKS])) {
      main.querySelector(`[data-dst="${dst}"]`).classList.add('landing')
    }
  }
  ask.onclick = () => {
    if (board.locked()) return
    if (waiting) clear()
    else explain()
  }
  const timer = setInterval(() => {
    if (document.hidden || document.querySelector('dialog').open || waiting) return
    clock += TICK_MS / 1000
    room.tick()
    if (room.phase !== 'play' || clock < room.start || board.drag || board.fetchDrag) return
    idle += TICK_MS
    if (idle >= 5500 || skipped >= 3) explain()
  }, TICK_MS)
  function finish() {
    clearInterval(timer)
    clear()
    main.querySelector('.table').inert = true
    const won = room.winner === player.id
    localStorage.beanLesson = '1'
    guide.className = 'lesson done'
    const points = player.hand.played
    guide.innerHTML = `${coach}<h2>${won ? 'Dogpile empty!' : 'Practice complete'}</h2>
      <p>${points} ${points === 1 ? 'card' : 'cards'} to the center. Ready for a full race?</p>
      ${button('relaxed', 'Play a Chill round', 'primary')}${button('home', 'Back to menu', 'plain')}`
    if (won) sound('win')
  }
  player.receive = message => {
    if ('reject' in message) return board.reject(message.reject)
    if (!message.room) return
    const { event } = message
    board.update(structuredClone(message.room), structuredClone(message.hand), event)
    if (room.phase === 'result') return finish()
    if (event?.kind === 'shuffle' || event?.who === player.id) {
      const flips = skipped
      clear()
      if (event.kind === 'draw' && !player.hand.options(room.lanes).next().done) skipped = flips + 1
    }
  }
  room.sync()
  explain(true)
  return {
    reset: () => board.reset(),
    destroy() {
      clearInterval(timer)
      player.receive = null
      board.destroy()
    },
  }
}
