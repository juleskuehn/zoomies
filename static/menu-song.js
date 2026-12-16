// My Sweet Furry Pet • B♭ • 4/4. One tracker row is an eighth note (240 MIDI ticks).
// The same eight bars repeat under four different arrangements.
export const tempo = 210
export const rows = Array.from({ length: 64 }, () => [])

// [row, MIDI pitch, gate in ticks, velocity]
const lead = [
  [0,77,960,90], [4,74,896,80],
  [8,77,416,80], [10,79,220,73], [11,74,656,73],
  [16,72,416,84], [18,70,416,80], [20,72,416,73], [22,70,416,73],
  [24,72,416,73], [26,74,220,73], [27,67,656,73],
  [32,67,896,77], [36,70,896,73],
  [40,72,416,73], [42,74,220,73], [43,77,656,73],
  [48,79,416,77], [50,77,416,73], [52,74,416,73], [54,72,220,73], [55,70,1616,73],
]
const bass = [
  [0,46,436,97], [4,46,436,81],
  [8,46,436,81], [11,46,210,73], [13,46,210,73], [14,41,436,73],
  [16,39,436,93], [20,39,436,88],
  [24,39,436,88], [27,39,210,80], [29,39,210,80], [30,38,436,80],
  [32,36,436,100], [34,36,436,80], [36,38,436,88], [38,38,436,80],
  [40,39,436,88], [42,39,210,80], [43,41,436,80], [46,38,436,77],
  [48,39,210,100], [50,39,436,80], [52,41,436,88], [54,41,436,80],
  [56,34,480,94], [58,41,480,85], [60,43,480,88], [62,45,480,90],
]
for (const [voice, part] of Object.entries({ lead, bass })) {
  for (const [row, pitch, gate, velocity] of part) rows[row].push({ voice, pitch, gate, velocity })
}

// Stagger the strings slightly. Upstrokes just brush the top two strings.
const Bb = [58, 62, 65], Eb = [58, 63, 67], Cm = [60, 63, 67], F = [60, 65, 69], F7 = [63, 65, 69]
for (const [chord, strokes] of [
  [Bb, [0, 2, 6, 8, 11, 14]], [Eb, [16, 18, 22, 24, 27, 30]],
  [Cm, [32, 34]], [Bb, [36, 38]], [Eb, [40]], [F, [43]],
  [Eb, [46, 48, 50]], [F, [52]], [F7, [54]], [Bb, [56, 58, 62]],
]) {
  for (const row of strokes) {
    const down = row % 4 === 0 || row % 8 === 3
    const strings = down ? chord : [chord[2], chord[1]]
    strings.forEach((pitch, i) => rows[row].push({
      voice: 'guitar', pitch, gate: down ? 354 : 209, velocity: (down ? 67 : 54) - 2 * i, delay: i * 10,
    }))
  }
}

for (let i = 0; i < rows.length; i += 2) {
  rows[i].push({ voice: 'hat', velocity: i % 4 ? 48 : 62 })
  if (i % 4) rows[i].push({ voice: 'snare', velocity: i % 8 === 2 ? 83 : 88 })
}
for (const i of [0,4,8,11,13, 16,20,24,27,29,31, 32,36,40,43,45,47, 48,52,53,56,60,63]) {
  rows[i].push({ voice: 'kick', velocity: i % 16 === 0 ? 99 : i % 4 === 0 ? 91 : i % 16 === 11 ? 80 : 69 })
}

// Bar ranges [from, to) per pass. The bass stays in throughout.
export const arrangement = [
  { lead: [0, 8], guitar: [0, 8], drums: [0, 8] },
  { guitar: [0, 8], drums: [0, 8] },
  { lead: [0, 8], guitar: [0, 4], drums: [1, 8] },
  { guitar: [6, 8], drums: [0, 8] },
]
