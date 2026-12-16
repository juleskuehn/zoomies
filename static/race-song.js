// Loose Leash • C • 4/4 • 480 ticks/beat. Short, syncopated answers leave
// space for the play sounds. All layers share one eight-bar harmonic loop.
export const raceRows = Array.from({ length: 64 }, () => [])
const changes = [
  // bass, fifth, pickup, guitar voicing
  [36,43,47, [60,64,67]], // C
  [35,43,44, [59,62,67]], // G/B
  [45,40,43, [60,64,69]], // Am
  [41,36,42, [60,65,69]], // F
  [43,36,37, [60,64,67]], // C/G
  [38,45,40, [62,65,69]], // Dm
  [41,36,42, [60,65,69]], // F
  [43,38,35, [59,62,67]], // G
]
// [eighth, pitch, duration in eighths]
const melody = [
  [[0,76,1.6],[2,79,.7],[3,81,1.7],[6,79,.8]],
  [[0,74,2.6],[5,71,.8],[6,74,.8]],
  [[0,76,1.6],[2,72,.7],[3,76,1.7],[6,79,.8]],
  [[0,77,2.8],[4,72,1.6]],
  [[1,72,.7],[2,76,.7],[3,79,2.5],[6,76,.8]],
  [[0,77,1.6],[2,74,.7],[3,69,2.6]],
  [[0,72,.8],[1,74,.8],[2,77,1.6],[5,81,1.7]],
  [[0,79,1.6],[2,74,.8],[3,71,2.6],[7,74,.8]],
]
for (const [bar, [root, fifth, pickup, chord]] of changes.entries()) {
  const add = (i, voice, velocity, pitch, length, delay = 0) =>
    raceRows[8 * bar + i].push({ voice, velocity, pitch, gate: length && Math.round(length * 240), delay })
  add(0, 'bass', 98, root, 1.8)
  add(3, 'bass', 71, fifth, .78)
  add(4, 'bass', 88, root, 1.6)
  add(7, 'bass', 76, pickup, .78)
  for (const i of bar % 2 ? [2, 5, 6] : [1, 3, 6]) {
    chord.forEach((pitch, s) => add(i, 'guitar', (i === 5 ? 42 : 58) - s * 2, pitch, .68, s * 9))
  }
  for (const [i, pitch, length] of melody[bar]) add(i, 'lead', i % 2 ? 60 : 69, pitch, length)
  for (let i = 0; i < 8; i++) add(i, 'hat', i % 2 ? 38 : 56)
  add(0, 'kick', 96)
  add(4, 'kick', 85)
  if (bar % 2 === 0) add(3, 'kick', 66)
  add(2, 'snare', 76)
  add(6, 'snare', 85)
  if (bar === 7) add(7, 'snare', 58)
}

const stage = left => left <= 1 ? 3 : left <= 3 ? 2 : left <= 6 ? 1 : 0
const tempos = [148, 160, 178, 190]
export class RaceScore {
  constructor(left) {
    // Resuming a race already in the sprint shouldn't repeat the pickup.
    this.stage = this.target = stage(left)
    this.bpm = tempos[this.stage]
    this.pickup = 0
  }
  chase(left) {
    this.target = stage(left)
  }
  // Called by the audio scheduler, never by a socket message. Switch on the
  // next quarter note and ease towards the new tempo without changing key.
  next(row, pass) {
    if (row % 2 === 0) {
      if (this.stage < 2 && this.target >= 2) this.pickup = 2
      this.stage = this.target
    }
    this.bpm += Math.max(-3, Math.min(3, tempos[this.stage] - this.bpm))
    const bar = Math.floor(row / 8)
    const notes = raceRows[row].filter(({ voice }) => {
      if (voice === 'lead') {
        if (this.pickup) return false
        if (this.stage >= 2) return pass !== 2 || bar >= 4
        return this.stage === 1 && (bar + pass) % 4 < 2
      }
      if (voice === 'guitar') return this.stage > 0 || (bar + 2 * pass) % 8 >= 4
      if (voice === 'hat' && row % 2) return this.stage >= 2
      return true
    })
    if (this.pickup) {
      // Four sixteenths over one beat, always on the current chord.
      const [a, b, c] = changes[bar][3]
      const pitches = this.pickup === 2 ? [a, b] : [c, a + 12]
      pitches.forEach((pitch, i) => notes.push({
        voice: 'lead', pitch: pitch + 12, velocity: 80, gate: 99, delay: 120 * i,
      }))
      this.pickup--
    }
    if (this.stage === 3 && row % 8 === 7) notes.push({ voice: 'kick', velocity: 74 })
    return notes
  }
}
