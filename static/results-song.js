// An eighth note per row, as in the menu. Each finish plays once, then
// settles into the same quiet walk as the break between Dog Bowl hands.
function phrase(bpm, chords, tune, bright = false) {
  const rows = Array.from({ length: chords.length * 8 }, () => [])
  chords.forEach(([root, ...strings], i) => {
    const bar = i * 8
    for (const beat of [0, 4]) {
      rows[bar + beat].push({ voice: 'bass', pitch: root, gate: 450, velocity: beat ? 65 : 82 })
    }
    const pluck = bright ? [0, 2, 3, 5, 6] : [1, 2, 3, 5, 6]
    pluck.forEach((beat, j) => rows[bar + beat].push({
      voice: 'guitar', pitch: strings[[0, 1, 2, 1, 2][j]], gate: 400, velocity: j % 2 ? 58 : 68,
    }))
  })
  for (const [row, pitch, length] of tune) {
    rows[row].push({ voice: 'lead', pitch, gate: length * 220, velocity: bright ? 84 : 66 })
  }
  return { bpm, rows }
}

const Bb = [46, 58, 62, 65], Eb = [39, 58, 63, 67], F = [41, 57, 60, 65]
const Gm = [43, 58, 62, 67], D7 = [38, 57, 60, 66]
// Leave a little air between answers to the menu's opening F–D.
const between = phrase(112, [Bb, Bb, Eb, F, Gm, Eb, F, Bb], [
  [0,77,2], [4,74,3], [10,72,1], [11,74,2], [14,70,2], [16,67,4],
  [32,74,2], [35,70,2], [38,67,2], [43,70,2], [46,74,1], [48,72,3], [53,69,1], [54,70,5],
])
const victory = phrase(176, [Bb, Eb, F, Bb], [
  [0,70,1], [1,74,1], [2,77,2], [5,77,1], [6,82,2], [8,79,3], [12,75,2], [14,79,2],
  [16,77,2], [18,72,2], [20,77,1], [21,79,1], [22,81,2], [24,82,6],
], true)
for (const i of [0, 4, 6, 8, 12, 16, 20, 21, 22, 24]) {
  victory.rows[i].push({ voice: i % 8 ? 'snare' : 'kick', velocity: 75 })
}
// A little descending sigh in the relative minor. No endless sad trombone!
const last = phrase(90, [Gm, Eb, D7, Gm], [
  [0,74,3], [4,72,2], [6,70,2], [8,67,4], [14,70,2], [16,69,3], [20,66,3], [24,67,5],
])
export const results = { between, victory, last }

export function resultTrack(room, me) {
  if (room.round < room.rounds) return 'between'
  const { podium, high } = room.result
  const seats = podium ?? room.players
  const mine = seats.find(p => p.id === me)
  if (podium) {
    if (mine.score === podium[0].score) return 'victory'
    return mine.score === podium.at(-1).score ? 'last' : 'between'
  }
  if (room.winner == null) return 'between'
  if (room.winner === me) return 'victory'
  // Medals in a rival race require going out, not a high score. For all
  // single hands, rank the remaining dogs on points after the first out.
  const race = room.rival != null || room.pair != null || room.monty
  if (!race && high > 0 && mine.roundPoints === high) return 'victory'
  return seats.some(p => p.id !== room.winner && p.roundPoints < mine.roundPoints) ? 'between' : 'last'
}
