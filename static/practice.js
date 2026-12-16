import { Board } from './board.js'
import { button, sound, dog } from './ui.js'

// A short, local deal. Use the real board and its legality checks; accept
// only the next move in the lesson so the player can always finish it.
const lessons = [
  'Start a pile. Tap your red 1, then an empty spot in the center.',
  'Same color, one higher. Drag or tap the red 2 onto the red 1.',
  'Stacks count down, alternating bones and paws. Move blue 5 onto yellow 6.',
  'Your Dogpile refills empty Stacks. Swipe left or tap Fetch to flip three cards.',
  'Play the red 3 on the red 2. Each card in the center earns a point.',
  'Play the red 4 to go out. Each card left in your Dogpile costs 2 points!',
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
      ? `${dog(avatar)}<h2>You did it!</h2>Four points and first out. ${button('home', 'Back to menu', 'primary')}`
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
