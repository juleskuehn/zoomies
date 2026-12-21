import { dogs } from './shared/dogs.js'
import { ranks, emptyProgress, finishRound, goals, daily, standing, today, restoreProgress, nextPair, trickXP, patches, tiers } from './shared/progress.js'
import { dashLink, dailyHard } from './dash.js'
import { rivals, pairs, monties } from './shared/rivals.js'
import { button, icon, dog, esc } from './ui.js'

const key = 'zoomies.park.v1'
function load() {
  try {
    const p = JSON.parse(localStorage.getItem(key))
    if (p && Number.isSafeInteger(p.xp) && p.xp >= 0 && Array.isArray(p.recent) && Array.isArray(p.counts)) {
      return restoreProgress(p)
    }
  } catch { /* Don't hold up the scoreboard for an unreadable save. */ }
  return emptyProgress()
}

// Keep the invitation after a tough first race. Help always offers both lessons.
export function newcomer() {
  const p = load()
  return !localStorage.beanLesson && !p.firsts && p.rounds < 3
}

const badge = (level) => `<span class="patch" aria-label="Level ${level}">${level}</span>`
const bar = (percent, from = percent) => `<span class="xp-track"><span style="width:${percent}%;--from:${percent ? from / percent : 1}"></span></span>`
export function startDash() {
  return dailyHard(today(), standing(load().xp).level, true)
}

export function leagueButton() {
  const p = load(), rank = standing(p.xp)
  return button('league', `${badge(rank.level)}<span>Park League${bar(rank.percent)}</span>
    <small>${p.xp} XP</small>${icon('back')}`, 'park-link')
}

// Prefer a new medal, then the closest quest advanced by this particular
// round. A restored result may belong to yesterday or a previous version.
function headline(item, rival, title) {
  if (item.medal) return `${rivals[rival].name} medal!`
  if (item.levelUp) return `${rivals[standing(item.total).level - 1].name} unlocked!`
  if (item.patches?.length) return item.patches[0] + '!'
  if (item.completed.length) {
    if (item.after?.every((count, i) => count === daily(item.day)[i].goal)) return 'All quests done!'
    return item.completed.length === 1 ? 'Quest complete!' : `${item.completed.length} quests done!`
  }
  if (item.records.length) return item.records[0]
  if (item.after) {
    const advanced = daily(item.day).map(({ goal, key }, i) => ({
      goal, key, count: item.after[i], gain: item.after[i] - item.before[i],
    })).filter(q => q.gain > 0)
    const q = advanced.sort((a, b) => b.count / b.goal - a.count / a.goal)[0]
    const labels = { cards: 'Cards', openings: 'Piles started', fetch: 'Fetch cards', bestRun: 'Streak', score: 'Points', tens: '10s played' }
    if (q) return `${labels[q.key]}: ${q.count}/${q.goal}`
  }
  return title
}

// Mount once, outside the scoreboard (Ready messages and podium tabs repaint it).
export function roundReward(room, me) {
  const { result } = room
  const highlights = result.highlights?.[me]
  const player = room.players.find((p) => p.id === me)
  if (!result.id || !highlights || !player) return '' // pre-League offline save
  const p = load()
  const item = finishRound(p, {
    id: result.id, rival: room.rival, pair: room.pair, monty: room.monty, ...highlights, cards: player.played, score: player.roundPoints, first: room.winner === me,
  }, today())
  try {
    localStorage.setItem(key, JSON.stringify(p))
  } catch { return '<small class="park-note">Couldn’t save progress</small>' }
  // Award each hand, but never invite a player out of an unfinished Bowl
  // or into an unplayable roster while they're still in a hosted room.
  if (room.round < room.rounds) return ''
  if (room.code) return `<small class="park-note">${item.total} XP total</small>`
  const { level, title } = standing(item.total)
  const note = headline(item, room.rival, title)
  const amount = room.rounds > 1 ? `${item.total} XP total` : `+${item.xp} XP`
  return button('league', `${badge(level)}<span>${esc(note)}</span><b>${amount}</b>${icon('back')}`, 'plain park-reward')
}

