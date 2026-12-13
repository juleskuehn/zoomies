import { esc, icon } from './ui.js'

// Keep the round celebration running through Ready, reconnects and host changes.
export function renderScores(panel, room, me, playerRow) {
  const fresh = panel.dataset.round !== String(room.round)
  if (fresh) {
    panel.dataset.round = room.round
    panel.classList.remove('totals')
    const winner = room.players.find((p) => p.id === room.winner)
    // Remember the round high even if the scorer leaves before the next deal.
    const high = Math.max(...room.players.map((p) => p.played))
    panel.dataset.high = high
    const winners = room.players.filter((p) => p === winner || (high && p.played === high))
    let title = 'No moves left'
    if (winner) {
      title = winners.length > 1 ? 'Round winners!' : `${esc(winner.name)} wins!`
      if (winners.some((p) => p.id === me)) title = 'You win!'
    }
    panel.innerHTML = `<div class="finish${winner ? ' celebration' : ''}">
      Round ${room.round}<h2>${title}</h2></div>
      <div class="score-label" aria-live="polite">Round scores</div><div class="seats"></div>`
    setTimeout(() => {
      if (panel.isConnected && panel.dataset.round === String(room.round)) tally(panel)
    }, 2800)
  }
  // Show the first finisher first, followed by the highest round scores.
  const players = [...room.players].sort((a, b) =>
    Number(b.id === room.winner) - Number(a.id === room.winner) || b.played - a.played,
  )
  const totals = panel.classList.contains('totals')
  if (totals) players.sort((a, b) => b.score - a.score)
  panel.querySelector('.seats').innerHTML = players
    .map((p) => {
      const points = `<span class="gain" data-total="${p.score}">+${p.played}</span>`
      const first = p.id === room.winner
      const top = p.played > 0 && p.played === Number(panel.dataset.high)
      const label = first && top ? 'First + top' : first ? 'First out' : 'Top score'
      const award = first || top ? `<small class="award">${top ? icon('bone') : ''}${label}</small>` : ''
      return playerRow(p, points + (totals ? `<strong>${p.score}</strong>` : ''), award)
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
