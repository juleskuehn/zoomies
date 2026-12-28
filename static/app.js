import { introductions, partingWords } from './dialogue.js'
import { resultTrack } from './results-song.js'
import { dogs, portraits } from './shared/dogs.js'
import { RELAXED, roundOptions, suggestName } from './shared/game.js'
import { LocalGame } from './shared/local.js'
import { button as btn, icon, dog, esc, sound, unlock, soundtrack, raceTitle } from './ui.js'
import { newcomer, leagueButton, leaguePage, startDash, roundReward, canRace, groupRace, browsePair, nextPairButton } from './league.js'
import { Board } from './board.js'
import { parseChallenge } from './shared/dash.js'
import { dash } from './dash.js'
import { guided, companionTip } from './guided.js'
import { coach, speech, practice, stackTricks } from './practice.js'
import { renderScores, pawFive, finishBanner } from './results.js'

const main = document.querySelector('main'),
  bar = document.querySelector('header'),
  dialog = document.querySelector('dialog')
// Keep the suggestion across visits without skipping the first guest's profile prompt.
let profile = JSON.parse(localStorage.profile || 'null') || {
  name: localStorage.suggestedName ||= suggestName(), avatar: dogs.Nora.avatar,
}
// Ignore the retired Race effects preference and use the board default.
delete profile.effects
// Carry an existing effects-only preference over to the all-scenes switch.
profile.music ??= profile.roundMusic !== false
delete profile.roundMusic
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
let toastTimer, startTimer, avatar, friend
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
    toast(navigator.onLine ? 'Connecting… Try again shortly.' : 'Offline · Play solo or practice instead.')
  }
}
function clearStartTimer() {
  clearTimeout(startTimer)
  startTimer = null
}
let resultLock
function lockResults(locked, splashMs = 0) {
  clearTimeout(resultLock)
  main.inert = bar.inert = locked
  if (locked) {
    dialog.close()
    resultLock = setTimeout(() => lockResults(false), Math.max(1000, splashMs + 150))
  }
}
// Freeze bots before the OS suspends this tab. Returning
// to the page never sends resume: the player must tap Resume game.
function pauseInBackground() {
  if (screen === 'play' && room?.solo && (local || ready)) send('pause')
}
let musicTimer, playAt, resultMusic
let intro = ''
function syncMusic() {
  clearTimeout(musicTimer)
  if (document.hidden || !profile.music) return soundtrack(null)
  if (screen === 'home') return soundtrack('menu')
  if (screen === 'result') return soundtrack(resultMusic)
  if (screen === 'play') {
    const wait = playAt - performance.now()
    if (wait <= 0) return soundtrack(Math.min(...room.players.map(p => p.left)))
    musicTimer = setTimeout(syncMusic, wait)
  }
  soundtrack(null)
}
document.addEventListener('visibilitychange', () => {
  syncMusic()
  if (document.hidden) pauseInBackground()
})
window.addEventListener('pagehide', () => {
  clearTimeout(musicTimer)
  soundtrack(null)
  pauseInBackground()
})
window.addEventListener('pageshow', syncMusic)

