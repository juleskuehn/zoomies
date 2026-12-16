import { Hand, emptyLanes } from './shared/engine.js'
import { Board } from './board.js'
import { button, sound, dog } from './ui.js'

// A short, local deal. Use the real board and its legality checks; accept
// only the next move in the lesson so the player can always finish it.
const lessons = [
  'Tap the red 1, then an empty spot in the center.',
  'Same color, one higher. Drag the red 2 onto the red 1.',
  'Move blue 5 onto yellow 6. Count down and switch symbols.',
  'Your Dogpile filled the empty Stack. Tap Fetch to flip 3 cards.',
  'Play red 3 on red 2. Each card in the center earns 1 point.',
  'Play the red 4 to empty your Dogpile and end the round!',
]

export function practice(main, { avatar, effects }) {
  const player = { id: 'practice', played: 0 }
  const table = { lanes: Array(16).fill(0), delay: 0, players: [player] }
  const reserve = [3, 37, 1, 0]
  const hand = { stacks: [[24], [15], [29]], wood: 9, used: 0, discard: null }
  let step = 0
  const board = new Board(main, play, player.id, { effects, hints: false })
  const guide = document.createElement('div')
  guide.className = 'lesson'
  guide.setAttribute('role', 'status')
  main.append(guide)
  const slot = (i) => main.querySelector(`[data-src="${i}"]`)
  const wood = main.querySelector('.wood')
  const sources = [3, 3, 0, null, 4, 3]

  function show(event) {
    hand.reserve = reserve.at(-1)
    hand.left = reserve.length
    player.roundPoints = player.played - 2 * hand.left
    board.update(table, hand, event)
    const done = step === lessons.length
    guide.classList.toggle('done', done)
    guide.innerHTML = done
      ? `${dog(avatar)}<h2>You did it!</h2>You scored 4 points. ${button('home', 'Back to menu', 'primary')}`
      : `<strong>Practice · ${step + 1} / ${lessons.length}</strong>${lessons[step]}`
    for (let i = 0; i < 5; i++) {
      slot(i).disabled = i !== sources[step] && !(step === 2 && i === 1)
      slot(i).classList.toggle('coach', i === sources[step])
    }
    wood.disabled = step !== 3
    wood.classList.toggle('coach', step === 3)
    if (done) {
      main.querySelector('.table').inert = true
      sound('win')
    }
  }
  function play(op, { src, dst, card } = {}) {
    if (op === 'aim') return
    if (op === 'draw' && step === 3) {
      Object.assign(hand, { wood: 6, discard: 2, used: 3 })
    } else if (op === 'move' && src === sources[step] && (step === 2 ? dst === 1 : dst >= 3)) {
      if (step === 2) {
        hand.stacks[1].push(card)
        hand.stacks[0] = [reserve.pop()]
      } else {
        if (src === 3) reserve.pop()
        else Object.assign(hand, { discard: 28, used: 2 })
        table.lanes[dst - 3] = card + 1
        player.played++
      }
    } else {
      board.reset()
      return
    }
    step++
    show({ who: player.id, kind: op, card, src, dst, losers: [] })
  }
  show()
  return board
}

// No scripted solution: the same Hand as a live round decides every drop.
// A bad first choice in the last deal is legal, so give the player an Undo.
const tricks = [
  { stacks: [6, 29, 33], reserve: [24, 15], tip: 'Play your Dogpile onto a Stack. Count down and switch symbols.' },
  { stacks: [3, 34, 29], reserve: [6, 17], tip: 'Move one Stack onto another to make room for a refill.' },
  { stacks: [8, 17, 26, 34, 14], reserve: [37, 28, 19, 21], tip: 'Empty your Dogpile. Which Stack should move first?' },
]

export function stackTricks(main, profile, level) {
  const deal = tricks[level]
  let hand = new Hand([...deal.reserve], deal.stacks.map(c => [c]), [])
  const player = { id: 'tricks', played: 0 }
  const table = { lanes: emptyLanes(), delay: 0, players: [player] }
  const board = new Board(main, play, player.id, { ...profile, count: hand.count, hints: false })
  const guide = document.createElement('section')
  guide.className = 'trick-guide'
  main.append(guide)
  const history = []
  function show(event) {
    board.update(table, hand.view(), event)
    if (!hand.reserve.length) {
      main.querySelector('.table').inert = true
      const next = level + 1
      guide.innerHTML = `<h2>${next === tricks.length ? 'Three tricks mastered!' : 'Dogpile empty!'}</h2>
        <p>Not a single card to the center.</p>
        ${next < tricks.length ? button('tricks:' + next, 'Next puzzle', 'primary') : button('home', 'Back to menu', 'primary')}`
      sound('win')
      return
    }
    const open = hand.stacks.some(s => !s.length)
    const blocked = hand.options(table.lanes).next().done
    const tip = blocked ? 'No moves left. Undo and try the 8 first.' : open ? 'Tap an empty Stack to refill it.' :
      !history.length ? deal.tip : 'Keep going! Empty your Dogpile.'
    guide.innerHTML = `<strong>Stack tricks · ${level + 1} / ${tricks.length}</strong>
      <p role="status">${tip}</p>${button('undo', 'Undo')}`
    const undo = guide.querySelector('button')
    undo.disabled = !history.length
    undo.onclick = () => {
      board.reset()
      hand = history.pop()
      show()
    }
  }
  function play(op, { src, dst, card } = {}) {
    if (op !== 'move') return
    const prior = new Hand([...hand.reserve], hand.stacks.map(s => [...s]), [])
    if (dst >= hand.count || !hand.move(src, dst, table.lanes, board.autoFill)) return board.reset()
    history.push(prior)
    show({ who: player.id, kind: op, card, src, dst, losers: [] })
  }
  show()
  return board
}
