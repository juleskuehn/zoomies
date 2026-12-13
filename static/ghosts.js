import { face } from './ui.js'

// Positions are relative to the shared grid, not the sender's screen. The
// player always sits at the bottom. Other seats wrap around in room order.
const origins = { left: [0, 50], top: [50, 0], right: [100, 50] }
const seats = { 1: ['top'], 2: ['left', 'right'], 3: ['left', 'top', 'right'] }

export function opponents(players, id) {
  const self = players.findIndex((p) => p.id === id)
  const others = [...players.slice(self + 1), ...players.slice(0, self)]
  return others.map((player, i) => ({ player, seat: seats[others.length][i] }))
}

export class Ghosts {
  constructor(grid, id) {
    this.grid = grid
    this.id = id
    this.cards = new Map()
  }
  update(others) {
    this.seats = new Map(others.map(({ player, seat }) => [player.id, origins[seat]]))
    for (const id of this.cards.keys()) if (!this.seats.has(id)) this.hide(id)
    for (const { player: p } of others) this.show(p.id, p.online ? p.drag : null)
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
    const seat = this.seats?.get(id)
    if (!seat || !drag || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.hide(id)
      return
    }
    const bot = drag.dst != null
    const cell = drag.dst - 3
    const x = bot ? ((cell % 4) + 0.5) * 25 : drag.x / 10
    const y = bot ? (Math.floor(cell / 4) + 0.5) * 25 : drag.y / 10
    let g = this.cards.get(id)
    if (!g || g.card !== drag.card) {
      this.hide(id)
      const el = document.createElement('div')
      el.className = 'remote-card'
      el.setAttribute('aria-hidden', 'true')
      el.innerHTML = face(drag.card)
      this.grid.append(el)
      g = { el, card: drag.card }
      this.cards.set(id, g)
      const [sx, sy] = seat
      const distance = Math.hypot(sx - x, sy - y) / 100
      // Longer reaches start sooner. Every bot still lands at its original
      // server deadline; the animation doesn't reserve the destination.
      const duration = bot ? Math.min(drag.ms, 130 + 185 * distance + Math.random() * 55) : 115
      el.style.left = `${x}%`
      el.style.top = `${y}%`
      el.animate(
        [
          { left: `${sx}%`, top: `${sy}%`, opacity: 0 },
          { opacity: 0.5, offset: 0.35 },
          { left: `${x}%`, top: `${y}%`, opacity: 0.38 },
        ],
        { duration, delay: bot ? drag.ms - duration : 0, fill: 'backwards', easing: 'ease-out' },
      )
    } else if (!bot) {
      g.el.style.left = `${x}%`
      g.el.style.top = `${y}%`
    }
  }
}
