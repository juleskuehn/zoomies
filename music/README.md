# Write a Zoomies race tune

Start with [Loose Leash](loose-leash-148.mid), the original stand-in, or send a **type 1 MIDI file with four named tracks, eight bars of 4/4 at 148 BPM**. Put the first downbeat at 1:1 and the loop boundary at 9:1, no count-in, pickup before beat one or trailing bar. The game changes speed, so please leave tempo fixed. Any key is fine; aim for one chord per bar. This example is C | G/B | Am | F | C/G | Dm | F | G.

| Track | Suggested MIDI numbers | Role |
| --- | --- | --- |
| bass | 34–48 | One note at a time. Carries the tune even with only drums. |
| guitar | 55–72 | Short nylon chord stabs, two or three notes. Leave holes for the lead. |
| lead | 67–84 | Monophonic synth. Try two-bar calls and answers with rests. |
| drums | GM 36, 38, 42 | Kick, snare, closed hat on channel 10. Offbeat hats join late. |

480 ticks per beat, straight eighths for the grid (240 ticks); small strum delays or sixteenths within a row are fine. Aim for velocities 55–95. The tracker uses velocity squared; 127 can be unexpectedly loud. No pedal, bends or automation. The lead sustains, bass and guitar samples decay quickly. Release notes before the loop end. Solo the bass and drums, then audition the full mix at 190 BPM to check it still breathes. No separate fast mix or flourish required.

## Listen before installing

Open [Soundcheck](http://localhost:8080/static/soundcheck.html) on the running server to try the current game score. Press Play, change the fewest cards left from **6–4** to **3–2**, and listen for the pickup. Tap a part to mute it. The eight lights mark the bars; the arrangement changes on subsequent passes. The 4× boost is only for previewing. Check the normal level on phone speakers too.

To try a different song without running the game or changing the installed music, use Python with `mido` installed:

```sh
python music/import_race.py music/your-song.mid --preview /tmp/listen.html
```

Open that file in a browser. It's self-contained: the game tracker, generated samples and new score travel together. No upload, server or audio render. To check the export with Playwright, run `python tests/soundcheck.py`.

## Install your own loop

From the repository root, in a Python virtual environment:

```sh
pip install mido
python music/import_race.py music/loose-leash-148.mid --check
python music/import_race.py music/your-song.mid
```

The first command after installation checks the current MIDI against the installed pattern without writing anything. The second **replaces** `static/race-pattern.js` after validation. It preserves strums and note lengths, rescales ticks, and ignores program and controller messages. Include all four named tracks; a separate tempo track is fine. Refresh a running local game. Restore the original by importing `music/loose-leash-148.mid` without `--check`. For a release, commit the new source MIDI and pattern together and bump the shell number in `static/sw.js`.

`static/race-song.js` builds the sprint cue from the lowest three guitar notes struck together at the first strum of each bar (within 60 ticks in the same eighth). A single note or dyad gives an octave cue; no guitar uses bass instead. Give it a clear triad if you can. No Python or MIDI library runs in the game. The reference MIDI contains all parts once, not the adaptive transitions. `static/menu-song.js` and the 210 BPM menu MIDI remain independent.

## How it changes during play

The smallest public Dogpile including your own drives `RaceScore`. 10–7: 148 BPM, bass/drums with intermittent guitar. 6–4: 160, full guitar and synth replies. 3–2: 178, a single beat of rising notes on the next beat, offbeat hats and more melody. 1: 190 and an extra kick. Tempo slews by at most three BPM per eighth, never retuning samples. Four passes vary the arrangement. The master level is .026 vs .042 on the menu. Pause, shuffles and results fade out; mute cuts immediately. Starting or resuming in the sprint skips the pickup.
