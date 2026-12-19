import { Tracker } from './music.js'
import { color, rank } from './shared/engine.js'
export { color, rank }
const shapes = {
  stack: 'M0 1h11v2H2v9H0zM4 5h12v10H4zM6 7v6h8V7z',
  bolt: 'M7 0h7l-5 6h5L4 16l2-7H2z',
  pause: 'M2 1h4v14H2zM10 1h4v14h-4z',
  plus: 'M6 1h4v5h5v4h-5v5H6v-5H1V6h5z',
  back: 'M6 1h3v2H7v2H5v1h11v4H5v1h2v2h2v2H6v-2H4v-2H2V9H0V7h2V5h2V3h2z',
  cross:
    'M2 1h2v2h2v2h4V3h2V1h2v2h2v2h-2v2h-2v2h2v2h2v2h-2v2h-2v-2h-2v-2H6v2H4v2H2v-2H0v-2h2V9h2V7H2V5H0V3h2z',
  edit: 'M11 1h2v1h1v1h1v2h-2v1h-1L9 3V2h2zM8 4l4 4-7 7H1v-4zm-5 7v2h2v-1H4v-1z',
  sound:
    'M0 6h3V5h1V4h1V3h1V2h2v12H6v-1H5v-1H4v-1H3v-1H0zM10 5h1v1h1v4h-1v1h-1zM12 2h1v1h1v1h1v2h1v4h-1v2h-1v1h-1v1h-1v-2h1V4h-1z',
  mute: 'M0 6h3V5h1V4h1V3h1V2h2v12H6v-1H5v-1H4v-1H3v-1H0zM10 5h2v2h2V5h2v2h-2v2h2v2h-2V9h-2v2h-2V9h2V7h-2z',
  people:
    'M6 1h4v1h1v4h-1v1H6V6H5V2h1zM1 4h3v3h1v1H1V7H0V5h1zM12 4h3v1h1v2h-1v1h-4V7h1zM6 8h4v1h1v1h1v5H4v-5h1V9h1zM1 9h3v1H3v4H0v-4h1zM12 9h3v1h1v4h-3v-4h-1z',
  share: 'M7 0h2v1h1v1h1v1h1v2H9v6H7V5H4V3h1V2h1V1h1zM1 6h4v2H3v6h10V8h-2V6h4v10H1z',
  copy: 'M1 1h10v2H3v8H1zM5 5h10v10H5zM7 7v6h6V7z',
  paw: 'M1 5h2v1h1v3H1V8H0V6h1zM5 1h2v1h1v3H7v1H5V5H4V2h1zM10 1h2v1h1v3h-1v1h-2V5H9V2h1zM14 5h2v4h-3V6h1zM6 7h5v2h1v1h2v4h-1v1H9v-1H7v1H3v-1H2v-4h2V9h2z',
  bone: 'M9 1h3v1h1v1h2v1h1v3h-1v1h-4v1h-1v1H9v1H8v4H7v1H4v-1H3v-2H1v-1H0V9h1V8h4V7h1V6h1V5h1V2h1z',
  crown: 'M0 3h2v2h2v2h1V5h1V3h1V1h2v2h1v2h1v2h1V5h2V3h2v5h-1v4H1V8H0zM1 13h14v2H1z',
  lock: 'M4 1h8v2h1v4h2v8H1V7h2V3h1zM6 3v1H5v3h6V4h-1V3zM7 9v4h2V9z',
  check: 'M0 7h3v2h2v1h1V8h2V6h2V4h2V2h3v3h-1v2h-2v2h-2v2H8v2H6v1H4v-2H2v-2H0z',
  ticket: 'M0 3h16v4h-2v2h2v4H0V9h2V7H0zM5 5v6h6V5z',
  turn: 'M5 1h7v1h2v2h1v2h1v4h-3V6h-1V5h-2V4H5v2L0 3l5-3zM11 15H4v-1H2v-2H1v-2H0V7h3v3h1v1h2v1h5v-2l5 3-5 3z',
}
export const icon = (key) =>
  `<svg class="icon ${key}" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${shapes[key]}"></path></svg>`
