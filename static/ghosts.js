import { face } from './ui.js'

const angles = { left: 90, top: 180, right: -90 }
const seats = { 0: [], 1: ['top'], 2: ['left', 'right'], 3: ['left', 'top', 'right'] }
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function opponents(players, id) {
  const self = players.findIndex((p) => p.id === id)
  const others = [...players.slice(self + 1), ...players.slice(0, self)]
  return others.map((player, i) => ({ player, seat: seats[others.length][i] }))
}

// Animate the face backwards from its final layout box. For a live drag the
// wrapper tracks the pointer and the face can still be turning and growing.
function fly(target, source, angle, duration) {
  const from = source.getBoundingClientRect()
  const to = target.getBoundingClientRect()
  const x = from.left + from.width / 2 - (to.left + to.width / 2)
  const y = from.top + from.height / 2 - (to.top + to.height / 2)
  const preview = angle == null
  const width = angle === 180 ? from.width : from.height
  const pose = preview
    ? getComputedStyle(source.firstElementChild).transform
    : `rotate(${angle}deg) scale(${width / to.width})`
  const translate = `translate(${x}px, ${y}px)`
  const transform = pose === 'none' ? translate : `${translate} ${pose}`
  return target.animate(
    [
      { transform, opacity: preview ? 0.62 : 1, zIndex: 1 },
      { transform: 'none', opacity: 1, zIndex: 1 },
    ],
    { duration, easing: 'ease-out' },
  )
}

export class Ghosts {
  constructor(grid, id) {
    this.grid = grid
    this.id = id
    this.cards = new Map()
  }
  update(others, event) {
    this.seats = new Map(others.map(({ player, seat }) => [player.id, seat]))
    // Animate the real top card on acceptance, never a second copy. The server
    // can reassign an opening, and tap-to-play can skip the preview entirely.
    let landing
    if (event?.kind === 'move' && event.dst >= 3 && event.who !== this.id && !reduced()) {
      const target = this.grid.querySelector(`[data-dst="${event.dst}"] .face`)
      const g = this.cards.get(event.who)
      landing = g && g.src === event.src && g.card === event.card
        ? fly(target, g.el, null, 115)
        : this.launch(target, event.who, event.src, 210)
    }
    for (const id of this.cards.keys()) if (!this.seats.has(id)) this.hide(id)
    for (const { player: p } of others) this.show(p.id, p.online ? p.drag : null)
    return landing
  }
  launch(target, id, src, duration) {
    const seat = this.seats.get(id)
    const slot = this.grid.parentElement.querySelector(`.rival.${seat} [data-rival-src="${src}"]`)
    if (slot) return fly(target, slot, angles[seat], duration)
  }
  hide(id) {
    const g = this.cards.get(id)
    if (!g) return
    g.el.remove()
    this.cards.delete(id)
  }
  clear() {
    for (const id of this.cards.keys()) this.hide(id)
  }
  show(id, drag) {
    if (!this.seats?.has(id) || !drag || reduced()) {
      this.hide(id)
      return
    }
    const bot = drag.dst != null
    const cell = drag.dst - 3
    const x = bot ? ((cell % 4) + 0.5) * 25 : drag.x / 10
    const y = bot ? (Math.floor(cell / 4) + 0.5) * 25 : drag.y / 10
    const current = this.cards.get(id)
    if (current && current.card === drag.card && current.src === drag.src) {
      current.el.style.left = `${x}%`
      current.el.style.top = `${y}%`
      return
    }
    this.hide(id)
    const el = document.createElement('div')
    el.className = 'remote-card'
    el.setAttribute('aria-hidden', 'true')
    el.innerHTML = face(drag.card)
    el.style.left = `${x}%`
    el.style.top = `${y}%`
    this.grid.append(el)
    this.cards.set(id, { el, src: drag.src, card: drag.card })
    this.launch(el.firstElementChild, id, drag.src, bot ? drag.ms : 150)
  }
}
