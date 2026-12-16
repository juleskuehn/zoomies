import { roundOptions, suggestName } from './shared/game.js'
import { LocalGame } from './shared/local.js'
import { button as btn, icon, dog, face, esc, sound, unlock, menuMusic } from './ui.js'
import { leagueButton, leaguePage, roundReward, canRace } from './league.js'
import { Board } from './board.js'
import { dash } from './dash.js'
import { practice } from './practice.js'
import { renderScores, pawFive } from './results.js'

const main = document.querySelector('main'),
  bar = document.querySelector('header'),
  dialog = document.querySelector('dialog')
// Keep the suggestion across visits without skipping the first guest's profile prompt.
let profile = JSON.parse(localStorage.profile || 'null') || {
  name: localStorage.suggestedName ||= suggestName(), avatar: 0,
}
let me,
  room,
  rooms = [],
  screen = 'home',
  board,
  ws,
  local,
  retry,
  ready = false,
  invite = new URL(location).searchParams.get('room')
let toastTimer, startTimer, avatar
function toast(text, duration = 2300) {
  const t = document.querySelector('#toast')
  t.textContent = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (t.textContent = ''), duration)
}
function send(op, args = {}) {
  const message = { op, round: room?.round, ...args }
  if (local) return local.send(message)
  if (ready && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message))
    // Mobile sockets sometimes still look open after the phone wakes up.
    if (op === 'start' && !startTimer) {
      startTimer = setTimeout(() => ws.close(), 6000)
    }
  } else {
    board?.reset()
    toast(navigator.onLine ? 'Connecting… Please try again in a moment.' : 'Offline · Play solo and practice are available.')
  }
}
function clearStartTimer() {
  clearTimeout(startTimer)
  startTimer = null
}
let resultLock
function lockResults(locked) {
  clearTimeout(resultLock)
  main.inert = bar.inert = locked
  if (locked) {
    dialog.close()
    resultLock = setTimeout(() => lockResults(false), 1000)
  }
}
// Freeze bots before the OS suspends this tab. Returning
// to the page never sends resume: the player must tap Resume game.
function pauseInBackground() {
  if (screen === 'play' && room?.solo && (local || ready)) send('pause')
}
function syncMusic() {
  menuMusic(screen === 'home' && !document.hidden)
}
document.addEventListener('visibilitychange', () => {
  syncMusic()
  if (document.hidden) pauseInBackground()
})
window.addEventListener('pagehide', () => {
  menuMusic(false)
  pauseInBackground()
})
window.addEventListener('pageshow', syncMusic)

