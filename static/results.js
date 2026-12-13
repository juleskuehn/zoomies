import { esc } from './ui.js'

// Keep the round celebration running through Ready, reconnects and host changes.
export function renderScores(panel, room, me, playerRow) {
  if (panel.dataset.round !== String(room.round)) {
    panel.dataset.round = room.round
    panel.classList.remove('totals')
    const winner = room.players.find((p) => p.id === room.winner)
    const title = !winner ? 'No moves left' : winner.id === me ? 'You win!' : `${esc(winner.name)} wins!`
    panel.innerHTML = `<div class="finish${winner ? ' celebration' : ''}">
      Round ${room.round}<h2>${title}</h2></div>
      <div class="score-label" aria-live="polite">Round scores</div><div class="seats"></div>`
    setTimeout(() => {
      if (panel.isConnected && panel.dataset.round === String(room.round)) tally(panel)
    }, 2800)
  }
  // Emptying the reserve wins, even if someone else played more shared cards.
  const players = [...room.players].sort((a, b) =>
    Number(b.id === room.winner) - Number(a.id === room.winner) || b.played - a.played,
  )
  const totals = panel.classList.contains('totals')
  if (totals) players.sort((a, b) => b.score - a.score)
  panel.querySelector('.seats').innerHTML = players
    .map((p) => {
      const points = `<span class="gain" data-total="${p.score}">+${p.played}</span>`
      return playerRow(p, points + (totals ? `<strong>${p.score}</strong>` : ''))
    })
    .join('')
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
