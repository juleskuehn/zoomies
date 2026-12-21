import { dog, esc, icon, signedPoints, raceTitle } from './ui.js'

export function portrait(p, happy, me, online = p.online) {
  const send = p.id !== me && online
  const tag = send ? 'button' : 'span'
  const action = send ? `data-op="five:${p.id}" aria-label="Paw-five ${esc(p.name)}"` : ''
  return `<${tag} ${action} class="dog reaction ${happy ? 'happy' : 'curious'}" ${me ? `data-player="${p.id}"` : ''}
    style="--breed:${p.avatar}; --offset:${p.avatar * 117}ms">
      <img src="/static/art/reactions.png" alt="" draggable="false">
    </${tag}>`
}

// Give both messages a full second at rest between the bounce and fade.
// This celebrates an empty Dogpile, not necessarily the highest score.
export function finishBanner(main, room, me, landing) {
  const winner = room.players.find(p => p.id === room.winner)
  if (!winner || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return 0
  const mine = winner.id === me
  const banner = document.createElement('div')
  banner.className = `finish-banner${mine ? ' mine' : ''}`
  banner.setAttribute('aria-hidden', 'true')
  const delay = landing ? 190 : 65
  const duration = 1450
  banner.style.setProperty('--wait', `${delay}ms`)
  banner.style.setProperty('--time', `${duration}ms`)
  banner.innerHTML = `<div class="finish-ribbon">
    ${icon('crown')}${portrait(winner, true, me, false)}
    <span>${mine ? 'First out!' : `${esc(winner.name)} finished first!`}</span>
  </div>`
  main.append(banner)
  if (mine) {
    for (let i = 0; i < 14; i++) {
      const bit = document.createElement('i')
      bit.innerHTML = icon(i % 2 ? 'bone' : 'paw')
      banner.prepend(bit)
      const ray = `rotate(${i * 360 / 14}deg)`
      bit.animate([
        { transform: `${ray} translateY(-9vmin) scale(.25)`, opacity: 0 },
        { opacity: 1, offset: .18 },
        { opacity: 1, offset: .65 },
        { transform: `${ray} translateY(-${42 + i % 3 * 6}vmin) rotate(100deg)`, opacity: 0 },
      ], { duration: 560, delay: delay + 60 + i % 3 * 40, fill: 'both', easing: 'ease-out' })
    }
  }
  return delay + duration
}

export function pawFive([from, to]) {
  const find = (id) => document.querySelector(`.reaction[data-player="${id}"], .setup [data-seat="${id}"] .dog`)
  const left = find(from), right = find(to)
  if (!left || !right) return
  const a = left.getBoundingClientRect(), b = right.getBoundingClientRect()
  const paw = document.createElement('div')
  paw.className = 'paw-five'
  paw.innerHTML = icon('paw')
  const container = left.closest('.setup') || document.body
  container.append(paw)
  const pos = (r) => `translate(${r.x + r.width / 2}px,${r.y + r.height / 2}px) translate(-50%,-50%)`
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  paw.animate([
    { transform: pos(still ? b : a), opacity: 1, easing: 'ease-in-out' },
    { transform: pos(b), opacity: 1, offset: .65 },
    { transform: pos(b), opacity: 1, offset: .9 },
    { transform: pos(b), opacity: 0 },
  ], 740).onfinish = () => paw.remove()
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
    const race = raceTitle(room)
    let title = 'No moves left'
    if (winner) {
      title = winners.length > 1 ? (single ? 'Winners!' : 'Round winners!') : `${esc(winner.name)} wins!`
      if (winners.some((p) => p.id === me)) title = 'You win!'
      // A rival medal depends on going out, even if the other player scored more.
      if (race) title = winner.id === me ? 'You win!' : `${esc(winner.name)} finished first!`
    }
    const caption = [race || (single ? '' : `Round ${room.round} of ${room.rounds}`), room.result.photo ? 'Photo finish!' : '']
      .filter(Boolean).join(' · ')
    panel.innerHTML = `<div class="finish${winner ? ' celebration' : ''}">
      ${caption}<h2>${title}</h2>${winner ? '' : 'Even a Fetch shuffle couldn’t free a card.'}</div>
      <div class="score-label" aria-live="polite">${single ? 'Scores' : 'Round scores'}</div><div class="seats"></div>`
    if (!single) setTimeout(() => {
      if (panel.isConnected && panel.dataset.round === String(room.round)) tally(panel, me)
    }, 2800)
    if (room.result.podium) {
      setTimeout(() => {
        if (panel.isConnected && panel.dataset.round === String(room.round)) {
          panel.classList.add('final')
          showFinal(panel, panel.latest, me)
        }
      }, 4100)
    }
  }
  panel.latest = room
  if (panel.classList.contains('final')) return showFinal(panel, room, me)
  // Show the first finisher first, followed by the highest round scores.
  const players = [...room.players].sort((a, b) =>
    Number(b.id === room.winner) - Number(a.id === room.winner) || b.roundPoints - a.roundPoints,
  )
  const totals = panel.classList.contains('totals')
  if (totals) {
    players.sort((a, b) => b.score - a.score)
    totalLabel(panel, me)
  }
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

// A finish and the lead on points are different prizes. Compare with the
// best *other* seat, including ties and negative totals, until the podium.
function totalLabel(panel, me) {
  const { players, round, rounds } = panel.latest
  let text = 'Total scores'
  if (round < rounds && players.length > 1) {
    const gap = players.find(p => p.id === me).score - Math.max(...players.filter(p => p.id !== me).map(p => p.score))
    const status = gap > 0 ? `You lead by ${gap}` : gap === 0 ? 'Tied for first' : `${-gap} ${gap === -1 ? 'point' : 'points'} behind`
    text += ` · ${status}`
  }
  const label = panel.querySelector('.score-label')
  if (label.textContent !== text) label.textContent = text
}

function tally(panel, me) {
  const seats = panel.querySelector('.seats')
  const entries = Array.from(seats.children, (row) => {
    const gain = row.querySelector('.gain')
    return { row, top: row.offsetTop, points: Number(gain.textContent), score: Number(gain.dataset.total) }
  })
  panel.classList.add('totals')
  totalLabel(panel, me)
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

function showFinal(panel, room, me) {
  const standings = room.result.podium
  const champs = standings.filter((p) => p.score === standings[0].score)
  const title = champs.length > 1 ? 'Joint champions!' :
    champs[0].id === me ? 'You’re the champ!' : `${esc(champs[0].name)} wins!`
  if (!panel.querySelector('.stage')) {
    // Older offline saves don't have a complete history of the series.
    const hasStats = standings.every((p) => p.stats?.length === room.rounds)
    panel.innerHTML = `<div class="finish celebration">Dog Bowl · ${room.rounds} rounds<h2>${title}</h2></div>
      ${hasStats ? `<div class="levels" role="group" aria-label="Dog Bowl results">
        <button class="plain active" aria-pressed="true">Standings</button>
        <button class="plain" aria-pressed="false">Highlights</button>
      </div>` : ''}
      <div class="stage"></div>`
    if (hasStats) {
      const tabs = panel.querySelectorAll('.levels button')
      const choose = (tab) => {
        for (const button of tabs) {
          button.classList.toggle('active', button === tab)
          button.setAttribute('aria-pressed', button === tab)
        }
        showFinal(panel, panel.latest, me)
      }
      // Ready/reconnect updates reuse the panel. Only a local click (including
      // keyboard activation) stops the loop, not focus or a scroll gesture.
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        let timer
        const ctrl = new AbortController()
        const stop = () => {
          clearTimeout(timer)
          ctrl.abort()
        }
        const cycle = (index) => {
          timer = setTimeout(() => {
            if (!panel.isConnected) return stop()
            choose(tabs[1 - index])
            cycle(1 - index)
          }, index === 0 ? 9000 : 6000)
        }
        // Mobile Safari can omit click when tapping non-interactive text.
        // A scrolling gesture cancels the pointer instead of sending pointerup.
        for (const type of ['pointerup', 'click']) {
          document.addEventListener(type, stop, { capture: true, signal: ctrl.signal })
        }
        cycle(0)
      }
      for (const tab of tabs) tab.onclick = () => choose(tab)
    }
  }
  const stage = panel.querySelector('.stage')
  const dog = (p, happy) => {
    const active = room.players.find((q) => q.id === p.id)
    const check = active?.ready && active.online && p.id !== room.owner
    return `<div class="podium-dog">${portrait(p, happy, me, !!active?.online)}${check ? `<span class="ready-check" aria-label="Ready">${icon('check')}</span>` : ''}</div>`
  }
  if (panel.querySelector('.levels .active:last-child')) {
    stage.innerHTML = highlights(standings, dog, me)
    return
  }
  // Only points decide height and position. Shared places get equal plinths.
  const places = standings.map((p, index) => {
    const rank = standings.findIndex((q) => q.score === p.score) + 1
    const seat = standings.length >= 3 && champs.length === 1 && index < 2 ? 1 - index : index
    return `<div class="place rank-${rank}" style="order:${seat}">
      ${dog(p, rank === 1)}
      <div class="podium-name${p.id === me ? ' my-name' : ''}" title="${esc(p.name)}">${esc(p.name)}</div>
      <div class="medals" aria-label="${p.crowns} first out, ${p.bones} top scores">${p.crowns ? icon('crown') + p.crowns : ''}${p.bones ? icon('bone') + p.bones : ''}</div>
      <div class="plinth"><b>${rank}</b><strong>${p.score} pts</strong></div>
    </div>`
  }).join('')
  stage.innerHTML = `<div class="podium">${places}</div>`
}

function highlights(standings, dog, me) {
  function prize(symbol, label, stat, format = String) {
    const best = Math.max(...standings.map(stat))
    if (best <= 0) return ''
    const leaders = standings.filter(p => stat(p) === best)
    const names = leaders.length === standings.length ? 'Everyone' : leaders.map(p =>
      p.id === me ? '<span class="my-name">You</span>' : esc(p.name),
    ).join(' &amp; ')
    return `<div class="prize">${icon(symbol)}<div><small>${label}</small>${names}</div><span>${format(best)}</span></div>`
  }
  const awards = [
    prize('stack', 'Most cards played', p => p.stats.reduce((sum, r) => sum + r.played, 0)),
    prize('bone', 'Best round', p => Math.max(...p.stats.map(r => r.points)), n => `${signedPoints(n)} pts`),
    prize('crown', 'Most first outs', p => p.crowns),
  ].join('')
  // Keep every dog available for paw-fives and Ready checks, even without an award.
  return `<div class="highlights">${awards || '<p>No cards played</p>'}
    <div class="lineup">${standings.map(p => dog(p, true)).join('')}</div></div>`
}

// On demand only; independent of the current Bowl's rotating podium.
export function gameNight(room, me) {
  const rows = room.standings.map(p => {
    const here = room.players.some(q => q.id === p.id)
    const tags = [p.bot ? 'Bot' : p.id === me ? 'You' : '', here ? '' : 'Left'].filter(Boolean)
    return `<tr><th scope="row"><div>${dog(p.avatar)}<span${p.id === me ? ' class="my-name"' : ''}>${esc(p.name)}
      ${tags.length ? `<small>${tags.join(' · ')}</small>` : ''}</span></div></th>
      <td>${p.wins}</td><td>${p.firsts}</td><td>${signedPoints(p.best)}</td></tr>`
  }).join('')
  return `<h2>Game Night</h2><div class="night">${rows ? `
    <table aria-label="Session standings"><thead><tr><th>Player</th><th>Wins</th><th>First out</th><th>Best</th></tr></thead>
    <tbody>${rows}</tbody></table>` : '<p>Finish a match to get on the board!</p>'}
    <p>Completed games in this room only. Best is your highest round score.</p>
    <p>One round: first out and top positive score share the win. Dog Bowl: highest total wins, including ties.</p></div>`
}
