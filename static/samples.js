// Build six short mono samples once. The tracker replays the same buffers at
// different pitches. No soundfont, network fetch or per-note synthesis.
export function makeSamples(ctx) {
  const rate = 24000
  const tau = 2 * Math.PI
  let seed = 42
  function sample(seconds, wave) {
    const buffer = ctx.createBuffer(1, Math.round(seconds * rate), rate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const noise = seed / 2147483648 - 1
      const t = i / rate
      data[i] = wave(t, noise, noise - last) * Math.min(1, t * 1200, (seconds - t) * 160)
      last = noise
    }
    return buffer
  }
  // A single seamless, softened square cycle. Repeat it until note-off.
  const lead = ctx.createBuffer(1, 64, rate)
  const cycle = lead.getChannelData(0)
  for (let i = 0; i < cycle.length; i++) {
    const phase = tau * i / cycle.length
    cycle[i] = Math.sin(phase) + .24 * Math.sin(3 * phase) + .09 * Math.sin(5 * phase)
  }
  const bass = sample(.59, (t, noise) => {
    const p = tau * 87.307 * t
    return .64 * Math.sin(p) * Math.exp(-2.7 * t) + .36 * Math.sin(2 * p) * Math.exp(-5 * t)
      + .18 * Math.sin(3 * p) * Math.exp(-10 * t) + .09 * noise * Math.exp(-200 * t)
  })
  const guitar = sample(.53, (t, noise) => {
    const p = tau * 329.628 * t
    return .52 * Math.sin(p) * Math.exp(-5.2 * t) + .32 * Math.sin(2.001 * p) * Math.exp(-9 * t)
      + .21 * Math.sin(3.004 * p) * Math.exp(-14 * t) + .13 * Math.sin(5.012 * p) * Math.exp(-24 * t)
      + .13 * noise * Math.exp(-170 * t)
  })
  const kick = sample(.24, (t, noise) =>
    Math.sin(tau * (55 * t + 2.1 * (1 - Math.exp(-68 * t)))) * Math.exp(-19 * t) + .21 * noise * Math.exp(-310 * t))
  const snare = sample(.21, (t, noise, high) =>
    (.46 * noise + .22 * high) * Math.exp(-24 * t) + .45 * Math.sin(tau * 188 * t) * Math.exp(-41 * t))
  const hat = sample(.095, (t, _, high) => high * Math.exp(-59 * t))
  return {
    lead: { buffer: lead, root: rate / cycle.length, level: .34, loop: true },
    bass: { buffer: bass, root: 87.307, level: .62 },
    guitar: { buffer: guitar, root: 329.628, level: .77 },
    kick: { buffer: kick, level: .9 },
    snare: { buffer: snare, level: .86 },
    hat: { buffer: hat, level: .48 },
  }
}