export const dog = (id) => `<img class="dog" draggable="false" alt="" src="/static/art/dog${id}.png">`
// Attach the role to the portrait, not the (possibly repeated or truncated) name.
export function seatDog(player, me, portrait = dog(player.avatar)) {
  const label = player.id === me ? 'You' : player.bot ? 'Bot' : ''
  return label ? `<span class="seat-dog">${portrait}<small class="seat-tag ${label.toLowerCase()}">${label}</small></span>` : portrait
}
export const esc = (text) =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export const button = (op, label, cls = '', title = '') =>
  `<button type="button" data-op="${op}" class="${cls}" ${title ? `aria-label="${title}" title="${title}"` : ''}>${label}</button>`
export const signedPoints = (points) => points > 0 ? `+${points}` : String(points)
export const symbol = (c) => icon(color(c) % 2 ? 'paw' : 'bone')
export const colors = ['Red', 'Yellow', 'Blue', 'Green']
export const face = (c) => `<div class="face c${color(c)}"><b${rank(c) === 6 ? ' class="six"' : ''}>${rank(c)}</b>${symbol(c)}</div>`
export const cardName = (c) => `${colors[color(c)]} ${rank(c)}`
let ctx
function ensureAudio() {
  if (!ctx) {
    ctx = new AudioContext()
    ctx.addEventListener('statechange', updatePlayer)
  }
}
export function unlock() {
  if (localStorage.mute || !window.AudioContext) return
  ensureAudio()
  // WebKit can also interrupt an already-running context on backgrounding.
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
    ctx.resume().catch(() => {}) // Retry on the next user gesture if activation was denied.
  }
}

// The effects and tracker share the same mobile audio unlock.
let music, track
function updatePlayer() {
  if (track && !localStorage.mute && ctx?.state === 'running') {
    music ||= new Tracker(ctx)
    music.start(track === 'menu' ? null : track)
  } else music?.stop(!document.hidden && !localStorage.mute && ctx?.state === 'running')
}
// 'menu', the smallest public Dogpile count, or null for silence.
export function soundtrack(next) {
  track = next
  if (next && !localStorage.mute && window.AudioContext) ensureAudio()
  updatePlayer()
}

// Reuse a short patch of noise. A broad filter keeps the paper unpitched;
// vary the starting point so repeated draws don't sound identical.
let paper
function rustle(hz, level, attack, duration) {
  if (!paper) {
    paper = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate)
    const samples = paper.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  }
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  const t = ctx.currentTime
  source.buffer = paper
  filter.type = 'bandpass'
  filter.Q.value = 0.8
  filter.frequency.setValueAtTime(hz, t)
  filter.frequency.exponentialRampToValueAtTime(hz * 0.45, t + duration)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(level, t + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start(t, Math.random() * (paper.duration - duration), duration)
}
export function sound(name) {
  if (!ctx || localStorage.mute) return
  if (name === 'draw') return rustle(1400, 0.025, 0.009, 0.09)
  if (name === 'play') return rustle(350, 0.078, 0.006, 0.075)
  const notes = {
    click: [490],
    combo0: [659, 880],
    combo1: [784, 988],
    combo2: [880, 1109],
    combo3: [988, 1319],
    ten: [659, 988, 1319],
    win: [523, 659, 784, 1047],
    race: [880, 1109, 1319],
    miss: [370, 220],
    start: [392, 523],
    beep: [659],
    whistle: [392],
    copy: [790],
  }[name]
  notes.forEach((hz, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + i * (name === 'win' ? 0.1 : 0.05)
    const length = name === 'click' ? 0.075 : name === 'whistle' ? 0.56 : 0.18
    osc.type = name === 'miss' ? 'triangle' : 'sine'
    osc.frequency.setValueAtTime(hz, t)
    if (name === 'miss') osc.frequency.exponentialRampToValueAtTime(88, t + 0.1)
    gain.gain.setValueAtTime(0.0001, t)
    if (name === 'whistle') {
      // One breath: scoop up quickly, then slide back down before fading.
      osc.frequency.exponentialRampToValueAtTime(1568, t + .12)
      osc.frequency.exponentialRampToValueAtTime(392, t + .5)
      gain.gain.linearRampToValueAtTime(.055, t + .025)
      gain.gain.linearRampToValueAtTime(.035, t + .12)
      gain.gain.linearRampToValueAtTime(.03, t + .49)
    } else {
      const volume = name === 'beep' ? .055 : name === 'race' ? .065 : .085
      gain.gain.exponentialRampToValueAtTime(volume, t + .009)
      if (name === 'beep') gain.gain.setValueAtTime(volume, t + .07)
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + length + 0.02)
  })
}
export function buzz(pattern) {
  if (!localStorage.noVibration) navigator.vibrate?.(pattern)
}