function report(item, room, me) {
  if (!item) return ''
  const player = room.players.find((q) => q.id === me)
  const parts = [`Cards +${player.played}`]
  if (player.roundPoints > 0) parts.push(`Score +${player.roundPoints}`)
  if (room.winner === me) parts.push('First out +5')
  if (item.completed.length) parts.push(`Quests +${trickXP * item.completed.length}`)
  return `<section class="park-report"><h3>This round <span>+${item.xp} XP</span></h3>
    ${parts.join(' · ')}
    ${item.medal ? `<div>${icon('crown')} ${rivals[room.rival].name} medal earned!</div>` : ''}
    ${item.levelUp ? `<div>${icon('paw')} ${rivals[standing(item.total).level - 1].name} unlocked!</div>` : ''}
    ${item.patches?.map(name => `<div>${icon('stack')} ${esc(name)} patch!</div>`).join('') || ''}
    ${item.records.length ? `<div>${item.records.map(esc).join(' · ')}</div>` : ''}</section>`
}

const canStart = (room) => !room || (!room.code && room.phase === 'result' && room.round === room.rounds)
export function canRace(index, room) {
  return canStart(room) && Number.isInteger(index) && index >= 0 && index < standing(load().xp).level
}

export function groupRace(race, room) {
  if (!canStart(room) || standing(load().xp).level < 2) return
  if (race === 'monty') return race
  if (Number.isInteger(race) && pairs[race]) return { pair: race }
}

export function nextPairButton(pair, style) {
  return button(`pair:${nextPair(load(), pair)}`, 'Next pair', style)
}

function pairCard(p, pair, room) {
  const [a, b] = pairs[pair].map(index => rivals[index])
  const result = p.pairResults[pair]
  const won = pairs.filter((_, i) => p.pairResults[i]?.won).length
  const status = result ? `${result.won ? 'Won! · ' : ''}Best score: ${result.best}` : 'Not raced yet'
  return `<section class="pair-card" data-pair="${pair}"><h3>Pair races <span>${won}/${pairs.length} won</span></h3>
    <div class="pair-controls">
      ${button('browsePair:-1', icon('back'), 'plain', 'Previous pair')}
      <div class="pair-preview">
        <div>${dog(a.avatar)}${dog(b.avatar)}</div>
        ${a.name} &amp; ${b.name}
      </div>
      ${button('browsePair:1', icon('back'), 'plain', 'Next pair')}
    </div>
    <div class="pair-footer">
      <small>${status}</small>
      ${canStart(room) ? button(`pair:${pair}`, 'Race!', 'quick', `Race ${a.name} and ${b.name}`) : ''}
    </div></section>`
}

export function browsePair(button, delta, room) {
  const card = button.closest('.pair-card')
  const pair = (+card.dataset.pair + delta + pairs.length) % pairs.length
  const parent = card.parentElement
  card.outerHTML = pairCard(load(), pair, room)
  parent.querySelector(`[data-op="browsePair:${delta}"]`).focus({ preventScroll: true })
}

function montyCard(result, room) {
  const status = result ? `${result.won ? 'Won! · ' : ''}Best: ${result.best}` : 'You vs. all three'
  return `<section class="monty-card pair-footer">
    <div>${monties.map(m => dog(m.avatar)).join('')}</div>
    <div>The Full Monty<small>${status}</small></div>
    ${canStart(room) ? button('monty', 'Race!', 'quick', 'Race the three Monties') : ''}
  </section>`
}

function rosterPage(p, level, room) {
  const rows = rivals.map(({ name, avatar, tip }, i) => {
    const locked = i >= level
    const medal = p.medals.includes(i)
    const end = locked ? `${icon('lock')} Level ${i + 1}` : canStart(room) ? button(`race:${i}`, 'Race!', 'quick', `Race ${name}`) : 'Unlocked'
    return `<div class="roster-row${locked ? ' locked' : ''}">
      ${dog(avatar)}<div>${name} ${medal ? `<span aria-label="Medal earned">${icon('crown')}</span>` : ''}${locked ? '' : `<small>${tip}</small>`}</div>
      <span>${end}</span></div>`
  }).join('')
  const full = p.medals.length === rivals.length
  return `<div class="park-column">
      ${level >= 2 ? pairCard(p, room?.pair ?? nextPair(p), room) + montyCard(p.montyResult, room) : ''}
      <section class="roster"><h3>Duels <span>${p.medals.length}/${rivals.length} medals</span></h3>
        <p>${full ? 'You beat every rival!' : 'Empty your Dogpile first to win a medal.'}</p></section>
      ${level < 2 ? `<p class="pair-unlock">${icon('lock')} Pair races at ${ranks[1].xp} XP · ${ranks[1].xp - p.xp} to go</p>` : ''}
      ${canStart(room) ? '' : '<p class="park-note">Start a race from the main menu.</p>'}
    </div>
    <section class="roster">${rows}</section>`
}

