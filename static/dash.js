import { Board } from './board.js'
import { button, icon, sound } from './ui.js'
import { today } from './shared/progress.js'
import { dashDeal } from './shared/dash.js'
import { RUN_MS } from './shared/game.js'

const key = 'zoomies.dash.v1'
const seconds = ms => `${(ms / 1000).toFixed(2)}s`
function best(day) {
  try {
    const save = JSON.parse(localStorage.getItem(key))
    if (save?.day === day && save.splits?.length === 12 && save.splits.every(Number.isFinite)) return save.splits
  } catch { /* An unreadable time isn't a reason to block the dash. */ }
}
export function dashLink() {
  const splits = best(today())
  return button('dash', `${icon('bolt')} Daily Dash <small>${splits ? 'Best: ' + seconds(splits.at(-1)) : '12 cards'}</small>${icon('back')}`, 'plain dash-link')
}

// Isolated time trial: no server, XP, score or regular solo save. Compare
// against the same point in the player's best complete run, not a fixed pace.
export function dash(main, profile, finish) {
  const day = today(), ghost = best(day)
  const { lanes, hand } = dashDeal(day)
  const table = { lanes, players: [{ id: 'dash' }], delay: 0 }
  const board = new Board(main, play, 'dash', { ...profile, centerOnly: true })
  const hud = document.createElement('div')
  hud.className = 'dash-hud'
  hud.innerHTML = `<div><b>Daily Dash</b><span>0 / 12</span><time>0.00s</time></div>
    <small>Play up by color. First play starts the clock.</small>`
  main.querySelector('.table').append(hud)
  const clock = hud.querySelector('time'), note = hud.querySelector('small')
  const splits = []
  let start, timer, last, run = 0
  board.ctrl.signal.addEventListener('abort', () => clearInterval(timer))
  board.update(table, hand.view())

  function play(op, { src, dst, card }) {
    if (op !== 'move' || splits.length === 12) return
    if (dst < 3 || !hand.move(src, dst, lanes)) return board.reset()
    const now = performance.now()
    if (!splits.length) {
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
    note.textContent = !ghost ? 'Clear all three stacks' :
      `${seconds(Math.abs(diff))} ${diff <= 0 ? 'ahead of' : 'behind'} your best`
    if (splits.length < 12) return
    clearInterval(timer)
    clock.textContent = seconds(elapsed)
    main.querySelector('.table').inert = true
    sound('win')
    const record = best(day)
    const faster = !record || elapsed < record.at(-1)
    let caption = record ? `Previous best: ${seconds(record.at(-1))}` : 'First finish today!'
    if (faster) {
      try { localStorage.setItem(key, JSON.stringify({ day, splits })) }
      catch { caption = 'Time not saved' }
    }
    // Let the final pointerup/click and card flight finish before the replay
    // button appears underneath the finger. The clock is already stopped.
    const result = `<h2>${record && faster ? 'New best!' : 'Dash complete!'}</h2>
      <div class="dash-result">${seconds(elapsed)}<small>${caption}</small></div>
      ${button('dash', 'Race again', 'primary wide')}${button('home', 'Main menu', 'plain wide')}`
    const pending = setTimeout(() => finish(result), 350)
    board.ctrl.signal.addEventListener('abort', () => clearTimeout(pending))
  }
  return board
}
