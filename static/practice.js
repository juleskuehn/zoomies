import { Hand, emptyLanes } from './shared/engine.js'
import { Board } from './board.js'
import { button, sound } from './ui.js'

// The coach is not a seat. His prompts and the highlighted cards only exist
// on the two learning screens, independent of the regular Hints preference.
export const coach = '<img class="bean" src="/static/art/coach.png" draggable="false" alt="Coach Bean">'
export const speech = text => `${coach}<span class="bubble" role="status">${text}</span>`

export function practice(main, profile) {
  const player = { id: 'practice', played: 0 }
  const table = { lanes: emptyLanes(), delay: 0, players: [player] }
  const hand = new Hand([3, 37, 1, 0], [[24], [15], [29]], [7, 10, 18, 35, 28, 2, 19, 33, 11])
  const board = new Board(main, play, player.id, { ...profile, hints: false })
  const steps = [
    [3, 'Empty your Dogpile first! Tap the red 1, then a space in the center.'],
    [3, 'Play the red 2 on the 1. Match the color and go up one.'],
    [0, 'Make space! Put the blue 5 on the yellow 6. Go down one and alternate paws and bones.', 1],
    ...(board.autoFill ? [] : [[3, 'You freed a spot! Tap the empty Stack to move the 8 out of your Dogpile.', 0]]),
    [null, 'A taller Stack, a smaller Dogpile! The 8 filled the gap. Tap Fetch to flip 3 cards.'],
    [null, 'Check the top card after each flip. No place for that 9. Tap Fetch again!'],
    [4, 'Play the red 3 from Fetch on the 2. Every card you play in the center scores a point.'],
    [3, 'Now play the red 4. Only your Dogpile needs to be empty!'],
  ]
  let step = 0
  const guide = document.createElement('section')
  guide.className = 'lesson'
  main.append(guide)
  const wood = main.querySelector('.wood')
  function show(event) {
    player.played = hand.played
    player.roundPoints = hand.roundPoints
    board.update(table, hand.view(), event)
    if (step === steps.length) {
      main.querySelector('.table').inert = true
      localStorage.beanLesson = '1'
      guide.classList.add('done')
      guide.innerHTML = `${coach}<h2>Dogpile empty!</h2><p>You scored ${hand.played} points. The cards on your Stacks can stay put.</p>
        ${button('guided', 'Play with Coach Bean', 'primary')}${button('home', 'Back to menu', 'plain')}`
      sound('win')
      return
    }
    const [source, text, target] = steps[step]
    guide.innerHTML = `<strong>Coach Bean · ${step + 1} / ${steps.length}</strong>${speech(text)}`
    for (const slot of main.querySelectorAll('[data-src]')) {
      const i = +slot.dataset.src
      slot.disabled = i !== source && i !== target
      slot.classList.toggle('coach', i === source)
      slot.classList.toggle('landing', i === target)
    }
    wood.disabled = source !== null
    wood.classList.toggle('coach', source === null)
  }
  function play(op, { src, dst, card } = {}) {
    if (op !== 'draw' && op !== 'move') return
    const [source, , target] = steps[step]
    if (op === 'draw' && source === null) hand.draw()
    else if (op !== 'move' || src !== source || (target == null ? dst < hand.count : dst !== target) ||
      !hand.move(src, dst, table.lanes, board.autoFill)) return board.reset()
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
