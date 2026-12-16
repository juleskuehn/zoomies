import { Board } from './board.js'
import { button, icon, sound } from './ui.js'
import { today } from './shared/progress.js'
import { dashDeal, challengeHash, parseChallenge } from './shared/dash.js'
import { RUN_MS } from './shared/game.js'

const key = hard => hard ? 'zoomies.dash.hard.v1' : 'zoomies.dash.v1'
const seconds = ms => `${(Math.round(ms / 10) / 100).toFixed(2)}s`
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
export function dash(main, profile, finish, hard, friend) {
  const day = friend?.day ?? today(), ghost = friend?.splits ?? best(day, hard)
  const { lanes, hand } = dashDeal(day, hard)
  const table = { lanes, players: [{ id: 'dash' }], delay: 0 }
  const board = new Board(main, play, 'dash', { ...profile, centerOnly: true, count: hand.count })
  const hud = document.createElement('div')
  hud.className = 'dash-hud'
  const modes = ['Normal', 'Hard'].map((name, i) => {
    const selected = Boolean(i) === hard
    return `<button data-op="dash:${name.toLowerCase()}" aria-pressed="${selected}" ${selected ? 'disabled' : ''}>${name}</button>`
  }).join('')
  const target = friend ? `Beat ${seconds(ghost.at(-1))} · First move starts the clock` :
    ghost ? 'Best: ' + seconds(ghost.at(-1)) : 'Same color, one higher. Go when ready!'
  const label = hard ? 'Hard' : 'Normal'
  hud.innerHTML = `<div><div class="dash-modes" role="group" aria-label="Difficulty">${friend ? `<b>Friend · ${label}</b>` : modes}</div><span>0 / 12</span><time>0.00s</time></div>
    <small>${target}</small>`
  if (friend) hud.querySelector('.dash-modes').className = 'friend'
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
      if (!friend) hud.querySelector('.dash-modes').outerHTML = `<b>${hard ? 'Hard' : 'Daily Dash'}</b>`
      start = now
      const pace = hud.querySelector('.friend b')
      timer = setInterval(() => {
        const time = performance.now() - start
        clock.textContent = seconds(time)
        if (pace) pace.textContent = `Friend ${ghost.filter(ms => ms <= time).length}/12`
      }, 50)
    }
    const elapsed = now - start
    const diff = ghost ? elapsed - ghost[splits.length] : 0
    splits.push(elapsed)
    run = now - last < RUN_MS ? run + 1 : 1
    last = now
    board.update(table, hand.view(), { kind: 'move', who: 'dash', src, dst, card, run, losers: [] })
    hud.querySelector('span').textContent = `${splits.length} / 12`
    note.textContent = !ghost ? 'Clear the Stacks' : Math.abs(diff) < 5 ? 'Tied!' :
      `${seconds(Math.abs(diff))} ${diff < 0 ? 'ahead of' : 'behind'} ${friend ? 'your friend' : 'your best'}`
    if (splits.length < 12) return
    clearInterval(timer)
    clock.textContent = seconds(elapsed)
    main.querySelector('.table').inert = true
    sound('win')
    const record = best(day, hard)
    const faster = !record || elapsed < record.at(-1)
    let caption = record ? `Previous best: ${seconds(record.at(-1))}` : 'Your first time today!'
    if (faster && day === today()) {
      try { localStorage.setItem(key(hard), JSON.stringify({ rules: 2, day, splits })) }
      catch { caption = 'Time not saved' }
    }
    // Let the final pointerup/click and card flight finish before the replay
    // button appears underneath the finger. The clock is already stopped.
    let title = record && faster ? 'New best!' : 'Dash complete!'
    if (friend) {
      const gap = Math.round(elapsed / 10) - Math.round(ghost.at(-1) / 10)
      title = gap < 0 ? 'You won!' : gap === 0 ? 'A tie!' : 'So close!'
      caption = `Friend: ${seconds(ghost.at(-1))}` + (gap ? ` · ${seconds(Math.abs(gap) * 10)} ${gap < 0 ? 'ahead' : 'behind'}` : '')
    }
    const hash = challengeHash({ day, hard, splits })
    const share = parseChallenge(hash) ? button('challenge', icon('share') + (friend ? 'Send my time' : 'Challenge a friend'), 'plain wide') : ''
    const result = `<h2>${title}</h2>
      <div class="dash-result">${seconds(elapsed)}<small>${caption}</small></div>
      ${button(hard ? 'dash:hard' : 'dash', 'Race again', 'primary wide')}${share}${button('home', 'Main menu', 'plain wide')}`
    const pending = setTimeout(() => {
      finish(result)
      const invite = document.querySelector('dialog [data-op=challenge]')
      if (invite) invite.dataset.challenge = hash
    }, 350)
    board.ctrl.signal.addEventListener('abort', () => clearTimeout(pending))
  }
  return board
}