function patchShelf(skills, total) {
  const tip = ({ text, count, tier, target }) =>
    `${text} ${target ? `${count}/${target} for ${tiers[tier]}` : 'Gold earned!'}`
  const buttons = skills.map((skill, i) => {
    const { icon: shape, name, tier } = skill
    const status = tier ? tiers[tier - 1] + ' ' + name : name
    const hint = tip(skill)
    return `<button class="plain skill tier-${tier}" data-op="skill" aria-pressed="${!i}" aria-label="${status} · ${hint}" data-tip="${hint}">
      <span>${icon(shape)}</span>${name}</button>`
  }).join('')
  return `<section class="skills"><h3>Skill patches <span>${total}</span></h3>
    <div class="skill-grid">${buttons}</div>
    <p aria-live="polite">${tip(skills[0])}</p></section>`
}

function progressPage(p, room) {
  const skills = patches(p)
  const total = `${skills.reduce((n, s) => n + s.tier, 0)}/${skills.length * tiers.length}`
  return `${patchShelf(skills, total)}
    <div class="park-column">
      <section><h3>Your stats <span>${p.xp} XP</span></h3>
        <div class="park-stats">${[['Best score', p.bestScore ?? '–'], ['Best streak', p.bestRun], ['First out', p.firsts], ['Rounds', p.rounds]]
          .map(([key, n]) => `<span><b>${n}</b>${key}</span>`).join('')}</div>
      </section>
      ${!room ? button('tricks:0', icon('stack') + ' Stack puzzles', 'plain tricks-link') : ''}
      <details class="xp-help"><summary>How XP works</summary>
        <p>Unlock rivals in solo and online games. Earn 1 XP per card played in the center, plus your score if it’s positive. Finish first for 5 more XP.</p>
        <p>Quests earn ${trickXP} XP each. Lessons, puzzles and Daily Dash don’t count. Progress stays on this device.</p>
      </details>
    </div>`
}

function todayPage(p, rank, room, me, day) {
  const item = p.recent.find(r => r.id === room?.result?.id)
  const quests = goals(p, day)
  const done = quests.every(q => q.count === q.goal)
  const rows = quests.map(({ text, host, count, goal }, i) => {
    const from = item?.day === day && item.after[i] === count ? item.before[i] : count
    const complete = count === goal
    const counter = complete && from < goal ? `+${trickXP} XP` : `${count}/${goal}`
    return `<div class="trick${complete ? ' done' : ''}">
      <span class="quest-host">${dog(dogs[host].avatar)}${host}</span>
      <span>${text}${bar(count / goal * 100, from / goal * 100)}</span><span>${complete ? icon('check') : ''}${counter}</span></div>`
  }).join('')
  return `<div class="park-column">
      <div class="rank-card">${badge(rank.level)}<div>
        <h3>${rank.title}<span>${p.xp} XP</span></h3>${bar(rank.percent)}
        ${rank.next ? `${rank.next.xp - p.xp} XP to unlock ${rivals[rank.level].name}` : 'All rivals unlocked'}</div>
      </div>
      ${report(item, room, me)}
      ${!room ? dashLink(day, rank.level) : ''}
    </div>
    <section class="quests"><h3>Daily quests <span>${done ? 'All done!' : `+${trickXP} XP each`}</span></h3>${rows}</section>`
}

export function leaguePage(room, me, page) {
  const p = load(), rank = standing(p.xp), day = today()
  if (page === 'league') page = room ? 'today' : 'roster'
  const tabs = [['roster', 'Rivals'], ['today', 'Today'], ['progress', 'Progress']]
  const content = page === 'roster' ? rosterPage(p, rank.level, room) :
    page === 'progress' ? progressPage(p, room) : todayPage(p, rank, room, me, day)
  return `<div class="park-head"><h2>Park League</h2>
    <div class="levels park-nav" role="group" aria-label="Park League">
      ${tabs.map(([op, name]) => `<button type="button" class="plain${page === op ? ' active' : ''}"
        data-op="${op}" aria-pressed="${page === op}">${name}</button>`).join('')}
    </div></div>
    <div class="park-page park-${page}">${content}</div>`
}
