# Write a Zoomies race tune

Start with [Loose Leash](loose-leash-148.mid), the original stand-in, or send a **type 1 MIDI file with four named tracks, eight bars of 4/4 at 148 BPM**. Put the first downbeat at 1:1 and the loop boundary at 9:1, no count-in, pickup before beat one or trailing bar. The game changes speed, so please leave tempo fixed. Any key is fine; include the eight chord names for the sprint cue. This example is C | G/B | Am | F | C/G | Dm | F | G.

| Track | Suggested MIDI numbers | Role |
| --- | --- | --- |
| bass | 34–48 | One note at a time. Carries the tune even with only drums. |
| guitar | 55–72 | Short nylon chord stabs, two or three notes. Leave holes for the lead. |
| lead | 67–84 | Monophonic synth. Try two-bar calls and answers with rests. |
| drums | GM 36, 38, 42 | Kick, snare, closed hat on channel 10. Offbeat hats join late. |

480 ticks per beat, straight eighths for the grid (240 ticks); small strum delays or sixteenths within a row are fine. Aim for velocities 55–95. The tracker uses velocity squared; 127 can be unexpectedly loud. No pedal, bends or automation. The lead sustains, bass and guitar samples decay quickly. Release notes before the loop end. Solo the bass and drums, then audition the full mix at 190 BPM to check it still breathes. No separate fast mix or flourish required.

## Implementation notes

The browser reads **`static/race-song.js`**, not the MIDI. To swap music, transcribe/export note events into `raceRows` with `voice`, MIDI `pitch` (omit for drums), `velocity`, `delay` within the row and `gate` in ticks. Update the chord voicings for the four-note pickup. The reference MIDI contains all parts once, not the adaptive transitions. `static/menu-song.js` and the 210 BPM menu MIDI remain independent.

The smallest public Dogpile including your own drives `RaceScore`. 10–7: 148 BPM, bass/drums with intermittent guitar. 6–4: 160, full guitar and synth replies. 3–2: 178, a single beat of rising notes on the next beat, offbeat hats and more melody. 1: 190 and an extra kick. Tempo slews by at most three BPM per eighth, never retuning samples. Four passes vary the arrangement. The master level is .026 vs .042 on the menu. Pause, shuffles and results fade out; mute cuts immediately. Starting or resuming in the sprint skips the pickup.