// Only one transport can own the screen. Retire even a pending handshake
// before dealing locally, and don't reconnect until the player leaves.
function startLocal(game) {
  clearTimeout(retry)
  clearStartTimer()
  if (ws) {
    ws.onmessage = ws.onopen = ws.onclose = null
    ws.close()
    ws = null
  }
  ready = false
  toast('')
  local = game
  me = game.start(receive)
}
function networkStatus() {
  document.querySelector('#offline').hidden = navigator.onLine
}
window.addEventListener('offline', networkStatus)
window.addEventListener('online', () => {
  networkStatus()
  connect()
})
function connect() {
  clearTimeout(retry)
  if (local || ws || !navigator.onLine) return
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)
  ws.onopen = () => ws.send(JSON.stringify({ ...profile, token: sessionStorage.token }))
  ws.onclose = (e) => {
    ws = null
    ready = false
    clearStartTimer()
    board?.reset()
    if (e.code === 4001) {
      delete sessionStorage.token
      toast('Open in another tab')
      return
    }
    if (room?.solo && room.phase === 'play') openScreen('paused')
    if (room || screen === 'browse') toast('Reconnecting…')
    retry = setTimeout(connect, 1100)
  }
  ws.onmessage = ({ data }) => receive(JSON.parse(data))
}
function receive(m) {
  if (m.hello) {
    ready = true
    me = m.hello
    sessionStorage.token = m.token
    toast('')
    if (!m.active) {
      const expired = room || sessionStorage.roomCode
      room = null
      delete sessionStorage.roomCode
      if (expired) {
        openScreen('home')
        if (!invite) toast('That game is no longer available. Host a game or join another one.', 6000)
      }
      if (invite) {
        joinGame(invite)
        invite = null
        history.replaceState({}, '', location.pathname)
      }
    }
  }
  if (m.invitation) edit(m.invitation)
  if (m.rooms) {
    rooms = m.rooms
    if (screen === 'browse') renderList()
  }
  if (m.error || m.room?.phase === 'play' || m.room === null) clearStartTimer()
  if (m.error) toast(m.error, 5500)
  if (m.cancelled) toast('The host cancelled the game.', 5000)
  if (m.five && screen === 'result' && room.round === m.round) pawFive(m.five)
  if (m.motion && room?.round === m.round) board?.ghosts.show(m.motion, m.drag)
  if (m.race != null && room?.round === m.round) board?.winRace(m.race)
  if ('reject' in m) board?.reject(m.reject)
  if ('room' in m) {
    const previous = room
    room = m.room
    if (local && !room) {
      local = null
      connect()
    } else if (!local) {
      if (room) sessionStorage.roomCode = room.code
      else delete sessionStorage.roomCode
    }
    const next = room?.paused ? 'paused' : room?.phase || 'home'
    // Lock once, including the final flight. Ready updates must not restart it.
    if (next === 'result' && (previous?.phase !== 'result' || previous.round !== room.round)) {
      lockResults(true)
    }
    if (next === 'result' && previous?.phase === 'play') {
      const landing = board?.update(room, m.hand, m.event)
      sound('win')
      if (landing) {
        // Freeze input, but let the winning card reach its pile before replacing the board.
        board.destroy()
        board = null
        screen = 'finishing'
        const finish = () => {
          if (room === m.room) openScreen(next)
        }
        landing.finished.then(finish, finish)
        return
      }
    }
    if (screen !== next || next !== 'play') {
      openScreen(next)
      if (next === 'play') board = new Board(main, send, me, profile)
    }
    if (next === 'play') {
      if (previous?.solo !== room.solo) header()
      board.update(room, m.hand, m.event)
      // The start or resume acknowledgement may arrive after the app switch.
      if (document.hidden && (previous?.phase !== 'play' || previous.paused || !previous.solo)) {
        pauseInBackground()
      }
    }
  }
}
const levels = ['Easy', 'Medium', 'Hard']
function choices(label, op, list, active, disabled = false) {
  return `<div class="setting" role="group" aria-label="${label}">${label}<div class="levels">${list.map((l, i) =>
    btn(op + ':' + i, l, 'plain ' + (active === i ? 'active' : ''))
      .replace('<button', `<button aria-pressed="${active === i}" ${disabled ? 'disabled' : ''}`),
  ).join('')}</div></div>`
}
const mini = (op, key, title) => btn(op, icon(key), 'mini', title)
function header() {
  bar.innerHTML =
    (screen === 'home'
      ? btn(
          'profile',
          dog(profile.avatar) + `<span>${esc(profile.name)}</span>` + icon('edit'),
          'profile',
          'Profile and settings',
        )
      : `<nav>${mini(room ? 'leave' : 'home', 'back', room ? (local ? 'Quit game' : 'Leave game') : 'Home')}${
          screen === 'play' && room.solo ? mini('pause', 'pause', 'Pause game') : ''
        }</nav>`) +
    `<nav>${mini('sound', localStorage.mute ? 'mute' : 'sound', localStorage.mute ? 'Enable sound and haptics' : 'Mute sound and haptics')}${btn('help', '?', 'mini', 'How to play')}</nav>`
}
function openScreen(next) {
  if (next !== 'result' && main.inert) lockResults(false)
  const changed = screen !== next || next === 'dash'
  if (changed) {
    dialog.close()
    board?.destroy()
    board = null
    window.scrollTo(0, 0)
  }
  if (next === 'paused' && screen !== 'play' && changed) main.replaceChildren()
  screen = next
  syncMusic()
  document.body.className = screen === 'practice' ? 'play practice' : screen === 'paused' ? 'play' : screen
  if (screen === 'dash') {
    document.body.className = 'play dash'
    board = dash(main, profile, popup)
  }
  if (screen === 'practice' && changed) board = practice(main, profile)
  header()
  const host = room?.owner === me
  if (screen === 'paused') {
    dialog.innerHTML = `<section class="panel"><h2>Game paused</h2>${
      local || ready ? btn('resume', 'Resume game', 'primary wide') : '<div class="waiting" role="status">Reconnecting…</div>'
    }</section>`
    if (!dialog.open) dialog.showModal()
  }
  if (screen === 'home')
    main.innerHTML = `<section class="welcome${changed ? ' slide-in' : ''}">
      <h1 aria-label="Zoomies"><img alt="Zoomies" draggable="false" src="/static/art/logo.png"><img alt="" draggable="false" src="/static/art/logo-blink.png"></h1>
      <div class="menu">${btn('create', icon('plus') + 'Host a game', 'primary')}${btn('browse', icon('people') + 'Join a game')}${btn('quick', icon('paw') + 'Play solo', 'quick')}</div>
      ${leagueButton()}
    </section>`
  if (screen === 'browse') {
    main.innerHTML = `<section class="panel"><h2>Join a game</h2>
    <form id="join"><input aria-label="Game code" autocapitalize="characters" placeholder="Game code" maxlength="5" required autocomplete="off"><button class="primary">Join</button></form>
    <div class="scan-tip">Or scan the host’s QR code with your camera.</div>
    <h3 class="open-games">Open games</h3><div id="list"></div></section>`
    renderList()
  }
  if (screen === 'lobby') {
    const full = room.players.length === 4,
      bots = room.players.some((p) => p.bot)
    const canStart = room.players.length > 1 && room.players.every((p) => p.online)
    const owner = room.players.find((p) => p.id === room.owner)
    main.innerHTML = `<section class="panel setup">
      <div class="room-head">
        ${btn('invite', qr(), 'plain scan', 'Enlarge QR code')}
        <div class="links">
          ${btn('code', room.code + icon('copy'), 'plain code', 'Copy game code ' + room.code)}
          ${shareButton()}
          ${host ? `<label class="privacy" title="List this game in Open games">
            <input type="checkbox" data-op="privacy" ${room.public ? 'checked' : ''}>Anyone can join
          </label>` : ''}
        </div>
      </div>
      <div class="seats">${room.players.map((p) => playerRow(p, p.bot && host ? mini('remove:' + p.id, 'cross', 'Remove bot') : '')).join('')}
        ${!full && host ? btn('bot', icon('plus') + 'Add bot', 'empty') : ''}
      </div>
      <div class="settings">
        ${bots ? choices('Bot difficulty', 'level', levels, room.level, !host) : ''}
        ${choices('Rounds', 'rounds', roundOptions, roundOptions.indexOf(room.rounds), !host)}
      </div>
      ${host ? btn('start', 'Start game', 'primary wide').replace('<button', canStart ? '<button' : '<button disabled') : `<div class="waiting">Waiting for ${esc(owner.name)} to start…</div>`}
    </section>`
  }
  if (screen === 'result') {
    if (!main.querySelector('.scoreboard') || main.dataset.receipt !== String(room.result.id)) {
      main.dataset.receipt = room.result.id
      main.innerHTML = `<section class="panel results"><div class="scoreboard"></div>${roundReward(room, me)}<div class="result-actions"></div></section>`
    }
    renderScores(main.querySelector('.scoreboard'), room, me, playerRow)
    // Don't replace a button under a finger when another guest signals Ready.
    const controls = main.querySelector('.result-actions')
    const actions = resultActions()
    if (controls._html !== actions) {
      controls.innerHTML = actions
      controls._html = actions
    }
  }
}
function playerRow(p, end, award = '', portrait = dog(p.avatar)) {
  const crown = room.phase === 'result' ? room.winner : room.owner
  const ready = room.phase === 'result' && p.ready && p.online && p.id !== room.owner
  const check = ready ? `<span class="ready-check" role="img" aria-label="Ready">${icon('check')}</span>` : ''
  return `<div class="row player ${p.online ? '' : 'offline'}">${portrait}<span>${p.id === me ? `<b class="my-name">${esc(p.name)}</b>` : esc(p.name)}${award}</span>${p.id === crown ? icon('crown') : ''}${p.bot ? icon('bot') : ''}${check}<i></i>${end}</div>`
}
function renderList() {
  document.querySelector('#list').innerHTML =
    rooms
      .map((r) =>
        btn(
          'join:' + r.code,
          `${dog(r.avatar)}<span>${esc(r.name)}</span><i></i>${icon('people')} ${r.count}/4`,
          'row player plain',
        ),
      )
      .join('') ||
    `<div class="blank">${icon('people')}No open games yet</div>${btn('create', icon('plus') + 'Host a game', 'wide')}`
}
function resultActions() {
  const final = room.round === room.rounds
  if (room.owner === me) {
    if (!final) return btn('start', 'Next round', 'primary wide')
    const replay = room.players.length > 1
      ? btn('start', 'Play again', 'primary wide') : ''
    if (room.rival != null) return btn('start', 'Rematch', 'primary wide') + btn('roster', 'Choose rival', 'plain wide')
    const exit = local ? btn('leaveNow', 'Main menu', 'plain wide') : btn('lobby', 'Game setup', 'plain wide')
    const tally = room.result.podium ? '<div class="waiting tally" role="status">Adding up the final scores…</div>' : ''
    return tally + replay + exit
  }
  const host = room.players.find((p) => p.id === room.owner)
  const ready = room.players.find((p) => p.id === me).ready
  const action = ready
    ? `<button class="wide ready-done" disabled>${icon('check')} Ready!</button>`
    : btn('ready', 'Ready!', 'primary wide')
  return `${action}<div class="waiting" role="status">Waiting for ${esc(host.name)} to start ${final ? 'again' : 'the next round'}…</div>`
}
function popup(contents) {
  dialog.innerHTML = `<section class="panel">${mini('close', 'cross', 'Close')}${contents}</section>`
  if (!dialog.open) dialog.showModal()
}
function quickPlay(button) {
  const start = button.getBoundingClientRect()
  popup(`<h2>Play solo</h2>
    <div class="settings">
      ${choices('Opponents', 'bots', [1, 2, 3], Number(localStorage.bots || 3) - 1)}
      ${choices('Difficulty', 'difficulty', levels, Number(localStorage.level ?? 1))}
      ${choices('Rounds', 'soloRounds', roundOptions, 0)}
    </div>
    ${btn('deal', 'Deal!', 'wide primary')}`)
  // Align the second tap vertically and horizontally, even in landscape.
  const go = dialog.querySelector('[data-op="deal"]').getBoundingClientRect()
  const box = dialog.getBoundingClientRect()
  const align = (a, b, size, dimension, available) =>
    Math.max(0, Math.min(available - box[dimension], box[size] + a[size] - b[size] + (a[dimension] - b[dimension]) / 2))
  dialog.style.margin = '0'
  dialog.style.left = align(start, go, 'left', 'width', innerWidth) + 'px'
  dialog.style.top = align(start, go, 'top', 'height', innerHeight) + 'px'
}
dialog.addEventListener('close', () => {
  dialog.removeAttribute('style')
  if (screen === 'dash' && main.querySelector('.table')?.inert) openScreen('home')
})
function help() {
  if (screen === 'dash') return popup(`<h2>Daily Dash</h2>
    <p>Clear all 12 cards. Play onto the matching color, counting up by one. Tap a card and its pile, or drag.</p>
    <p>Timing starts on your first play and keeps running until you finish. Replay to race your best time on today’s deal.</p>
    ${btn('close', 'Got it', 'primary wide')}`)
  popup(`<h2>How to play</h2>
    <div class="guide" tabindex="0" role="region" aria-label="Game rules">
      ${!room && screen !== 'practice' ? btn('practice', 'Try a practice hand', 'primary wide') : ''}
      <p><strong>Everyone plays at once!</strong> Anyone can start a pile in the center with a 1. Add to anyone’s pile by counting up to 10 in the same color.</p>
      <div class="example" aria-hidden="true">${face(0)} → ${face(1)} → ${face(2)} … ${face(9)}</div>
      <h3>Score points and empty your Dogpile</h3>
      <p>Play as many cards as you can. The round ends as soon as someone empties their <strong>Dogpile</strong>, the pile on the far left.</p>
      <div class="guide-score">
        <b>+1</b> for each card you play in the center
        <b>−2</b> for each card left in your Dogpile
      </div>
      <p>Play one round or a Dog Bowl of three or five rounds. Most total points wins the Dog Bowl.</p>
      <h3>Race effects</h3>
      <p>Play to the center again within 1.65 seconds to build a streak. The faster rivals play to the center, the brighter their orange glow. It cools over 10 seconds. Rival Dogpile counts turn yellow at 3, bounce at 2 and show a checkered flag at 1. Switch off Race effects in Settings for a quieter board.</p>
      <h3>Making moves</h3>
      <div class="guide-hand" aria-hidden="true">
        <div>${face(0)}Dogpile</div>
        <div><div class="example">${face(24)}${face(15)}${face(29)}</div>Stacks</div>
        <div><div class="mini-stock back">${icon('turn')}</div>Fetch</div>
      </div>
      <p>Play the top card from your Dogpile or any of your three Stacks. Drag it, or tap it and then tap where it goes.</p>
      <p>Stuck? Swipe left or tap <strong>Fetch</strong> to flip three cards. You can play the top card.</p>
      <h3>Rearranging Stacks</h3>
      <p>On your Stacks, count <strong>down</strong> by one and alternate bones and paws.</p>
      <div class="example" aria-hidden="true">${face(7)} → ${face(16)} → ${face(25)}</div>
      <p>Empty Stacks refill from your Dogpile. Turn off <strong>Auto-fill stacks</strong> in Settings to leave them open. Tap an empty Stack or move a Dogpile card there to refill it.</p>
      <details class="install"><summary>Add to home screen</summary>
        <p><strong>iPhone:</strong> In Safari, tap Share, then choose Add to Home Screen.</p>
        <p><strong>Android:</strong> In Chrome, tap the three-dot menu, then choose Add to Home screen or Install app.</p>
      </details>
    </div>`)
}
function joinGame(code) {
  send('join', { code, preview: !localStorage.profile })
}
function edit(invitation) {
  const player = invitation || profile
  avatar = player.avatar
  const title = invitation ? `Join ${esc(invitation.host)}’s game` : 'Settings'
  popup(`<h2>${title}</h2><form id="edit" data-code="${invitation?.code || ''}"><div class="dogs">${[0, 1, 2, 3, 4, 5].map((n) => btn('dog:' + n, dog(n), 'plain ' + (avatar === n ? 'active' : ''), ['Shiba Inu', 'Great Dane', 'German Shepherd', 'Nora (Samoyed)', 'King Charles Spaniel', 'Bloodhound'][n])).join('')}</div>
    <input aria-label="Nickname" required maxlength="12" placeholder="Nickname" value="${esc(player.name)}" autocomplete="off">
    <div class="preferences">
      <label><input name="hints" type="checkbox" ${profile.hints !== false ? 'checked' : ''}><span>Hints<small>Glow on playable cards after 3 seconds</small></span></label>
      <label><input name="effects" type="checkbox" ${profile.effects !== false ? 'checked' : ''}><span>Race effects<small>Streaks, sparkles and rival badges</small></span></label>
      <label><input name="autoFill" type="checkbox" ${profile.autoFill !== false ? 'checked' : ''}><span>Auto-fill stacks<small>Fill empty stacks from your Dogpile</small></span></label>
    </div>
    <button class="primary wide">${invitation ? 'Join game' : 'Save'}</button></form>`)
}
const inviteLink = () => location.origin + '/?room=' + room.code
function qr() {
  const secure = location.protocol === 'https:' ? 1 : 0
  return `<img class="qr" alt="Scan to join game ${room.code}" src="/invite/${room.code}.svg?secure=${secure}">`
}
function shareButton() {
  return navigator.share ? btn('share', icon('share') + 'Share link') : btn('copy', icon('copy') + 'Copy link')
}
function inviteFriends() {
  popup(`<h2>Scan to join</h2>${qr()}
    <div class="invite-code">${room.code}</div>
    ${shareButton()}${navigator.share ? btn('copy', icon('copy') + 'Copy link', 'plain') : ''}`)
}
async function share() {
  const url = inviteLink()
  try {
    await navigator.share({ title: 'Zoomies', text: 'Join my Zoomies game!', url })
  } catch (e) {
    if (e.name !== 'AbortError') copy(url, 'Link')
  }
}
async function copy(value, label) {
  try {
    await navigator.clipboard.writeText(value)
    dialog.close()
    toast(label + ' copied')
    sound('copy')
  } catch {
    popup(`<h2>${label}</h2><input aria-label="${label}" readonly value="${esc(value)}">`)
    dialog.querySelector('input').select()
  }
}
// iOS can withhold audio activation until the tap completes, even when
// pointerdown fired. Capture touchend before a card handler changes the UI.
document.addEventListener('pointerdown', unlock, { passive: true })
document.addEventListener('touchend', unlock, { capture: true, passive: true })
dialog.addEventListener('cancel', (e) => {
  if (screen === 'paused') e.preventDefault()
})
function leaveGame() {
  if (local && screen === 'result' && room.round === room.rounds) return send('leave')
  if (screen === 'lobby' && room.owner === me) {
    if (room.solo) return send('leave')
    return popup(`<h2>Cancel game?</h2><p class="cancel-note">Everyone waiting will return to the main menu.</p>
      ${btn('cancelGame', 'Cancel game', 'primary wide')}${btn('close', 'Keep waiting', 'plain wide')}`)
  }
  popup(`<h2>${local ? 'Quit game?' : 'Leave game?'}</h2>${btn('leaveNow', local ? 'Quit' : 'Leave', 'wide primary')}`)
}
document.addEventListener('click', (e) => {
  unlock()
  if (screen === 'paused' && !e.target.closest('[data-op="resume"]')) return
  if (e.target === dialog) dialog.close()
  if (e.target === main || e.target === document.body) {
    if (screen === 'browse') openScreen('home')
    else if (screen === 'lobby' || (!main.inert && local && screen === 'result' && room.round === room.rounds)) leaveGame()
    return
  }
  const b = e.target.closest('button[data-op], input[data-op]')
  if (!b) return
  let [op, v] = b.dataset.op.split(':')
  sound('click')
  if ((op === 'create' || op === 'browse') && !navigator.onLine) {
    toast('Offline · Play solo and practice are available.')
    return
  }
  switch (op) {
    case 'dash':
    case 'practice':
    case 'browse':
    case 'home':
      openScreen(op)
      break
    case 'league':
    case 'roster':
      popup(leaguePage(room, me, op === 'roster'))
      break
    case 'race':
      if (canRace(+v, room)) {
        dialog.close()
        startLocal(LocalGame.challenge(profile, +v))
      }
      break
    case 'quick':
      quickPlay(b)
      break
    case 'bots':
    case 'soloRounds':
    case 'difficulty':
      for (const option of b.parentElement.children) {
        option.classList.toggle('active', option === b)
        option.setAttribute('aria-pressed', option === b)
      }
      break
    case 'deal': {
      const [bots, level, length] = Array.from(dialog.querySelectorAll('.active'), (el) => +el.dataset.op.split(':')[1])
      localStorage.bots = bots + 1
      localStorage.level = level
      dialog.close()
      startLocal(LocalGame.create(profile, { bots: bots + 1, level, rounds: roundOptions[length] }))
      break
    }
    case 'create':
      send('create', {
        public: !localStorage.privateRoom,
        level: Number(localStorage.hostLevel ?? 1),
        rounds: Number(localStorage.hostRounds ?? 3),
      })
      break
    case 'privacy':
      if (b.checked) delete localStorage.privateRoom
      else localStorage.privateRoom = '1'
      send('privacy')
      toast(b.checked ? 'Listed in Open games' : 'Invite only · Share the link or code')
      break
    case 'profile':
      edit()
      break
    case 'help':
      help()
      break
    case 'sound':
      if (localStorage.mute) {
        delete localStorage.mute
        unlock()
        sound('click')
      } else localStorage.mute = '1'
      syncMusic()
      header()
      break
    case 'close':
      dialog.close()
      break
    case 'invite':
      inviteFriends()
      break
    case 'share':
      share()
      break
    case 'code':
      copy(room.code, 'Game code')
      break
    case 'copy':
      copy(inviteLink(), 'Link')
      break
    case 'dog':
      avatar = +v
      dialog.querySelector('.active').classList.remove('active')
      b.classList.add('active')
      break
    case 'leave':
      leaveGame()
      break
    case 'leaveNow':
      send('leave')
      break
    case 'join':
      joinGame(v)
      break
    case 'five':
    case 'remove':
      send(op, { id: v })
      break
    case 'rounds':
      localStorage.hostRounds = roundOptions[v]
      send('rounds', { rounds: roundOptions[v] })
      break
    case 'level':
      localStorage.hostLevel = v
      send('level', { level: +v })
      break
    default:
      send(op)
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const value = e.target.querySelector('input').value.trim()
  if (e.target.id === 'edit') {
    const code = e.target.dataset.code
    if (code && !ready) return toast('Connecting… Please try again in a moment.')
    const { hints, effects, autoFill } = e.target.elements
    profile = { avatar, name: value || profile.name, hints: hints.checked, effects: effects.checked, autoFill: autoFill.checked }
    localStorage.profile = JSON.stringify(profile)
    if (ready) send('profile', profile)
    dialog.close()
    header()
    if (code) joinGame(code)
  } else joinGame(value)
})
openScreen('home')
networkStatus()
const saved = !invite && LocalGame.load()
if (saved) startLocal(saved)
else connect()
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // Private browsing or a partial download must not block a live game.
  })
}
