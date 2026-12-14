import { esc, icon, signedPoints } from './ui.js'

function portrait(p, happy, me, online = p.online) {
  const send = p.id !== me && online
  const tag = send ? 'button' : 'span'
  const action = send ? `data-op="five:${p.id}" aria-label="Paw-five ${esc(p.name)}"` : ''
  return `<${tag} ${action} class="dog reaction ${happy ? 'happy' : 'curious'}" data-player="${p.id}"
    style="--breed:${p.avatar}; --offset:${p.avatar * 117}ms">
      <img src="/static/art/reactions.png" alt="" draggable="false">
    </${tag}>`
}

export function pawFive([from, to]) {
  const find = (id) => document.querySelector(`.reaction[data-player="${id}"]`)
  const left = find(from), right = find(to)
  if (!left || !right) return
  const a = left.getBoundingClientRect(), b = right.getBoundingClientRect()
  const paw = document.createElement('div')
  paw.className = 'paw-five'
  paw.innerHTML = icon('paw')
  document.body.append(paw)
  const pos = (r) => `translate(${r.x + r.width / 2}px,${r.y + r.height / 2}px) translate(-50%,-50%)`
  const frames = matchMedia('(prefers-reduced-motion: reduce)').matches
    ? [{ transform: pos(b) }, { transform: pos(b), opacity: 0 }]
    : [
        { transform: pos(a) + ' scale(.4)' },
        { transform: pos(a) + ' rotate(-15deg)', offset: .15 },
        { transform: pos({x: (a.x+b.x)/2+19, y: (a.y+b.y)/2-30, width: a.width, height: a.height}) },
        { transform: pos(b) + ' rotate(15deg) scale(1.25)', offset: .76 },
        { transform: pos(b) + ' scale(1.5)', opacity: 0 },
      ]
  paw.animate(frames, {duration: 700, easing: 'ease-out'}).onfinish = () => paw.remove()
}

// Keep the round celebration running through Ready, reconnects and host changes.
export function renderScores(panel, room, me, playerRow) {
  const topScore = (p) => p.roundPoints > 0 && p.roundPoints === room.result.high
  const fresh = panel.dataset.round !== String(room.round)
  if (fresh) {
    panel.dataset.round = room.round
    panel.classList.remove('totals')
    const winner = room.players.find((p) => p.id === room.winner)
    const winners = room.players.filter((p) => p === winner || topScore(p))
    const single = room.rounds === 1
    let title = 'No moves left'
    if (winner) {
      title = winners.length > 1 ? (single ? 'Winners!' : 'Round winners!') : `${esc(winner.name)} wins!`
      if (winners.some((p) => p.id === me)) title = 'You win!'
    }
    const caption = [single ? '' : `Round ${room.round} of ${room.rounds}`, room.result.photo ? 'Photo finish!' : '']
      .filter(Boolean).join(' · ')
    panel.innerHTML = `<div class="finish${winner ? ' celebration' : ''}">
      ${caption}<h2>${title}</h2></div>
      <div class="score-label" aria-live="polite">${single ? 'Scores' : 'Round scores'}</div><div class="seats"></div>`
    if (!single) setTimeout(() => {
      if (panel.isConnected && panel.dataset.round === String(room.round)) tally(panel)
    }, 2800)
    if (room.result.podium) {
      setTimeout(() => {
        if (panel.isConnected && panel.dataset.round === String(room.round)) {
          panel.classList.add('final')
          showPodium(panel, panel.latest, me)
        }
      }, 4100)
    }
  }
  panel.latest = room
  if (panel.classList.contains('final')) return showPodium(panel, room, me)
  // Show the first finisher first, followed by the highest round scores.
  const players = [...room.players].sort((a, b) =>
    Number(b.id === room.winner) - Number(a.id === room.winner) || b.roundPoints - a.roundPoints,
  )
  const totals = panel.classList.contains('totals')
  if (totals) players.sort((a, b) => b.score - a.score)
  panel.querySelector('.seats').innerHTML = players
    .map((p) => {
      const points = `<small class="played">${p.played} played</small>
        <span class="gain${p.roundPoints < 0 ? ' loss' : ''}" data-total="${p.score}">${signedPoints(p.roundPoints)}</span>`
      const first = p.id === room.winner
      const top = topScore(p)
      const label = first && top ? 'First + top' : first ? 'First out' : 'Top score'
      const award = first || top ? `<small class="award">${top ? icon('bone') : ''}${label}</small>` : ''
      return playerRow(p, points + (totals ? `<strong>${p.score}</strong>` : ''), award, portrait(p, first || top, me))
    })
    .join('')
  if (fresh && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const award of panel.querySelectorAll('.award')) celebrate(award.closest('.player'))
  }
}

