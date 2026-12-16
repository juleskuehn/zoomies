import { face, rank } from './ui.js'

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
  const to = target.parentElement.getBoundingClientRect()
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
      { transform, zIndex: 1 },
      { transform: 'none', zIndex: 1 },
    ],
    { duration, easing: 'ease-out' },
  )
}

function settle(target, previous, flight) {
  const pile = target.parentElement
  const halo = () => pile.animate([
    { boxShadow: '0 0 0 0 #fff4ad00' },
    { boxShadow: '0 0 .12em .06em #fff4adcc', offset: .2 },
    { boxShadow: '0 0 .18em .15em #fff4ad00' },
  ], { duration: 250, easing: 'ease-out' })
  if (!flight) return halo()

  // Keep the old rank on the felt until contact. Clone only its artwork,
  // not a still-running animation from a rapid preceding play.
  const under = previous?.cloneNode(true)
  if (under) {
    under.classList.add('under')
    under.setAttribute('aria-hidden', 'true')
    pile.append(under)
  }
  flight.onfinish = () => {
    under?.remove()
    if (target.isConnected) halo()
  }
}

export class Ghosts {
  constructor(grid, id, targets, count) {
    this.count = count
    this.targets = targets
    this.grid = grid
    this.id = id
    this.cards = new Map()
  }
  update(others, event, previous) {
    this.seats = new Map(others.map(({ player, seat }) => [player.id, seat]))
    // Animate the real top card on acceptance, never a second copy. The server
    // can reassign an opening, and tap-to-play can skip the preview entirely.
    let landing
    if (event?.kind === 'move' && event.dst >= this.count && event.who !== this.id && !reduced()) {
      const target = this.grid.querySelector(`[data-dst="${event.dst}"] .face`)
      const g = this.cards.get(event.who)
      if (!g || g.src !== event.src || g.card !== event.card) {
        landing = this.launch(target, event.who, event.src, 210)
      } else if (g.dst === event.dst) {
        // Same size and center: transfer the running flight, including its
        // clock. If already there, don't animate the face a second time.
        if (g.flight && g.flight.currentTime < g.flight.effect.getTiming().duration) {
          landing = g.flight
          landing.effect.target = target
        }
      } else {
        // A redirected drag or a 1 assigned to another opening.
        landing = fly(target, g.el, null, 115)
      }
      settle(target, previous, landing)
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
    // Bots send a destination. Humans send sampled finger positions, which
    // can be far from the center even on the final sample. Aim at the pile,
    // not the finger. With duplicate legal piles wait for an actual choice.
    let dst = drag.dst
    if (dst == null && rank(drag.card) > 1) {
      const choices = this.targets(drag.card)
      const col = Math.min(3, Math.floor(drag.x / 250))
      const row = Math.min(3, Math.floor(drag.y / 250))
      const hovered = this.count + row * 4 + col
      dst = choices.length === 1 ? choices[0] : hovered
      if (!choices.includes(dst)) return this.hide(id)
    }
    const cell = dst - this.count
    const x = dst == null ? drag.x / 10 : ((cell % 4) + 0.5) * 25
    const y = dst == null ? drag.y / 10 : (Math.floor(cell / 4) + 0.5) * 25
    const current = this.cards.get(id)
    const same = current && current.card === drag.card && current.src === drag.src
    if (same && current.dst === dst) {
      if (dst == null) {
        current.el.style.left = `${x}%`
        current.el.style.top = `${y}%`
      }
      return
    }
    const el = document.createElement('div')
    el.className = dst == null ? 'remote-card free' : 'remote-card'
    el.setAttribute('aria-hidden', 'true')
    el.innerHTML = face(drag.card)
    el.style.left = `${x}%`
    el.style.top = `${y}%`
    this.grid.append(el)
    const flight = same
      ? fly(el.firstElementChild, current.el, null, 100)
      : this.launch(el.firstElementChild, id, drag.src, drag.ms ?? 150)
    this.hide(id)
    this.cards.set(id, { el, src: drag.src, card: drag.card, dst, flight })
  }
}
