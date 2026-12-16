import { emptyProgress, finishRound, goals, standing, today, trickXP } from './shared/progress.js'
import { button, icon, esc } from './ui.js'

const key = 'zoomies.park.v1'
function load() {
  try {
    const p = JSON.parse(localStorage.getItem(key))
    if (p && Number.isSafeInteger(p.xp) && p.xp >= 0 && Array.isArray(p.recent) && Array.isArray(p.counts)) return p
  } catch { /* Don't hold up the scoreboard for an unreadable save. */ }
  return emptyProgress()
}

const badge = (level) => `<span class="patch" aria-label="Level ${level}">${level}</span>`
const bar = (percent) => `<span class="xp-track"><span style="width:${percent}%"></span></span>`
export function leagueButton() {
  const p = load(), rank = standing(p.xp)
  return button('league', `${badge(rank.level)}<span>Park League${bar(rank.percent)}</span>
    <small>${p.xp} XP</small>${icon('back')}`, 'park-link')
}

// Mount once, outside the scoreboard (Ready messages and podium tabs repaint it).
export function roundReward(room, me) {
  const { result } = room
  const highlights = result.highlights?.[me]
  const player = room.players.find((p) => p.id === me)
  if (!result.id || !highlights || !player) return '' // pre-League offline save
  const p = load()
  const item = finishRound(p, {
    id: result.id, ...highlights, cards: player.played, score: player.roundPoints, first: room.winner === me,
  }, today())
  try {
    localStorage.setItem(key, JSON.stringify(p))
  } catch { return '<small class="park-note">Storage full · Progress not saved</small>' }
  const { level, title } = standing(item.total)
  const note = item.levelUp ? `Level up! ${title}` : item.completed.length ?
    `${item.completed.length} daily trick${item.completed.length > 1 ? 's' : ''} done!` :
    item.records[0] || (highlights.bestRun >= 2 ? `Best streak: ${highlights.bestRun}` : title)
  return button('league', `${badge(level)}<span>${esc(note)}</span><b>+${item.xp} XP</b>${icon('back')}`, 'plain park-reward')
}

function report(p, room, me) {
  const item = p.recent.find((r) => r.id === room?.result?.id)
  if (!item) return ''
  const player = room.players.find((q) => q.id === me)
  const parts = [`${player.played} from cards`, `${Math.max(0, player.roundPoints)} from score`]
  if (room.winner === me) parts.push('5 first out')
  if (item.completed.length) parts.push(`${trickXP * item.completed.length} tricks`)
  return `<section class="park-report"><h3>This round <span>+${item.xp} XP</span></h3>
    ${parts.join(' + ')}${item.records.length ? `<div>${item.records.map(esc).join(' · ')}</div>` : ''}</section>`
}

export function leaguePage(room, me) {
  const p = load(), rank = standing(p.xp)
  const tricks = goals(p, today()).map(({ text, icon: shape, count, goal }) => {
    const done = count === goal
    return `<div class="trick${done ? ' done' : ''}">${icon(done ? 'check' : shape)}
      <span>${text}${bar(count / goal * 100)}</span><span>${count}/${goal}</span></div>`
  }).join('')
  return `<h2>Park League</h2>
    <div class="park-page">
      <div class="rank-card">${badge(rank.level)}<div>
        <h3>${rank.title}<span>${p.xp} XP</span></h3>${bar(rank.percent)}
        ${rank.next ? `${rank.next.xp - p.xp} XP to level ${rank.level + 1}` : 'Top level!'}</div>
      </div>
      ${report(p, room, me)}
      <section><h3>Daily tricks <span>+${trickXP} XP each</span></h3>${tricks}</section>
      <section><h3>Personal bests</h3>
        <div class="park-stats">${[['Score', p.bestScore ?? '–'], ['Streak', p.bestRun], ['First out', p.firsts], ['Rounds', p.rounds]]
          .map(([key, n]) => `<span><b>${n}</b>${key}</span>`).join('')}</div>
      </section>
      <p class="park-note">1 XP per center card, plus your score if positive. Go out first for 5 extra. Solo and online rounds count. Saved on this device.</p>
    </div>`
}
