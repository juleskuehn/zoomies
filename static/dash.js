import { Board } from './board.js'
import { button, icon, sound } from './ui.js'
import { today } from './shared/progress.js'
import { dashDeal } from './shared/dash.js'
import { RUN_MS } from './shared/game.js'

const key = hard => hard ? 'zoomies.dash.hard.v1' : 'zoomies.dash.v1'
const seconds = ms => `${(ms / 1000).toFixed(2)}s`
function best(day, hard) {
  try {
    const save = JSON.parse(localStorage.getItem(key(hard)))
    if (save?.rules === 2 && save.day === day && save.splits?.length === 12 && save.splits.every(Number.isFinite)) return save.splits
  } catch { /* An unreadable time isn't a reason to block the dash. */ }
}
export function dashLink() {
  const normal = best(today(), false), hard = best(today(), true)
  const splits = normal || hard
  const label = normal ? 'Best: ' : 'Hard: '

  return button('dash', `${icon('bolt')} Daily Dash <small>${splits ? label + seconds(splits.at(-1)) : '12 cards'}</small>${icon('back')}`, 'plain dash-link')
}

// Isolated time trial: no server, XP, score or regular solo save. Compare
// against the same point in the player's best complete run, not a fixed pace.
export function dash(main, profile, finish, hard) {
  const day = today(), ghost = best(day, hard)
  const { lanes, hand } = dashDeal(day, hard)
  const table = { lanes, players: [{ id: 'dash' }], delay: 0 }
  const board = new Board(main, play, 'dash', { ...profile, centerOnly: true, count: hand.count })
  const hud = document.createElement('div')
  hud.className = 'dash-hud'
  const modes = ['Normal', 'Hard'].map((name, i) => {
    const selected = Boolean(i) === hard
    return `<button data-op="dash:${name.toLowerCase()}" aria-pressed="${selected}" ${selected ? 'disabled' : ''}>${name}</button>`
  }).join('')
  hud.innerHTML = `<div><div class="dash-modes" role="group" aria-label="Difficulty">${modes}</div><span>0 / 12</span><time>0.00s</time></div>
    <small>${ghost ? 'Best: ' + seconds(ghost.at(-1)) : 'Same color, one higher. Go when ready!'}</small>`
  main.querySelector('.table').append(hud)
  const clock = hud.querySelector('time'), note = hud.querySelector('small')
  const splits = []
  let start, timer, last, run = 0
  board.ctrl.signal.addEventListener('abort', () => clearInterval(timer))
  board.update(table, hand.view())

  function play(op, { src, dst, card }) {
    if (op !== 'move' || splits.length === 12) return
    if (dst < hand.count || !hand.move(src, dst, lanes)) return board.reset()
    const now = performance.now()
    if (!splits.length) {
      hud.querySelector('.dash-modes').outerHTML = `<b>${hard ? 'Hard' : 'Daily Dash'}</b>`
      start = now
      timer = setInterval(() => { clock.textContent = seconds(performance.now() - start) }, 50)
    }
    const elapsed = now - start
    const diff = ghost ? elapsed - ghost[splits.length] : 0
    splits.push(elapsed)
    run = now - last < RUN_MS ? run + 1 : 1
    last = now
    board.update(table, hand.view(), { kind: 'move', who: 'dash', src, dst, card, run, losers: [] })
    hud.querySelector('span').textContent = `${splits.length} / 12`
    note.textContent = !ghost ? 'Clear the Stacks' :
      `${seconds(Math.abs(diff))} ${diff <= 0 ? 'ahead of' : 'behind'} your best`
    if (splits.length < 12) return
    clearInterval(timer)
    clock.textContent = seconds(elapsed)
    main.querySelector('.table').inert = true
    sound('win')
    const record = best(day, hard)
    const faster = !record || elapsed < record.at(-1)
    let caption = record ? `Previous best: ${seconds(record.at(-1))}` : 'Your first time today!'
    if (faster) {
      try { localStorage.setItem(key(hard), JSON.stringify({ rules: 2, day, splits })) }
      catch { caption = 'Time not saved' }
    }
    // Let the final pointerup/click and card flight finish before the replay
    // button appears underneath the finger. The clock is already stopped.
    const result = `<h2>${record && faster ? 'New best!' : 'Dash complete!'}</h2>
      <div class="dash-result">${seconds(elapsed)}<small>${caption}</small></div>
      ${button(hard ? 'dash:hard' : 'dash', 'Race again', 'primary wide')}${button('home', 'Main menu', 'plain wide')}`
    const pending = setTimeout(() => finish(result), 350)
    board.ctrl.signal.addEventListener('abort', () => clearTimeout(pending))
  }
  return board
}
