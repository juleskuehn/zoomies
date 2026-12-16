import { emptyProgress, finishRound, goals, daily, standing, today, weekFor, trickXP, patches, tiers } from './shared/progress.js'
import { dashLink } from './dash.js'
import { rivals, pairForWeek } from './shared/rivals.js'
import { button, icon, dog, esc } from './ui.js'

const key = 'zoomies.park.v1'
function load() {
  try {
    const p = JSON.parse(localStorage.getItem(key))
    if (p && Number.isSafeInteger(p.xp) && p.xp >= 0 && Array.isArray(p.recent) && Array.isArray(p.counts)) {
      return { ...emptyProgress(), ...p }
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
    id: result.id, rival: room.rival, week: room.week, ...highlights, cards: player.played, score: player.roundPoints, first: room.winner === me,
  }, today())
  try {
    localStorage.setItem(key, JSON.stringify(p))
  } catch { return '<small class="park-note">Couldn’t save progress</small>' }
  const { level, title } = standing(item.total)
  const note = headline(item, room.rival, title)
  return button('league', `${badge(level)}<span>${esc(note)}</span><b>+${item.xp} XP</b>${icon('back')}`, 'plain park-reward')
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

const canStart = (room) => !room || (room.phase === 'result' && (room.rival != null || room.week != null))
export function canRace(index, room) {
  return canStart(room) && Number.isInteger(index) && index >= 0 && index < standing(load().xp).level
}

export function weeklyRace(week, room) {
  if (canStart(room) && standing(load().xp).level >= 2 && week === weekFor(today())) return { week }
}

function weeklyCard(p, week, room) {
  const [a, b] = pairForWeek(week).map(index => rivals[index])
  const result = p.weekly?.week === week ? p.weekly : null
  const status = result ? `${result.won ? 'Won! · ' : ''}Best score: ${result.best}` : 'Empty your Dogpile first'
  return `<section class="weekly"><h3>Weekly Double <span>New pair Mondays</span></h3>
    <div class="roster-row"><div>${dog(a.avatar)}${dog(b.avatar)}</div>
      <div>${a.name} &amp; ${b.name}<small>${status}</small></div>
      ${canStart(room) ? button(`weekly:${week}`, 'Race!', 'quick', `Race ${a.name} and ${b.name}`) : ''}
    </div></section>`
}

function rosterPage(p, level, room, day) {
  const rows = rivals.map(({ name, avatar, tip }, i) => {
    const locked = i >= level
    const medal = p.medals.includes(i)
    const end = locked ? `${icon('lock')} Lv ${i + 1}` : canStart(room) ? button(`race:${i}`, 'Race!', 'quick', `Race ${name}`) : 'Open'
    return `<div class="roster-row${locked ? ' locked' : ''}">
      ${dog(avatar)}<div>${name} ${medal ? `<span aria-label="Medal earned">${icon('crown')}</span>` : ''}<small>${tip}</small></div>
      <span>${end}</span></div>`
  }).join('')
  const full = p.medals.length === rivals.length
  return `${level >= 2 ? weeklyCard(p, weekFor(day), room) : ''}
    <section class="roster"><h3>Duels <span>${p.medals.length}/${rivals.length} medals</span></h3>
    <p>${full ? 'You beat every rival!' : 'Empty your Dogpile first for a medal.'}</p>${rows}</section>
    ${canStart(room) ? '' : '<p class="park-note">Race rivals from the main menu.</p>'}`
}

function suggestedRace(p, level) {
  // Only recommend already unlocked dogs. After a sweep, offer a rematch.
  const missing = rivals.findIndex((_, i) => i < level && !p.medals.includes(i))
  const index = missing === -1 ? level - 1 : missing
  const { avatar, name } = rivals[index]
  const tip = missing === -1 ? 'Race again for XP' : 'Finish first for a medal'
  return button(`race:${index}`, `${dog(avatar)}<span>Race ${name}<small>${tip}</small></span>${icon('back')}`, 'next-race')
}

function patchShelf(skills, total, practice) {
  const buttons = skills.map(({ key, icon: shape, name, count, tier, target, text }, i) => {
    const status = tier ? tiers[tier - 1] + ' ' + name : name
    const hint = `${status} · ${text} ${target ? `${count}/${target} for ${tiers[tier]}` : 'Gold earned!'}`
    return `<button class="plain skill tier-${tier}" data-op="skill" aria-pressed="${!i}" aria-label="${hint}" data-tip="${hint}">
      <span>${icon(shape)}</span>${name}<small>${target ? `${count}/${target}` : 'Gold!'}</small></button>`
  }).join('')
  return `<section class="skills"><h3>Skill patches <span>${total}</span></h3>
    <div class="skill-grid">${buttons}</div>
    <p aria-live="polite">${skills[0].text}</p>
    ${practice ? button('tricks:0', 'Try 3 Stack puzzles', 'plain tricks-link') : ''}</section>`
}

export function leaguePage(room, me, roster) {
  const p = load(), rank = standing(p.xp)
  const skills = patches(p)
  const total = `${skills.reduce((n, s) => n + s.tier, 0)}/${skills.length * tiers.length}`
  const day = today()
  const item = p.recent.find(r => r.id === room?.result?.id)
  const quests = goals(p, day)
  const done = quests.every(q => q.count === q.goal)
  const rows = quests.map(({ text, icon: shape, count, goal }, i) => {
    const from = item?.day === day && item.after[i] === count ? item.before[i] : count
    const complete = count === goal
    const counter = complete && from < goal ? `+${trickXP} XP` : `${count}/${goal}`
    return `<div class="trick${complete ? ' done' : ''}">${icon(complete ? 'check' : shape)}
      <span>${text}${bar(count / goal * 100, from / goal * 100)}</span><span>${counter}</span></div>`
  }).join('')
  return `<h2>Park League</h2>
    <div class="park-page">
      <div class="rank-card">${badge(rank.level)}<div>
        <h3>${rank.title}<span>${p.xp} XP</span></h3>${bar(rank.percent)}
        ${rank.next ? `${rank.next.xp - p.xp} XP to race ${rivals[rank.level].name}` : `${total} skill patches`}</div>
      </div>
      <div class="levels" role="group" aria-label="Park League">
        ${button('league', 'My progress', `plain${roster ? '' : ' active'}`)}
        ${button('roster', icon('paw') + ' Race rivals', `plain${roster ? ' active' : ''}`)}
      </div>
      ${roster ? rosterPage(p, rank.level, room, day) : `
      ${report(item, room, me)}
      <section><h3>Daily quests <span>${done ? 'All done!' : `+${trickXP} XP each`}</span></h3>${rows}</section>
      ${canStart(room) ? suggestedRace(p, rank.level) : ''}
      ${!room ? dashLink() : ''}
      ${patchShelf(skills, total, !room)}
      <section><h3>Your stats</h3>
        <div class="park-stats">${[['Score', p.bestScore ?? '–'], ['Streak', p.bestRun], ['First out', p.firsts], ['Rounds', p.rounds]]
          .map(([key, n]) => `<span><b>${n}</b>${key}</span>`).join('')}</div>
      </section>
      <p class="park-note">Solo and online rounds count. Saved on this device.</p>
      <details class="xp-help"><summary>How XP works</summary>
        <p>Earn 1 XP per card you play in the center. A positive score earns that much extra. Empty your Dogpile first for another 5 XP.</p>
        <p>XP unlocks rivals. It never changes your score. Daily Dash and practice don’t count.</p>
      </details>`}
    </div>`
}
