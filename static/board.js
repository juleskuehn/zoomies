import { RUN_MS } from './shared/game.js'
import { canStack, targets } from './shared/engine.js'
import { Ghosts, opponents } from './ghosts.js'
import { icon, dog, face, esc, color, rank, cardName, sound, buzz } from './ui.js'
const $ = (s) => document.querySelector(s)
const srcEl = (i) => $(`[data-src="${i}"]`)
const dstEl = (i) => $(`[data-dst="${i}"]`)
const top = (h, i) => (i < h.stacks.length ? h.stacks[i].at(-1) : i === h.stacks.length ? h.reserve : h.discard)
const cells = Array.from({ length: 16 }, (_, i) => i)
function paint(el, html) {
  if (el._value !== html) {
    el.innerHTML = html
    el._value = html
  }
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
function pulse(el, frames, time = 320) {
  if (reduced()) return
  el?.animate(frames, { duration: time, easing: 'ease-out' })
}
function burst(el, kind) {
  if (reduced()) return
  const r = el.getBoundingClientRect()
  const miss = kind === 'poof'
  const count = kind === 'play' ? 4 : 9
  for (let i = 0; i < count; i++) {
    const star = document.createElement('div'),
      angle = (2 * Math.PI * i) / count
    star.className = `spark ${kind}`
    if (kind === 'ten' && i % 2) {
      star.innerHTML = icon('bone')
      star.firstElementChild.style.transform = `rotate(${angle}rad)`
    }
    document.body.append(star)
    const pos = (n) =>
      `translate(${r.left + r.width / 2 + Math.cos(angle) * r.width * n}px,${r.top + r.height / 2 + Math.sin(angle) * r.height * n}px) translate(-50%,-50%)`
    star.animate(
      [
        { transform: pos(0.22) + ' scale(.3)' },
        { transform: pos(0.62) },
        { transform: pos(miss ? 0.85 : 1) + ' scale(0)', opacity: 0 },
      ],
      { duration: miss ? 220 : 380 },
    ).onfinish = () => star.remove()
  }
}
// Both an already-visible miss and a late WebSocket rejection return from
// the release point. Never move or disable the real card in the hand.
function rebound(card, from, slot) {
  if (reduced() || !from || !slot) return
  const to = slot.getBoundingClientRect(),
    ghost = document.createElement('div')
  ghost.className = 'flying returning'
  ghost.style.width = to.width + 'px'
  ghost.innerHTML = face(card)
  document.body.append(ghost)
  const start = `translate(${from.left + (from.width - to.width) / 2}px,${from.top + (from.height - to.height) / 2}px)`
  ghost.animate(
    [
      { transform: start + ' rotate(4deg)', filter: 'brightness(1.6)' },
      { transform: start + ' scale(.4) rotate(-12deg)', offset: 0.3 },
      { transform: `translate(${to.left}px,${to.top}px)`, opacity: 0.35 },
    ],
    { duration: 245, easing: 'ease-out' },
  ).onfinish = () => ghost.remove()
}
const badge = (n) => `<span class="count-badge">${n}</span>`
function rivalHand(p, monty) {
  // In the trio everyone is a Monty. Keep the distinguishing word on narrow seats.
  const name = monty ? p.name.split(' ')[0] : p.name
  // Dogpile, Stacks, flipped card and Fetch deck in local hand order.
  const count = p.cards.length - 2
  const cards = [count, ...Array(count).keys(), count + 1]
    .map((i) => {
      const c = p.cards[i]
      return `<div class="mini-slot" data-rival-src="${i}" aria-label="${c == null ? 'Empty' : cardName(c)}">${c == null ? '' : face(c)}</div>`
    })
    .join('')
  return `<div class="rival-tag${monty ? ' monty' : ''}">${dog(p.avatar)}<span>${esc(name)}</span><strong aria-label="${p.left} left in Dogpile">${p.left}</strong></div>
    <div class="rival-cards">${cards}<div class="mini-stock back" aria-label="Fetch · ${p.wood} left">${p.wood}</div></div>`
}

// Fan the packet over the thumb. A swipe scrubs the same path as a tap;
// only reveal the new top face once the draw has been confirmed.
function fetchPacket(available) {
  const packet = document.createElement('div')
  packet.className = 'fetch-packet'
  packet.setAttribute('aria-hidden', 'true')
  const count = Math.min(3, available)
  packet.innerHTML = `<div class="back">${icon('turn')}</div>`.repeat(count)
  $('.stock').append(packet)
  const duration = 185
  const flight = (el, layer, front = false) => {
    const frames = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12
      const arc = 4 * t * (1 - t)
      const x = (front ? 1 : 0) - t + layer * .075 * arc
      const y = (-38 + layer * 6) * arc
      const angle = (front ? 180 : 0) - 180 * t + layer * 10 * arc
      return { transform: `translate(calc((100% + var(--gap)) * ${x}), ${y}%) rotateY(${angle}deg)` }
    })
    return el.animate(frames, { duration, easing: 'cubic-bezier(.3,.2,.7,.8)', fill: 'both' })
  }
  const backs = Array.from(packet.children, (el, i) => flight(el, count - 1 - i))
  return {
    pull(fraction) {
      const time = Math.min(1, Math.max(0, fraction)) * duration * .44
      for (const back of backs) {
        back.pause()
        back.currentTime = time
      }
    },
    turn(incoming) {
      const front = flight(incoming, 0, true)
      front.currentTime = backs[0].currentTime
      for (const back of backs) back.play()
      return front
    },
    remove: () => packet.remove(),
  }
}

