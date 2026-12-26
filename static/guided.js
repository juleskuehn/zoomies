import { Hand, rank, STACKS } from './shared/engine.js'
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

// The scored hand only needs visible cards. Use the same move search as
// the guided race without reading the order of either hidden pile.
export function companionTip(view, lanes) {
  const hand = new Hand([view.reserve], view.stacks, [], view.discard == null ? [] : [view.discard])
  const suggestion = suggest(hand, lanes)
  if (suggestion.src == null && !(view.wood + view.used)) return { text: 'No moves right now. Watch for a new opening in the middle.' }
  return suggestion
}

function suggest(hand, lanes) {
  const move = hand.options(lanes).next().value
  if (!move) return { text: 'Tap Fetch to flip 3. Check the top card after each flip.' }
  const [src, dst] = move
  const card = hand.top(src), name = cardName(card).toLowerCase()
  const freesSpot = src < hand.count && hand.stacks[src].length === 1
  let text
  if (dst >= hand.count) {
    text = rank(card) === 1 ? `Start a center pile with the ${name}.` :
      `Play the ${name} on the ${cardName(card - 1).toLowerCase()} in the center.`
    if (src === hand.count + 1) text += ' That’s a point from Fetch!'
  } else if (hand.top(dst) == null) {
    text = `Tap the empty Stack to move the ${name} out of your Dogpile.`
  } else {
    text = `Put the ${name} on the ${cardName(hand.top(dst)).toLowerCase()}.`
    if (src === hand.count) text += ' That’s one less in your Dogpile!'
    else if (!freesSpot) text += ' Go down one and switch symbols.'
  }
  if (freesSpot) text += ' That makes room for a Dogpile card.'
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
    main.querySelectorAll('.coach, .coach-target').forEach(el => el.classList.remove('coach', 'coach-target'))
  }
  function explain(intro = false) {
    const { src, dst, text } = suggest(player.hand, room.lanes)
    waiting = true
    // A browser animation keeps running when the lesson clock stops. Show
    // only committed piles until the next tick can resume the bots' plans.
    for (const bot of room.players) if (bot.bot) bot.drag = null
    board.ghosts.clear()
    ask.lastElementChild.textContent = intro ? 'Start' : 'Resume'
    bubble.textContent = intro ? 'Let’s race! Play the green 1 in the middle.' : text
    bubble.hidden = false
    main.querySelector(src == null ? '.wood' : `[data-src="${src}"]`).classList.add('coach')
    if (dst != null && (dst < STACKS || room.lanes[dst - STACKS])) {
      main.querySelector(`[data-dst="${dst}"]`).classList.add('coach-target')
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
    localStorage.beanChill ||= 'ready'
    guide.className = 'lesson done'
    guide.innerHTML = `${coach}<h2>${won ? 'Dogpile empty!' : 'Race over!'}</h2>
      <p>${localStorage.beanChill === 'ready' ? 'I’ll be there for your first Chill race. Tap me if you need help!' : 'Ready for a full race?'}</p>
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