function celebrate(row) {
  for (let i = -2; i <= 2; i++) {
    const bit = document.createElement('div')
    bit.className = 'prize-bit'
    bit.innerHTML = icon(i % 2 ? 'bone' : 'paw')
    row.append(bit)
    const x = i * 17, y = Math.abs(i) * 12 - 56
    bit.animate([
      { transform: 'scale(.2)' },
      { transform: `translate(${x}px, ${y}px) rotate(${i * 30}deg)`, offset: .48 },
      { transform: `translate(${x * 1.3}px, ${y + 29}px) rotate(${i * 60}deg) scale(.35)`, opacity: 0 },
    ], { duration: 860, easing: 'ease-out' }).onfinish = () => bit.remove()
  }
}

function tally(panel) {
  const seats = panel.querySelector('.seats')
  const entries = Array.from(seats.children, (row) => {
    const gain = row.querySelector('.gain')
    return { row, top: row.offsetTop, points: Number(gain.textContent), score: Number(gain.dataset.total) }
  })
  panel.classList.add('totals')
  panel.querySelector('.score-label').textContent = 'Total scores'
  for (const entry of entries.sort((a, b) => b.score - a.score)) {
    entry.total = document.createElement('strong')
    entry.total.textContent = entry.score
    entry.row.append(entry.total)
    seats.append(entry.row)
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (const { row, top, total } of entries) {
    row.animate([{ transform: `translateY(${top - row.offsetTop}px)` }, { transform: 'none' }], {
      duration: 480, easing: 'ease-in-out',
    })
    total.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.24)' }, { transform: 'none' }], 550)
  }
  const start = performance.now()
  function count(now) {
    const progress = Math.min(1, Math.max(0, now - start) / 650)
    for (const { total, score, points } of entries) {
      total.textContent = score - points + Math.round(points * progress)
    }
    if (progress < 1 && panel.isConnected) requestAnimationFrame(count)
  }
  count(start)
}

function showPodium(panel, room, me) {
  const standings = room.result.podium
  const champs = standings.filter((p) => p.score === standings[0].score)
  const title = champs.length > 1 ? 'Joint champions!' :
    champs[0].id === me ? 'You’re the champ!' : `${esc(champs[0].name)} wins!`
  if (!panel.querySelector('.podium')) {
    panel.innerHTML = `<div class="finish celebration">Dog Bowl · Final standings<h2>${title}</h2></div>
      <div class="podium"></div>`
  }
  const stage = panel.querySelector('.podium')
  // Only points decide height and position. Shared places get equal plinths.
  stage.innerHTML = standings.map((p, index) => {
    const rank = standings.findIndex((q) => q.score === p.score) + 1
    const active = room.players.find((q) => q.id === p.id)
    const check = active?.ready && active.online && p.id !== room.owner
    const seat = standings.length >= 3 && champs.length === 1 && index < 2 ? 1 - index : index
    return `<div class="place rank-${rank}" style="order:${seat}">
      <div class="podium-dog">${portrait(p, rank === 1, me, !!active?.online)}${check ? `<span class="ready-check" aria-label="Ready">${icon('check')}</span>` : ''}</div>
      <div class="podium-name${p.id === me ? ' my-name' : ''}" title="${esc(p.name)}">${esc(p.name)}</div>
      <div class="medals" aria-label="${p.crowns} first out, ${p.bones} top scores">${p.crowns ? icon('crown') + p.crowns : ''}${p.bones ? icon('bone') + p.bones : ''}</div>
      <div class="plinth"><b>${rank}</b><strong>${p.score} pts</strong></div>
    </div>`
  }).join('')
}
