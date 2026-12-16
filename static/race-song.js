import { pattern } from './race-pattern.js'

export const raceRows = Array.from({ length: 64 }, () => [])
for (const [voice, notes] of Object.entries(pattern)) {
  for (const [tick, value, gate, velocity] of notes) {
    const note = velocity == null ? { voice, velocity: value } : { voice, pitch: value, gate, velocity }
    raceRows[Math.floor(tick / 240)].push({ ...note, delay: tick % 240 })
  }
}

// Use the first guitar voicing in each bar for the one-beat sprint cue.
// If the new arrangement drops guitar, use octaves of the bass instead.
const chords = Array.from({ length: 8 }, (_, bar) => {
  const rows = raceRows.slice(bar * 8, bar * 8 + 8)
  const guitar = rows.map(row => row.filter(n => n.voice === 'guitar')).find(row => row.length) ?? []
  const tones = guitar.filter(n => n.delay <= guitar[0].delay + 60).map(n => n.pitch)
  if (tones.length >= 3) return tones.sort((a, b) => a - b)
  const root = guitar[0]?.pitch ?? 60 + (rows.flat().find(n => n.voice === 'bass')?.pitch ?? 0) % 12
  return [root, root + 12, root]
})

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
      const [a, b, c] = chords[bar]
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