// A lone play is faint. Three quick plays light up the whole seat. Sample
// the decay curve once on a play; let the browser interpolate opacity.
const HEAT_MS = 10000
function heatCurve(plays, now) {
  const steps = 20
  return Array.from({ length: steps + 1 }, (_, i) => {
    const time = now + i * HEAT_MS / steps
    const load = plays.reduce((sum, t) => sum + Math.max(0, 1 - (time - t) / HEAT_MS), 0)
    return { opacity: 1 - Math.exp(-.23 * load * load) }
  })
}

export class Board {
  constructor(main, send, id, { hints = true, autoFill = true, effects = true, centerOnly = false, count = 3, intro = '' } = {}) {
    this.count = count
    this.centerOnly = centerOnly
    this.effects = effects
    this.heat = new Map()
    this.showHints = hints
    this.autoFill = autoFill
    this.id = id
    this.send = send
    this.main = main
    this.ctrl = new AbortController()
    this.hints = new Map()
    main.innerHTML = `<section class="table${count === 5 && !centerOnly ? ' duel' : ''}"><div class="arena"><div class="rivals"></div>
      <div class="lanes" aria-label="Shared table">${cells.map((i) => `<button class="lane" data-dst="${i + count}"><div class="pile"></div></button>`).join('')}</div></div>
      <div class="hand">
        <button class="slot reserve" data-src="${count}"></button>
        <div class="stacks" role="group" aria-labelledby="stack-label">
          ${[...Array(count).keys()].map((i) => `<button class="slot" data-src="${i}" data-dst="${i}"></button>`).join('')}
          <span id="stack-label">Stacks</span>
        </div>
        <div class="stock"><button class="slot discard" data-src="${count + 1}"></button><button class="wood" aria-label="Fetch three"></button></div>
      </div>
    </section><div class="countdown">${intro ? `<div class="introductions">${intro}</div>` : ''}<b></b></div>`
    this.ghosts = new Ghosts(main.querySelector('.lanes'), this.id, (card) => targets(card, this.room.lanes, count), count)
    const on = (el, name, cb) => el.addEventListener(name, cb, { signal: this.ctrl.signal })
    on(main, 'pointerdown', (e) => this.down(e))
    on(window, 'pointermove', (e) => this.move(e))
    on(window, 'pointerup', (e) => this.up(e))
    on(window, 'pointercancel', () => this.cancel())
    on(window, 'blur', () => this.cancel())
    on(main, 'click', (e) => {
      if (e.detail || this.locked()) return
      const b = e.target.closest('button')
      if (!b) return
      if (b.classList.contains('wood')) this.draw()
      else if (b.classList.contains('open-stack')) this.fillStack(+b.dataset.dst)
      else if (this.legal(this.destination(b))) this.drop(this.destination(b))
      else this.select(+b.dataset.src)
    })
  }
  destroy() {
    this.reset()
    this.ctrl.abort()
    clearInterval(this.timer)
    for (const hint of this.hints.values()) clearTimeout(hint.timer)
  }
  reset() {
    for (const { fade } of this.heat.values()) fade.cancel()
    this.heat.clear()
    this.main.querySelector('.combo')?.remove()
    this.endFetch?.()
    this.ghosts.clear()
    this.pending = false
    this.clear()
  }
  locked() {
    return performance.now() < this.start || this.pending
  }
  update(room, h, event) {
    // A move from a Stack that also decreased the Dogpile refilled that slot.
    // Practice updates the same hand object in place, so remember the old count.
    const refill = event?.kind === 'move' && event.who === this.id && event.src < this.count &&
      this.dogpileLeft === h.left + 1
    this.dogpileLeft = h.left
    const prior = this.room
    this.room = room
    this.h = h
    if (this.selected && top(h, this.selected.src) !== this.selected.card) this.cancel()
    if (!this.start || event?.kind === 'shuffle') {
      clearInterval(this.timer)
      let overlay = this.main.querySelector('.countdown')
      if (!overlay) {
        overlay = document.createElement('div')
        overlay.className = 'countdown'
        this.main.append(overlay)
      }
      if (room.shuffling) {
        this.reset()
        overlay.classList.add('shuffle')
        overlay.setAttribute('role', 'status')
        sound('draw')
      }
      this.start = performance.now() + room.delay
      let lastCount
      const update = () => {
        const left = Math.ceil((this.start - performance.now()) / 1000)
        if (left <= 0) {
          clearInterval(this.timer)
          overlay.remove()
          if (room.shuffling) sound('start')
          else if (lastCount) sound('whistle')
          return
        }
        if (left === lastCount) return
        lastCount = left
        if (!room.shuffling) sound('beep')
        // Update just the digit so the portraits keep blinking across beats.
        if (room.shuffling) paint(overlay, `<div>Shuffling everyone’s Fetch pile…<b>${left}</b></div>`)
        else overlay.querySelector('b').textContent = left
      }
      this.timer = setInterval(update, 65)
      update()
    }
    const rivals = opponents(room.players, this.id)
    const arena = $('.arena')
    arena.classList.toggle('sides', rivals.length >= 2)
    arena.classList.toggle('across', rivals.length !== 2)
    paint($('.rivals'), rivals.map(({ seat, player }) => `
      <div class="rival ${seat}" data-seat-id="${esc(player.id)}">
        <div class="momentum" aria-hidden="true"></div><div class="rival-info"></div>
      </div>`).join(''))
    for (const { player, seat } of rivals) {
      const el = arena.querySelector(`.rival.${seat}`)
      el.classList.toggle('offline', !player.online)
      el.classList.toggle('last-card', player.left === 1)
      el.classList.toggle('low', this.effects && player.left > 1 && player.left <= 3)
      el.classList.toggle('two-left', this.effects && player.left === 2)
      el.classList.toggle('gauges', this.effects)
      paint(el.querySelector('.rival-info'), rivalHand(player, room.monty))
      if (this.effects) this.rivalCues(el, player, prior, event)
      if (event?.kind === 'draw' && event.who === player.id) {
        pulse(
          el.querySelector('.mini-slot:nth-last-child(2) .face'),
          [{ transform: 'translate(100%, 0) rotateY(90deg)' }, { transform: 'translate(50%, -30%) rotateY(45deg)' }, { transform: 'none' }],
          185,
        )
      }
    }
    const previous = event?.kind === 'move' && event.dst >= this.count && event.who !== this.id
      ? dstEl(event.dst).querySelector('.face')
      : null
    for (const i of cells) {
      const lane = dstEl(i + this.count),
        value = room.lanes[i],
        c = value - 1
      lane.classList.toggle('bare', !value)
      lane.classList.toggle('deep', value !== 0 && rank(c) > 1)
      const closed = value !== 0 && rank(c) === 10
      lane.disabled = closed
      lane.tabIndex = value && !closed ? 0 : -1
      lane.setAttribute('aria-label', closed ? `${cardName(c)} · Closed pile` : value ? cardName(c) : 'Open pile')
      const pile = lane.querySelector('.pile')
      const markup = value ? face(c) : ''
      if (!closed || !pile.querySelector('.closed-back')) paint(pile, markup)
      if (closed && !pile.querySelector('.closed-back')) {
        const front = pile.firstElementChild
        front.insertAdjacentHTML('beforeend', `<div class="back closed-back">${icon('lock')}</div>`)
        if (event?.kind === 'move' && event.dst === i + this.count && !reduced()) {
          front.lastElementChild.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 215, duration: 155, fill: 'backwards' })
        }
      }
    }
    const landing = this.ghosts.update(rivals, event, previous)
    for (const i of h.stacks.keys()) {
      const stack = h.stacks[i]
      srcEl(i).classList.toggle('open-stack', !stack.length)
      if (!stack.length) {
        paint(srcEl(i), icon('plus'))
        continue
      }
      const depth = stack.length - 1
      const step = `min(21px, ${6 / Math.max(1, depth)}dvh)`
      const peeks = stack
        .slice(0, -1)
        .map(
          (c, j) =>
            `<small class="peek c${color(c)}" style="--step:${step};bottom:calc(100% + ${depth - j - 1} * var(--step) - 4px);height:calc(var(--step) + 8px)">${rank(c)}</small>`,
        )
        .join('')
      paint(srcEl(i), peeks + face(stack.at(-1)))
    }
    srcEl(this.count).classList.toggle('last-card', h.left === 1)
    srcEl(this.count).classList.toggle('low', this.effects && h.left > 1 && h.left <= 3)
    paint(srcEl(this.count), (h.reserve == null ? '' : face(h.reserve)) + `${badge(h.left)}<label>Dogpile</label>`)
    if (refill && !reduced()) {
      // Animate the new face, not the hit target. The next Dogpile card is
      // already in place underneath, and the Stack stays immediately playable.
      const slot = srcEl(event.src)
      const dx = srcEl(this.count).getBoundingClientRect().left - slot.getBoundingClientRect().left
      this.refill = slot.querySelector('.face').animate([
        { transform: `translateX(${dx}px)`, zIndex: 1 },
        { transform: `translate(${dx * .5}px, -14%) rotate(-10deg)`, zIndex: 1 },
        { transform: 'none', zIndex: 1 },
      ], { duration: 215, easing: 'cubic-bezier(.3,0,.35,1)' })
    }
    this.paintDiscard(h, event?.who === this.id && event.kind === 'draw')
    paint($('.wood'), `<div class="back">${icon('turn')}</div>${badge(h.wood)}<label>Fetch</label>`)
    $('.wood').setAttribute('aria-label', `Fetch three · ${h.wood} left`)
    for (let i = 0; i < this.count + 2; i++) {
      const c = top(h, i)
      srcEl(i).setAttribute('aria-label', c != null ? cardName(c) : i < this.count ? 'Fill stack from Dogpile' : 'Empty')
      this.hint(i, targets(c, room.lanes).length ? c : undefined)
    }
    srcEl(this.count).setAttribute(
      'aria-label',
      `Dogpile · ${h.left} left${h.reserve == null ? '' : ' · ' + cardName(h.reserve)}`,
    )
    if (event?.who === this.id) {
      this.pending = false
      if (event.kind === 'draw') {
        sound('draw')
      } else {
        const target = dstEl(event.dst)
        const run = event.run || 0
        if (event.losers.length) this.winRace(event.dst, run)
        else {
          const cue = event.dst >= this.count && rank(event.card) === 10 ? 'ten' : 'play'
          if (cue === 'ten' || run >= 2) this.cheer(run, cue === 'ten' ? 'Closed!' : '')
          sound(run >= 2 && cue === 'play' ? `combo${Math.min(run, 5) - 2}` : cue)
          buzz(9)
          if (this.effects && event.dst >= this.count) burst(target.querySelector('.pile'), cue)
        }
        // Settle just the artwork; the next tap still targets the same slot.
        pulse(target.querySelector('.face'), [
          { transform: 'translateY(-5%) scale(1.07)' },
          { transform: 'scale(.98)', offset: .62 },
          { transform: 'none' },
        ], 155)
      }
    } else if (event?.kind === 'move' && event.dst >= this.count) {
      if (this.drag && rank(event.card) > 1 && this.selected.card === event.card) {
        this.drag.lost.set(event.dst, performance.now())
      }
    }
    this.highlight()
    return landing
  }
  rivalCues(el, player, prior, event) {
    const { id, left } = player
    // A card contributes heat for ten seconds, with recent plays weighted
    // more. The glow lives outside the repainted hand, so drawing a card
    // can't restart the fade. No per-frame board updates or polling timer.
    const glow = el.querySelector('.momentum')
    const previous = this.heat.get(id)
    const scored = event?.kind === 'move' && event.who === id && event.dst >= this.count
    if (scored || (previous && previous.glow !== glow)) {
      const now = performance.now()
      const plays = (previous?.plays || []).filter(t => t > now - HEAT_MS)
      if (scored) plays.push(now)
      previous?.fade.cancel()
      const fade = glow.animate(heatCurve(plays, now), { duration: HEAT_MS })
      this.heat.set(id, { plays, glow, fade })
      fade.onfinish = () => {
        if (this.heat.get(id)?.fade === fade) this.heat.delete(id)
      }
    }
    if (left === 2 && prior?.players.find(p => p.id === id)?.left > left) {
      pulse(el.querySelector('strong'), [{ scale: '.88' }, { scale: '1.1' }, { scale: '.97' }, { scale: '1' }], 330)
    }
  }
  cheer(run, special) {
    if (!this.effects) return
    // A late race confirmation can upgrade the current cheer, never stack two.
    const previous = this.main.querySelector('.combo')
    run ??= Number(previous?.dataset.run || 0)
    previous?.remove()
    const label = document.createElement('span')
    label.className = 'combo'
    label.dataset.run = run
    label.style.setProperty('--run-time', `${RUN_MS}ms`)
    const words = ['Nice!', 'On a roll!', 'Zoomies!', 'Unleashed!']
    const text = special || words[Math.min(run, 5) - 2]
    label.innerHTML = (run >= 2 ? `${icon('bolt')}${run} · ` : '') + text
    this.main.querySelector('.stacks').append(label)
    pulse(label, [{ scale: '.88' }, { scale: '1.05' }, { scale: '1' }], 190)
    setTimeout(() => label.remove(), run >= 2 ? RUN_MS : 850)
  }
  paintDiscard(hand, drawing) {
    if (drawing || hand.discard == null) this.endFetch?.()
    const pile = srcEl(this.count + 1)
    const previous = pile.querySelector('.face:not(.under)')
    paint(pile, hand.discard == null ? '' : face(hand.discard))
    pile.classList.toggle('deep', hand.used > 1)
    pile.disabled = hand.discard == null
    if (!drawing) return
    if (pile.disabled || reduced()) {
      this.packet?.remove()
      this.packet = null
      return
    }
    const incoming = pile.querySelector('.face')
    // Keep the old top still, including on a wrap. Never expose an empty
    // backing edge on the first draw, or animate the actual hit target.
    const under = previous?.cloneNode(true)
    if (under) {
      under.classList.add('under')
      under.setAttribute('aria-hidden', 'true')
      pile.prepend(under)
    } else incoming.classList.add('landing')

    const packet = this.packet ?? fetchPacket(hand.used)
    this.packet = null
    const flip = packet.turn(incoming)
    this.endFetch = () => {
      flip.onfinish = null
      flip.cancel()
      incoming.classList.remove('landing')
      under?.remove()
      packet.remove()
      this.endFetch = null
    }
    flip.onfinish = this.endFetch
  }
  hint(src, card) {
    if (!this.showHints) return
    const previous = this.hints.get(src)
    if (previous?.card === card) return
    clearTimeout(previous?.timer)
    const slot = srcEl(src)
    slot.classList.remove('ready')
    this.hints.delete(src)
    if (card == null) return
    const wait = 3000 + Math.max(0, this.start - performance.now())
    const timer = setTimeout(() => slot.classList.add('ready'), wait)
    this.hints.set(src, { card, timer })
  }
  winRace(dst, run) {
    const pile = dstEl(dst)?.querySelector('.pile')
    if (!pile) return
    sound('race')
    buzz([12, 30, 12])
    if (!this.effects) return
    this.cheer(run, 'Snatched!')
    burst(pile, 'victory')
    pulse(pile, [{ filter: 'brightness(1.4) drop-shadow(0 0 5px #ffe05a)' }, { filter: 'none' }], 320)
  }
  legal(dst) {
    if (!this.selected || !Number.isInteger(dst)) return false
    const { card } = this.selected
    if (dst >= this.count) return targets(card, this.room.lanes, this.count).includes(dst)
    if (this.centerOnly) return false
    return canStack(this.h.stacks, this.selected.src, dst, card, this.autoFill)
  }
  highlight() {
    document.querySelectorAll('.slot,.lane').forEach((b) => {
      b.classList.toggle('selected', !!this.selected && +b.dataset.src === this.selected.src)
      const dst = +b.dataset.dst
      if (b.classList.contains('open-stack')) {
        const unstack = this.selected?.src < this.count && this.legal(dst)
        b.setAttribute('aria-label', unstack ? `Move ${cardName(this.selected.card)} to empty Stack` : 'Fill stack from Dogpile')
      }
      const valid = dst === this.selected?.aim && this.legal(dst)
      b.classList.toggle('valid', valid)
      const contested =
        valid &&
        dst >= this.count &&
        this.room.players.some((p) => p.id !== this.id && p.aim === this.selected.aim)
      b.classList.toggle('contested', contested)
      if (b.classList.contains('bare')) b.tabIndex = this.legal(+b.dataset.dst) ? 0 : -1
    })
  }
  select(src) {
    if (!Number.isInteger(src)) return
    const card = top(this.h, src)
    if (card == null) return
    if (src === this.count + 1) this.endFetch?.()
    if (this.refill?.effect.target.parentElement === srcEl(src)) this.refill.finish()
    this.selected = { src, card }
    this.highlight()
  }
  clear() {
    this.fetchDrag = null
    this.packet?.remove()
    this.packet = null
    this.ghost?.remove()
    this.ghost = null
    this.selected = this.drag = null
    this.highlight()
  }
  cancel() {
    if (this.selected) this.send('aim', { src: -1 })
    this.clear()
  }
  reject(card) {
    this.pending = false
    if (card < 0) return this.clear()
    const slot = srcEl(this.selected?.src ?? this.lastSrc)
    const target = dstEl(this.lastDst)?.querySelector('.pile')
    const from = this.ghost?.getBoundingClientRect() ?? this.release
    this.clear()
    if (this.effects && target) burst(target, 'poof')
    rebound(card, from, slot)
    buzz([24, 30, 16])
    sound('miss')
    pulse(
      slot,
      [-4, 4, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      200,
    )
  }
  draw() {
    if (!this.h.wood && !this.h.used) return this.clear()
    if (!this.fetchDrag) this.clear()
    this.fetchDrag = null
    this.pending = true
    this.send('draw')
  }
  fillStack(dst) {
    // A tap on an open slot is shorthand for selecting the Dogpile first.
    if (!this.selected) this.select(this.count)
    if (this.legal(dst)) this.drop(dst)
    else this.cancel()
  }
  drop(dst) {
    this.pending = true
    this.lastSrc = this.selected.src
    this.lastDst = dst
    this.release = this.ghost?.getBoundingClientRect() ?? dstEl(dst).getBoundingClientRect()
    this.send('move', {
      autoFill: this.autoFill,
      src: this.selected.src,
      card: this.selected.card,
      dst,
      version: dst >= this.count ? this.room.lanes[dst - this.count] : -1,
    })
    this.clear()
  }
  // Hover and release use the same hit test. Keep taps exact and let a
  // deliberately aimed (or just contested) cell win over any assist.
  destination(el, x, y) {
    const dst = +el?.closest('[data-dst]')?.dataset.dst
    if (!this.selected || this.legal(dst) || !Number.isFinite(x)) return dst
    // For manual refills the whole row, including gaps and its caption, is
    // one target. Exact legal drops above still win, even onto a full Stack.
    if (this.ghost && !this.autoFill && !this.centerOnly && this.selected.src === this.count) {
      const row = this.main.querySelector('.stacks')
      const box = row.getBoundingClientRect()
      if (el?.closest('.stacks') || (x >= box.left && x <= box.right && y >= box.top &&
          y <= row.querySelector('#stack-label').getBoundingClientRect().bottom)) {
        let nearest = dst, best = Infinity
        for (const slot of row.querySelectorAll('.open-stack')) {
          const r = slot.getBoundingClientRect()
          const distance = Math.abs(x - (r.left + r.right) / 2)
          if (distance < best) {
            nearest = +slot.dataset.dst
            best = distance
          }
        }
        return nearest
      }
    }
    const opening = rank(this.selected.card) === 1
    const choices = targets(this.selected.card, this.room.lanes, this.count)
    if (opening) {
      if (!el?.closest('.lanes')) return dst
    } else {
      if (!this.ghost || !el || el.closest('.hand, header')) return dst
      // Don't redirect a near miss to another copy if a rival beat us here.
      for (const [lost, time] of this.drag.lost) {
        if (performance.now() - time <= 1250) choices.push(lost)
      }
    }
    let nearest = dst, best = Infinity
    for (const candidate of choices) {
      const r = dstEl(candidate).getBoundingClientRect()
      const dx = x - r.left - r.width / 2
      const dy = y - r.top - r.height / 2
      // Extend the cell towards the edges of the held card. It floats above
      // the pointer, so a low release gets more slack than a high one.
      if (!opening && (Math.abs(dx) > 0.85 * r.width || dy < -0.75 * r.height || dy > 0.9 * r.height)) continue
      const distance = dx * dx + dy * dy
      if (distance < best) {
        nearest = candidate
        best = distance
      }
    }
    return nearest
  }
  down(e) {
    if (this.locked() || this.fetchDrag || !e.isPrimary || e.button !== 0) return
    const b = e.target.closest('button')
    const dst = this.destination(e.target, e.clientX, e.clientY)
    if (this.legal(dst)) {
      this.drop(dst)
      return
    }
    if (!b) {
      this.cancel()
      return
    }
    if (b.classList.contains('wood') && !b.disabled) {
      this.cancel()
      this.endFetch?.()
      this.fetchDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, width: b.offsetWidth }
      b.setPointerCapture(e.pointerId)
      return
    }
    if (b.disabled) return
    if (b.classList.contains('open-stack')) return this.fillStack(dst)
    const src = +b.dataset.src
    if (!Number.isInteger(src) || top(this.h, src) == null) {
      this.cancel()
      return
    }
    const repeat = this.selected?.src === src
    this.select(src)
    this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId, repeat, lost: new Map() }
  }
  move(e) {
    const pull = this.fetchDrag
    if (pull?.id === e.pointerId) {
      const dx = pull.x - e.clientX
      if (Math.hypot(dx, pull.y - e.clientY) >= 9) pull.moved = true
      if (!reduced() && (this.packet || dx >= 9) && (this.h.wood || this.h.used)) {
        this.packet ??= fetchPacket(this.h.wood + this.h.used)
        this.packet.pull(dx / pull.width)
      }
      return
    }
    const d = this.drag
    if (!d || d.id !== e.pointerId) return
    const x = e.clientX,
      y = e.clientY
    if (!this.ghost) {
      if (Math.hypot(x - d.x, y - d.y) < 7) return
      const g = (this.ghost = document.createElement('div'))
      g.className = 'flying held'
      g.style.width = srcEl(this.selected.src).offsetWidth + 'px'
      g.innerHTML = face(this.selected.card)
      document.body.append(g)
      pulse(g.firstElementChild, [
        { transform: 'scale(.96)' },
        { transform: 'scale(1.07)' },
        { transform: 'none' },
      ], 140)
    }
    const dst = this.destination(document.elementFromPoint(x, y), x, y)
    // Stack hover is local. Only share a target on the common table.
    const hover = this.legal(dst) ? dst : undefined
    if (hover !== this.selected.aim) {
      this.selected.aim = hover
      this.highlight()
    }
    const aim = hover >= this.count ? hover : undefined
    // Only a 1 can float freely over the felt. For 2–10, preview exactly
    // the pile lit up on this phone, and clear it as soon as we move off.
    const opening = rank(this.selected.card) === 1
    const grid = opening && this.ghosts.grid.getBoundingClientRect()
    const inside = aim != null || (opening && x >= grid.left && x <= grid.right && y >= grid.top && y <= grid.bottom)
    const now = performance.now()
    // Send precise target changes immediately, sampled positions in between.
    if (aim !== d.aim || inside !== d.inside || (inside && now - d.sent >= 80)) {
      d.inside = inside
      d.sent = now
      d.aim = aim
      const sample = { src: this.selected.src, dst: aim ?? -1 }
      if (aim != null && !opening) {
        // A near-edge sample may fall in an adjacent cell. Show opponents
        // the intended pile, including when several identical piles fit.
        sample.x = ((aim - this.count) % 4 + 0.5) * 250
        sample.y = (Math.floor((aim - this.count) / 4) + 0.5) * 250
      } else if (inside) {
        sample.x = Math.round((1000 * (x - grid.left)) / grid.width)
        sample.y = Math.round((1000 * (y - grid.top)) / grid.height)
      }
      this.send('aim', sample)
    }
    this.ghost.style.transform = `translate(${x}px,${y}px) translate(-50%,-74%) rotate(4deg)`
  }
  up(e) {
    const pull = this.fetchDrag
    if (pull?.id === e.pointerId) {
      const dx = pull.x - e.clientX
      const dy = pull.y - e.clientY
      const tap = !pull.moved && Math.hypot(dx, dy) < 9
      if (tap || (dx >= 9 && dx > Math.abs(dy))) this.draw()
      else this.clear()
      return
    }
    if (this.drag?.id !== e.pointerId) return
    if (this.ghost) {
      const { clientX: x, clientY: y } = e
      const dst = this.destination(document.elementFromPoint(x, y), x, y)
      if (this.legal(dst)) this.drop(dst)
      else if (performance.now() - this.drag.lost.get(dst) <= 1250) {
        // We saw the other play in flight. Give immediate local feedback;
        // the server checks the reach before crediting the other player.
        const { src, card } = this.selected
        this.send('miss', { src, dst, card, version: card })
        this.lastDst = dst
        this.reject(card)
      } else this.cancel()
    } else if (this.drag.repeat) this.cancel()
    this.drag = null
  }
}
