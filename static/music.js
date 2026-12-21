import { results } from './results-song.js'
import { RaceScore, raceRows } from './race-song.js'
import { makeSamples } from './samples.js'
import { arrangement, rows, tempo } from './menu-song.js'

// Schedule short batches on the audio clock, not one timer per note. A tempo
// change affects the next unscheduled row, never a sample's playback pitch.
export class Tracker {
  constructor(ctx) {
    this.ctx = ctx
    this.samples = makeSamples(ctx)
    this.bpm = tempo
    this.channels = {}
  }
  setTempo(bpm) {
    if (Number.isFinite(bpm) && bpm >= 30 && bpm <= 400) this.bpm = bpm
  }
  setLevel(part, level) {
    this.channels[part].gain.setTargetAtTime(level, this.ctx.currentTime, .02)
  }
  start(track = null) {
    const racing = typeof track === 'number'
    const scene = racing ? 'race' : track
    if (this.output && this.scene === scene) {
      this.race?.chase(track)
      return
    }
    if (this.output) this.stop(false)
    this.scene = scene
    this.result = results[scene]
    this.race = racing ? new RaceScore(track) : null
    this.bpm = this.race?.bpm ?? this.result?.bpm ?? tempo
    if (this.fading) this.stop(false)
    const ctx = this.ctx
    this.output = ctx.createGain()
    this.output.gain.value = 0
    this.output.gain.setTargetAtTime(racing ? .026 : .042, ctx.currentTime, .035)
    this.output.connect(ctx.destination)
    for (const part of ['lead', 'guitar', 'bass', 'drums']) {
      this.channels[part] = ctx.createGain()
      this.channels[part].connect(this.output)
    }
    this.row = this.pass = 0
    this.next = ctx.currentTime + .025
    this.schedule()
    this.timer = setInterval(() => this.schedule(), 35)
  }
  stop(fade = true) {
    if (!this.output && (fade || !this.fading)) return
    clearInterval(this.timer)
    const bus = this.output ?? this.fading
    const now = this.ctx.currentTime
    const duration = !fade ? .02 : this.race ? .32 : .8
    // Keep playing through the fade. Cutting off new notes immediately
    // leaves only the tail of the last short sample to fade out.
    if (fade) this.schedule(now, duration)
    const level = bus.gain.value
    bus.gain.cancelScheduledValues(now)
    bus.gain.setValueAtTime(level, now)
    bus.gain.linearRampToValueAtTime(0, now + duration)
    this.output = null
    this.fading = fade ? bus : null
    setTimeout(() => {
      bus.disconnect()
      if (this.fading === bus) this.fading = null
    }, duration * 1000 + 80)
  }
  schedule(now = this.ctx.currentTime, horizon = .125) {
    // Don't fire a burst of late notes after a device interruption.
    if (this.next < now) this.next = now + .01
    while (this.next < now + horizon) {
      const pattern = this.race ? raceRows : this.result?.rows ?? rows
      const notes = this.race ? this.race.next(this.row, this.pass) : pattern[this.row]
      if (this.race) this.bpm = this.race.bpm
      const step = 30 / this.bpm
      const mix = arrangement[this.pass]
      for (const note of notes) {
        const part = note.pitch == null ? 'drums' : note.voice
        if (!this.race && !this.result && part !== 'bass') {
          const range = mix[part]
          if (!range || this.row < range[0] * 8 || this.row >= range[1] * 8) continue
        }
        this.play(note, this.channels[part], this.next, step / 240)
      }
      this.next += step
      if (++this.row === pattern.length) {
        this.row = 0
        if (this.result) {
          // Keep the requested scene: Ready and seat changes must not replay the sting.
          this.result = results.between
          this.bpm = this.result.bpm
        } else this.pass = (this.pass + 1) % (this.race ? 4 : arrangement.length)
      }
    }
  }
  play({ voice, pitch, velocity, gate, delay = 0 }, channel, time, tick) {
    const sample = this.samples[voice]
    const source = this.ctx.createBufferSource()
    const gain = this.ctx.createGain()
    source.buffer = sample.buffer
    source.connect(gain).connect(channel)
    const start = time + delay * tick
    const level = sample.level * (velocity / 100) ** 2
    gain.gain.value = level
    if (pitch != null) {
      source.playbackRate.value = 440 * 2 ** ((pitch - 69) / 12) / sample.root
      if (sample.loop) {
        source.loop = true
        gain.gain.setValueAtTime(0, start)
        gain.gain.linearRampToValueAtTime(level, start + .007)
        gain.gain.setTargetAtTime(level * .72, start + .007, .085)
      }
      const release = start + gate * tick
      gain.gain.setTargetAtTime(0, release, .012)
    }
    source.start(start)
    if (pitch != null) source.stop(start + gate * tick + .08)
  }
}