// Only one transport can own the screen. Retire even a pending handshake
// before dealing locally, and don't reconnect until the player leaves.
function startLocal(game) {
  // Choosing local play from an offline invite must not make a later reload
  // skip the solo save or try to join the room when connectivity returns.
  if (invite) {
    invite = null
    const url = new URL(location)
    url.searchParams.delete('room')
    history.replaceState({}, '', url)
  }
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
// Match Bean to one local seat, not to a difficulty setting. The seat
// survives a reload, but a new deal or a second round retires him.
let beanTip
function withBean() {
  return local && room?.round === 1 && sessionStorage.beanSeat === me
}
function startSolo(settings) {
  startLocal(LocalGame.create(profile, settings))
  if (settings.level === RELAXED && localStorage.beanChill === 'ready') {
    sessionStorage.beanSeat = me
    localStorage.beanChill = 'done'
  }
}
function beanFinish() {
  if (!withBean()) return ''
  const won = room.winner === me
  const comfortable = won && room.players.every(p => p.id === me || p.left >= 3)
  const text = comfortable ? 'Nice work! Ready to try Easy?' : won ? 'You did it! First out!' : 'Good race! Keep going!'
  return `<div class="bean-finish">${coach}${text}</div>`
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
      toast('Your game is open in another tab.')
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
        if (!invite) toast('That game is no longer available.', 6000)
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
  if (m.five && (screen === 'result' || screen === 'lobby') && room.round === m.round) pawFive(m.five)
  if (m.motion && room?.round === m.round) board?.ghosts.show(m.motion, m.drag)
  if (m.race != null && room?.round === m.round) board?.winRace(m.race)
  if ('reject' in m) board?.reject(m.reject)
  if ('room' in m) {
    const previous = room
    room = m.room
    if (local && !room) {
      delete sessionStorage.beanSeat
      local = null
      connect()
    } else if (!local) {
      if (room) sessionStorage.roomCode = room.code
      else delete sessionStorage.roomCode
    }
    const next = room?.paused ? 'paused' : room?.phase || 'home'
    if (next !== 'play' && next !== 'paused') intro = ''
    if (next === 'play') playAt = performance.now() + room.delay
    // Choose once, before anyone can leave and change the finishing order.
    if (next === 'result' && (previous?.phase !== 'result' || previous.result.id !== room.result.id)) {
      resultMusic = resultTrack(room, me)
    }
    // Keep the latest Ready/seat update without cutting the celebration short.
    if (screen === 'finishing' && next === 'result' && room.result.id === previous?.result?.id) return
    if (next === 'result' && previous?.phase === 'play') {
      const landing = board?.update(room, m.hand, m.event)
      soundtrack(null)
      sound('win')
      const duration = board?.effects ? finishBanner(main, room, me, landing) : 0
      lockResults(true, duration)
      if (duration || landing) {
        board.destroy()
        board = null
        screen = 'finishing'
        const finish = () => {
          if (screen === 'finishing' && room?.result?.id === m.room.result.id) openScreen(next)
        }
        if (duration) setTimeout(finish, duration)
        else landing.finished.then(finish, finish)
        return
      }
    } else if (next === 'result' && (previous?.phase !== 'result' || previous.round !== room.round)) {
      lockResults(true)
    }
    if (screen !== next || next !== 'play') {
      openScreen(next)
      if (next === 'play') {
        // A paused countdown resumes the same conversation. Shuffles have
        // their own cue, and reconnecting mid-hand never starts a new one.
        if (!room.delay || room.shuffling) intro = ''
        else if (!previous?.paused || !intro) intro = introductions(room)
        board = new Board(main, send, me, { ...profile, count: m.hand.stacks.length, intro })
      }
    }
    if (next === 'play') {
      syncMusic()
      if (previous?.solo !== room.solo) header()
      board.update(room, m.hand, m.event)
      // The start or resume acknowledgement may arrive after the app switch.
      if (document.hidden && (previous?.phase !== 'play' || previous.paused || !previous.solo)) {
        pauseInBackground()
      }
    }
  }
}
const levels = ['Easy', '<span>Med<span class="medium-end">ium</span></span>', 'Hard', 'Chill']
function choices(label, op, list, active, disabled = false) {
  const ids = list === levels ? [RELAXED, 0, 1, 2] : list.keys()
  return `<div class="setting" role="group" aria-label="${label}"><span>${label}</span><div class="levels">${Array.from(ids, i =>
    btn(op + ':' + i, list[i], 'plain ' + (active === i ? 'active' : ''))
      .replace('<button', `<button aria-pressed="${active === i}" ${disabled ? 'disabled' : ''}`),
  ).join('')}</div></div>`
}
const mini = (op, key, title) => btn(op, icon(key), 'mini', title)
function header() {
  const companion = screen === 'play' && withBean()
    ? btn('askBean', coach + '<span>Ask Bean</span>', 'companion', 'Ask Bean') : ''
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
    (room?.players.length === 3 ? companion : '') +
    `<nav>${room?.players.length !== 3 ? companion : ''}${mini('sound', localStorage.mute ? 'mute' : 'sound', localStorage.mute ? 'Enable sound' : 'Mute sound')}${btn('help', '?', 'mini', screen === 'result' ? 'Scoring' : 'How to play')}</nav>`
}
function openScreen(next, variant = false) {
  if (next !== 'result' && main.inert) lockResults(false)
  const changed = screen !== next || next === 'dash' || next === 'tricks'
  if (changed) {
    dialog.close()
    board?.destroy()
    board = null
    window.scrollTo(0, 0)
  }
  if (next === 'paused' && screen !== 'play' && changed) main.replaceChildren()
  if (next !== 'dash') friend = null
  screen = next
  syncMusic()
  document.body.className = screen === 'practice' ? 'play practice' : screen === 'paused' ? 'play' : screen
  if (screen === 'dash') {
    const hard = variant
    document.body.className = hard ? 'play dash hard' : 'play dash'
    board = dash(main, profile, popup, hard, friend)
  }
  if (screen === 'tricks') {
    document.body.className = 'play tricks'
    board = stackTricks(main, profile, variant)
  }
  if (screen === 'guided' && changed) {
    document.body.className = 'play practice coaching-table'
    board = guided(main, profile)
  }
  if (screen === 'practice' && changed) board = practice(main, profile)
  header()
  const host = room?.owner === me
  if (screen === 'paused') {
    if (beanTip && withBean()) {
      const { src, dst, text, count } = beanTip
      beanTip = null
      main.querySelector(src == null ? '.wood' : `[data-src="${src}"]`)?.classList.add('coach')
      if (dst != null && (dst < count || room.lanes[dst - count])) main.querySelector(`[data-dst="${dst}"]`)?.classList.add('coach-target')
      dialog.innerHTML = `<section class="bean-pause">${speech(text)}${btn('resume', 'Resume', 'primary')}</section>`
      dialog.showModal()
      return
    }
    dialog.innerHTML = `<section class="panel"><h2>Game paused</h2>${
      local || ready ? btn('resume', 'Resume game', 'primary wide') : '<div class="waiting" role="status">Reconnecting…</div>'
    }</section>`
    if (!dialog.open) dialog.showModal()
  }
  if (screen === 'home')
    main.innerHTML = `<section class="welcome${changed ? ' slide-in' : ''}">
      <h1 aria-label="Zoomies"><picture>
        <source media="(prefers-reduced-motion: no-preference)" srcset="/static/art/logo-animated.png">
        <img alt="Zoomies" draggable="false" src="/static/art/logo.png">
      </picture></h1>
      <div class="menu">${btn('create', icon('plus') + 'Host a game', 'primary')}${btn('browse', icon('people') + 'Join a game')}${btn('quick', icon('paw') + 'Play solo', 'quick')}</div>
      ${newcomer() ? `<div class="learn-links">${btn('learn', coach + 'Learn to play', 'learn')}${leagueButton()}</div>` : leagueButton()}
    </section>`
  if (screen === 'browse') {
    main.innerHTML = `<section class="panel"><h2>Join a game</h2>
    <form id="join"><input aria-label="Game code" autocapitalize="characters" placeholder="Game code" maxlength="5" required autocomplete="off"><button class="primary">Join</button></form>
    <div class="scan-tip">Or scan the host’s QR code.</div>
    <h3 class="open-games">Open games</h3><div id="list"></div></section>`
    renderList()
  }
  if (screen === 'lobby') {
    const full = room.players.length === 4,
      bots = room.players.some((p) => p.bot)
    const canStart = room.players.length > 1 && room.players.every((p) => p.online)
    const owner = room.players.find((p) => p.id === room.owner)
    main.innerHTML = `<section class="panel setup">
      <div class="room-head" role="group" aria-label="Invite players">
        ${btn('invite', qr(), 'plain scan', 'Enlarge QR code')}
        <div class="links">
          ${shareButton()}
          ${btn('code', icon('copy') + room.code, 'plain code', 'Copy game code ' + room.code)}
        </div>
        ${host ? `<label class="privacy">
          <input type="checkbox" data-op="privacy" ${room.public ? 'checked' : ''}>List in “Open games”
        </label>` : ''}
      </div>
      <div class="seats">${room.players.map((p) => {
        const greet = !p.bot && p.online && p.id !== me
        const action = greet ? btn('five:' + p.id, icon('paw'), 'mini plain greet', 'Paw-five ' + esc(p.name)) :
          p.bot && host ? mini('remove:' + p.id, 'cross', 'Remove bot') : ''
        return playerRow(p, action)
      }).join('')}
        ${!full && host ? btn('bot', icon('plus') + 'Add bot', 'empty') : ''}
      </div>
      <div class="settings">
        ${bots ? choices('Speed', 'level', levels, room.level, !host) : ''}
        ${choices('Rounds', 'rounds', roundOptions, roundOptions.indexOf(room.rounds), !host)}
      </div>
      ${host ? btn('start', 'Start game', 'primary wide').replace('<button', canStart ? '<button' : '<button disabled') : `<div class="waiting">Waiting for ${esc(owner.name)} to start…</div>`}
    </section>`
  }
  if (screen === 'result') {
    if (!main.querySelector('.scoreboard') || main.dataset.receipt !== String(room.result.id)) {
      main.dataset.receipt = room.result.id
      const race = raceTitle(room)
      const farewell = local && !withBean() ? partingWords(room, me) : ''
      main.innerHTML = `<section class="panel results${race ? ' league-result' : ''}">${farewell}<div class="scoreboard"></div>${roundReward(room, me)}<div class="result-actions"></div></section>`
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
  return `<div data-seat="${p.id}" class="row player ${p.online ? '' : 'offline'}">${portrait}
    <div class="seat-name"><div class="name-line"><span${p.id === me ? ' class="my-name"' : ''}>${esc(p.name)}</span>${p.id === me ? '<small class="you-tag">You</small>' : ''}</div>${award}</div>${p.id === crown ? icon('crown') : ''}${check}<i></i>${end}</div>`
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
      ? btn(local ? 'quick' : 'start', 'Play again', 'primary wide') : ''
    if (room.pair != null) {
      return room.winner === me
        ? nextPairButton(room.pair, 'primary wide') + btn('start', 'Rematch', 'plain wide')
        : btn('start', 'Rematch', 'primary wide') + nextPairButton(room.pair, 'plain wide')
    }
    if (raceTitle(room)) return btn('start', 'Rematch', 'primary wide') + btn('roster', 'Choose rival', 'plain wide')
    const exit = local ? btn('leaveNow', 'Main menu', 'plain wide') : btn('lobby', 'Game setup', 'plain wide')
    const tally = room.result.podium ? '<div class="waiting tally" role="status">Adding up scores…</div>' : ''
    return tally + beanFinish() + replay + exit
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
function quickPlay() {
  // Replay edits a completed solo game, including the introductory Chill
  // round, without overwriting saved preferences until the player deals.
  const opponents = room ? room.players.length - 1 : Number(localStorage.bots || 2)
  const speed = room?.level ?? Number(localStorage.level ?? RELAXED)
  const length = room ? roundOptions.indexOf(room.rounds) : 0
  popup(`<div class="solo-title"><h2>Play solo</h2>
      ${!room && newcomer() ? btn('learn', coach + 'Learn to play', 'plain') : ''}</div>
    <div class="settings">
      ${choices('Opponents', 'bots', [1, 2, 3], opponents - 1)}
      ${choices('Speed', 'difficulty', levels, speed)}
      ${choices('Rounds', 'soloRounds', roundOptions, length)}
    </div>
    ${btn('deal', 'Deal!', 'wide primary')}`)
}
dialog.addEventListener('close', () => {
  if (screen === 'dash' && main.querySelector('.table')?.inert) openScreen('home')
})
function help() {
  if (screen === 'tricks') return popup(`<h2>Stack puzzles</h2>
    <p>Empty your Dogpile using only the Stacks.</p>
    <p>Go down one number and switch between paw and bone. Fill empty spots from your Dogpile.</p>
    ${btn('close', 'Got it', 'primary wide')}`)
  if (screen === 'dash') return popup(`<h2>Daily Dash</h2>
    <p>Clear all 12 cards. Match the color and go up one number.</p>
    <p>Your first move starts the clock.</p>
    ${btn('close', 'Got it', 'primary wide')}`)
  if (screen === 'result') {
    const race = raceTitle(room)
    return popup(`<h2>Scoring</h2>
      <p>${race ? 'Empty your Dogpile first to win the race.' : 'Empty your Dogpile first to win the race. You can also win on points with the highest score above zero.'}</p>
      <p>+1 for each card you play in the center<br>−2 for each card left in your Dogpile</p>
      ${room.rounds > 1 ? '<p>The highest total wins the Dog Bowl.</p>' : ''}`)
  }
  const learn = !room && screen !== 'practice' && screen !== 'guided'
  const install = !learn ? '' : `<details class="install"><summary>Add to home screen</summary>
    <p>iPhone: In Safari, tap Share → Add to Home Screen.</p>
    <p>Android: In Chrome, tap ⋮ → Add to Home screen or Install app.</p>
  </details>`
  popup(`<div class="guide">
    <h2>How to play</h2>
    ${learn ? `<div class="study">${btn('practice', coach + 'Start tutorial', 'primary', 'Start tutorial')}</div>` : ''}
    <dl>
      <dt>Goal</dt><dd>Be the first to empty your Dogpile! Everyone plays at once.</dd>
      <dt>Shared piles</dt><dd>Start a pile in the middle with a 1. Anyone can build it up to 10, one number at a time, matching the color.</dd>
      <dt>Fetch pile</dt><dd>Flip 3 cards at a time. Play the top card whenever you can.</dd>
      <dt>Stack piles</dt><dd>Build down by 1, alternating between bones and paws.</dd>
    </dl>
    ${install}
  </div>`)
}
function joinGame(code) {
  send('join', { code, preview: !localStorage.profile })
}
function edit(invitation) {
  const player = invitation || profile
  avatar = player.avatar
  const title = invitation ? `Join ${esc(invitation.host)}’s game` : 'Settings'
  const choices = portraits.map(({ breed, avatar: id }) =>
    `<button type="button" data-op="dog:${id}" class="plain${avatar === id ? ' active' : ''}"
      aria-pressed="${avatar === id}" aria-label="${esc(breed)}">${dog(id)}</button>`,
  ).join('')
  popup(`<h2 class="edit-title">${title}</h2>
    <form id="edit" data-code="${invitation?.code || ''}">
      <div class="dogs" role="group" aria-label="Choose your dog">${choices}</div>
      <input name="nickname" aria-label="Nickname" required maxlength="12" placeholder="Nickname" value="${esc(player.name)}" autocomplete="off">
      <div class="preferences">
        <label><input name="hints" type="checkbox" ${profile.hints !== false ? 'checked' : ''}>Hints</label>
        <label><input name="autoFill" type="checkbox" ${profile.autoFill !== false ? 'checked' : ''}>Auto-fill Stacks</label>
        <label><input name="music" type="checkbox" ${profile.music ? 'checked' : ''}>Music</label>
        ${typeof navigator.vibrate === 'function' ? `<label><input name="vibration" type="checkbox" ${localStorage.noVibration ? '' : 'checked'}>Vibration</label>` : ''}
      </div>
      <button class="primary wide">${invitation ? 'Join game' : 'Save'}</button>
    </form>`)
}
const inviteLink = () => location.origin + '/?room=' + room.code
function qr() {
  const secure = location.protocol === 'https:' ? 1 : 0
  return `<img class="qr" alt="Scan to join game ${room.code}" src="/invite/${room.code}.svg?secure=${secure}">`
}
function shareButton() {
  return btn('share', icon('share') + 'Share link')
}
function inviteFriends() {
  popup(`<h2>Scan to join</h2>${qr()}
    <div class="invite-code">${room.code}</div>
    ${navigator.share ? shareButton() : ''}${btn('copy', icon('copy') + 'Copy link', navigator.share ? 'plain' : '')}`)
}
async function share() {
  const url = inviteLink()
  if (!navigator.share) return copy(url, 'Link')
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
    return popup(`<h2>Cancel game?</h2><p class="cancel-note">Everyone will return to the menu.</p>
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
    else if (screen === 'lobby' || (!main.inert && local && screen === 'result' && room.round === room.rounds && !room.result.podium)) leaveGame()
    return
  }
  const b = e.target.closest('button[data-op], input[data-op]')
  if (!b) return
  let [op, v] = b.dataset.op.split(':')
  sound('click')
  if ((op === 'create' || op === 'browse') && !navigator.onLine) {
    toast('Offline · Play solo or practice instead.')
    return
  }
  switch (op) {
    case 'dash':
      openScreen(op, friend?.hard ?? startDash())
      break
    case 'tricks':
      if (!room) openScreen(op, +v)
      break
    case 'askBean':
      if (withBean() && !board.locked()) {
        beanTip = { ...companionTip(board.h, room.lanes), count: board.count }
        send('pause')
      }
      break
    case 'relaxed':
      if (screen === 'guided') startSolo({ bots: 2, level: RELAXED, rounds: 1 })
      break
    case 'guided':
      if (!room) openScreen(op)
      break
    case 'learn':
      if (!room) openScreen('practice')
      break
    case 'practice':
    case 'browse':
    case 'home':
      openScreen(op)
      break
    case 'skill':
      for (const skill of b.parentElement.children) skill.setAttribute('aria-pressed', skill === b)
      b.closest('.skills').querySelector('p').textContent = b.dataset.tip
      break
    case 'league':
    case 'today':
    case 'progress':
    case 'roster':
      popup(leaguePage(room, me, op))
      dialog.querySelector('.park-nav .active').focus({ preventScroll: true })
      break
    case 'browsePair':
      browsePair(b, +v, room)
      break
    case 'monty':
    case 'pair': {
      const race = groupRace(op === 'monty' ? op : +v, room)
      if (!race) return popup(leaguePage(room, me, 'roster'))
      dialog.close()
      startLocal(LocalGame.challenge(profile, race))
      break
    }
    case 'race':
      if (canRace(+v, room)) {
        dialog.close()
        startLocal(LocalGame.challenge(profile, +v))
      }
      break
    case 'quick':
      quickPlay()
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
      startSolo({ bots: bots + 1, level, rounds: roundOptions[length] })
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
      toast(b.checked ? 'Listed in Open games' : 'Invite only · Send a link or code')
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
    case 'dog': {
      avatar = +v
      for (const option of b.parentElement.children) {
        option.classList.toggle('active', option === b)
        option.setAttribute('aria-pressed', option === b)
      }
      break
    }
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
    if (code && !ready) return toast('Connecting… Try again shortly.')
    const { nickname, hints, autoFill, music, vibration } = e.target.elements
    // An invitation may replace a duplicate suggestion with a new one.
    if (code && value === nickname.defaultValue) localStorage.suggestedName = value
    else if (value !== localStorage.suggestedName) delete localStorage.suggestedName
    profile = { avatar, name: value || profile.name, hints: hints.checked, music: music.checked, autoFill: autoFill.checked }
    if (vibration?.checked) delete localStorage.noVibration
    else if (vibration) localStorage.noVibration = '1'
    localStorage.profile = JSON.stringify(profile)
    syncMusic()
    if (ready) send('profile', profile)
    dialog.close()
    header()
    if (code) joinGame(code)
  } else joinGame(value)
})
openScreen('home')
networkStatus()
const saved = !invite && LocalGame.load()
function openChallenge() {
  if (room || invite || sessionStorage.roomCode || screen !== 'home' || !location.hash.startsWith('#dash=')) return
  const challenge = parseChallenge(location.hash)
  history.replaceState({}, '', location.pathname)
  if (!challenge) return toast('That Dash link is incomplete or out of date.')
  friend = challenge
  openScreen('dash', friend.hard)
}
window.addEventListener('hashchange', openChallenge)
if (saved) startLocal(saved)
else {
  openChallenge()
  connect()
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // Private browsing or a partial download must not block a live game.
  })
}
