import { Board } from './board.js'
import { button, icon, sound } from './ui.js'
import { today } from './shared/progress.js'
import { dashDeal, dashTime, dashSeconds as seconds } from './shared/dash.js'
import { RUN_MS } from './shared/game.js'

const key = hard => hard ? 'zoomies.dash.hard.v1' : 'zoomies.dash.v1'
function best(day, hard) {
  try {
    const save = JSON.parse(localStorage.getItem(key(hard)))
    if (save?.rules === 2 && save.day === day && save.splits?.length === 12 && save.splits.every(Number.isFinite)) return save.splits
  } catch { /* An unreadable time isn't a reason to block the dash. */ }
}
// Freeze the layout on first entry, not while browsing Today. Leveling up
// later in the day must not change the deal or hide a personal best.
const layoutKey = 'zoomies.dash.layout'
const goal = hard => hard ? 11000 : 10000
export function dailyHard(day, level, lock = false) {
  const hard = level >= 3
  try {
    const saved = JSON.parse(localStorage.getItem(layoutKey))
    if (saved?.day === day && typeof saved.hard === 'boolean') return saved.hard
  } catch { /* Replace an unreadable layout on entry. */ }
  if (lock) {
    try { localStorage.setItem(layoutKey, JSON.stringify({ day, hard })) }
    catch { /* The deal still works without storage. */ }
  }
  return hard
}
export function dashLink(day, level) {
  const hard = dailyHard(day, level), splits = best(day, hard)
  const target = goal(hard)
  const beaten = splits && dashTime(splits.at(-1)) < target
  const status = beaten ? `${icon('check')} Goal beaten` : `Beat ${seconds(target)}`
  const label = splits ? `${status}<br>Best: ${seconds(splits.at(-1))}` : status
  return button('dash', `${icon('bolt')} Daily Dash <small>${label}</small>${icon('back')}`, 'plain dash-link')
}

// Isolated time trial: no server, XP, score or regular solo save. Compare
// against the same point in the player's best complete run, not a fixed pace.
export function dash(main, profile, finish, hard, friend) {
  const day = friend?.day ?? today(), ghost = friend?.splits ?? best(day, hard)
  const { lanes, hand } = dashDeal(day, hard)
  const table = { lanes, players: [{ id: 'dash' }], delay: 0 }
  const board = new Board(main, play, 'dash', { ...profile, centerOnly: true, count: hand.count })
  const hud = document.createElement('div')
  hud.className = 'dash-hud'
  const target = friend ? dashTime(ghost.at(-1)) : goal(hard)
  const hint = ghost && !friend ? 'Best: ' + seconds(ghost.at(-1)) : 'Same color, one higher. Go when ready!'
  hud.innerHTML = `<div><b>Beat ${seconds(target)}</b><span>0 / 12</span><time>0.00s</time></div>
    <small>${hint}</small>`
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
      start = now
      timer = setInterval(() => { clock.textContent = seconds(performance.now() - start) }, 50)
    }
    const elapsed = now - start
    const diff = ghost ? dashTime(elapsed) - dashTime(ghost[splits.length]) : 0
    splits.push(elapsed)
    run = now - last < RUN_MS ? run + 1 : 1
    last = now
    board.update(table, hand.view(), { kind: 'move', who: 'dash', src, dst, card, run, losers: [] })
    hud.querySelector('span').textContent = `${splits.length} / 12`
    note.textContent = !ghost ? 'Clear the Stacks' : diff === 0 ? 'Tied!' :
      `${seconds(Math.abs(diff))} ${diff < 0 ? 'ahead of' : 'behind'} ${friend ? 'your friend' : 'your best'}`
    if (splits.length < 12) return
    clearInterval(timer)
    clock.textContent = seconds(elapsed)
    main.querySelector('.table').inert = true
    sound('win')
    const record = best(day, hard)
    const faster = !record || dashTime(elapsed) < dashTime(record.at(-1))
    let caption = friend ? 'Friend’s time trial' : record ? `Previous best: ${seconds(record.at(-1))}` : 'Your first time today!'
    if (faster && day === today()) {
      try {
        localStorage.setItem(key(hard), JSON.stringify({ rules: 2, day, splits }))
        if (record) caption = 'New best!'
      } catch { caption = 'Time not saved' }
    }
    // Let the final pointerup/click and card flight finish before the replay
    // button appears underneath the finger. The clock is already stopped.
    const margin = target - dashTime(elapsed)
    const title = margin > 0 ? 'Goal beaten!' : margin === 0 ? 'Right on time!' : 'Dash complete!'
    const resultText = margin === 0 ? 'Tied the goal' : `${seconds(Math.abs(margin))} ${margin > 0 ? 'under' : 'over'}`
    const result = `<h2>${title}</h2>
      <div class="dash-result">${seconds(elapsed)}<small>${resultText} · Goal ${seconds(target)}</small><small>${caption}</small></div>
      ${button('dash', 'Race again', 'primary wide')}${button('home', 'Main menu', 'plain wide')}`
    const pending = setTimeout(() => finish(result), 350)
    board.ctrl.signal.addEventListener('abort', () => clearTimeout(pending))
  }
  return board
}
