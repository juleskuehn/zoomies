# Zoomies playbook

A living backlog for future sessions. **Build one experiment per commit.** Move shipped ideas into the playtest log with a way to try them, what could go wrong and a question for real players. The goal is to hear “one more?” around a table, not to maximize time spent in menus.

## Design boundaries

- The hand is working well, including all five Stacks in duels. Keep the single row. Playtest on a small landscape Android as well as a large one before revisiting reach or legibility. Distinguish wrong grabs from unreadable ranks.
- Keep center cards clear. Reuse sound, portrait space and the existing result strip. Respect mute, reduced motion and Race effects. No prizes for intentionally stalling or making bad moves.
- Speed, rules and deals stay fair. Never give an XP advantage in a race. Local/offline first; private by default. No ads, expiring streaks, push nags or accounts required to play.

## First experiments, in order

1. **Hear the chase.** Original, low-volume loop on the existing sample tracker. Let the smallest public Dogpile drive the arrangement. Signal the final sprint once, then leave room for card sounds. Offer effects without music. Give the composer an editable score and short brief.
2. **Race a friend on their time.** Send a Daily Dash deal and its splits in a link. Compare at each card, not against an average. Preserve the exact puzzle tomorrow, without overwriting today's records. Friendly challenges, not verified scores.
3. **Reward different ways to play.** Permanent skill patches alongside the six rivals, including a reason to learn stacking. Show progress after the top XP level. A quiet reveal after the hand, never a mid-play checklist.
4. **Make the wait social.** Try one-tap dog greetings in the online lobby. No typing, invitations or notifications during play. Limit repeats. Check that the host can still see who's ready to start.

## Other bets

| Moment | Smallest useful experiment | What would change our minds? |
| --- | --- | --- |
| First duel | Optional practice puzzle: merge two Stacks, refill, go out without touching center | If people already discover this, prioritize a Fetch recycle puzzle instead |
| Fast rounds | Play back just the last 5 seconds as a tiny optional result replay, using public events only | Skip if it slows rematches or people confuse playback with live play |
| Close match | Show “3 points behind Maple” between Dog Bowl hands, accounting for ties | Avoid if players confuse points with cards left |
| Repeated rival wins | One rotating weekly pair of rivals in a three-player race; use regular rules | Does facing Pip and Scout together feel distinct, or just harder? |
| Experienced groups | Optional mirrored duel: identical starting order per player, not identical visible draws forever | Symmetry may cause too many contested drops. Simulate first |
| Team night | Two pairs, add scores after each hand, swap partners across three rounds | Needs four connected people. Test on paper before coding |
| Lobby gaps | Offer the host a bot for empty seats; never quietly replace a disconnected human | Verify reconnect and ownership handoff before expanding |
| Rematches | Let guests ask for another Dog Bowl on the podium using the existing Ready signal | Only if hosts miss the check marks |
| Mastery | Choose one daily quest to exchange for another; no XP for a double claim | First check how often all three are realistically achievable |
| Long rounds | Short bass-only breather after a long dry spell; restore band on next play | Can players still hear a rival about to go out? |
| Music | Rival-specific opening riffs, between-round results cadence, separate shuffle break | Must fit the active chord and leave streak chimes audible |
| Accessibility | Optional higher-contrast pips and numerals, adjustable effects/music balance | Test vision separately from target sizing; no automatic hand reflow |
| Social proof | Local head-to-head history by mutual friend code | Never identify players by nickname. Defer ELO until identity, persistent storage, moderation and disconnect rules exist |

## Feedback loop

Try one lesson-free race with a new player, a few Maple rematches, a full online Bowl and a shared Dash on two devices. Ask what they noticed without pointing it out first. Record confusion and repeat plays here, not personal data. Before release run `npm test`, the relevant Playwright scripts in the README and a cached solo launch. Bump the shell on client changes.

## Playtest log

### Loose Leash — ready for ears

Play a solo round with sound on. Listen for the change when **any** Dogpile hits three. Toggle Round music in Settings for comparison. [Composer brief and editable loop](../music/README.md). Ask: could you tell the race was close without looking up? Are card cues still distinct after several hands on a phone speaker?

### Daily Dash friend races — ready for two phones

Finish either Dash and tap **Challenge a friend**. Open the link on a second device, play, then **Send my time** back. Watch the friend counter between plays and compare your time at the same card. Does this make a rematch more tempting than just sending a screenshot? Try it again tomorrow. The original deal stays playable without replacing a different day's best. A shared time is a friendly claim, not proof. Don't attach XP or rankings to it.

### Skill patches — ready for long-term play

Park League → My progress → tap a patch. Try earning Bronze Stacker in a duel, with and without auto-fill. Count a Dogpile card on a nonempty Stack or the last card of one Stack onto another. Sliding a top card back and forth or refilling a vacancy doesn't count. Firsts and personal bests carry over. Totals for combinations, 1s and 10s start with this release. Watch whether the first bronze feels attainable, especially for people who lose. Revisit gold streak after human testing. Patches award no XP and do not change card speed, opponents or rules.

### Lobby paw-fives — ready for game night

When a friend joins, tap the paw by their name. A greeting travels between the dogs, or appears on the recipient for reduced motion. No sound, chat or notifications. Four seconds between sends per person, independent of post-game paw-fives. Is the paw understandable without a label? Does anyone think it means Ready?

### Stack tricks — ready for beginners

From Help → Moving cards between Stacks, or Park League → Stacker, choose **Try 3 Stack puzzles**. No clock, center or XP. Learn to go out by stacking, then by refilling, then by choosing the right order on five Stacks. The last puzzle deliberately lets you make a legal move that leaves you stuck. Is Undo enough to see why the 8 should move before the 7? Try auto-fill both ways, then a real race against Maple. Watch whether the lesson transfers without more explanation.

### Weekly Double — ready for repeat visits

Reach level two (50 XP), then choose Park League → Race rivals. One race, two visitors, three Stacks each. Try to empty your Dogpile first. Best score and a win are recorded independently on this device; no duel medals or extra XP. New deals on rematch, new guests each Monday at local midnight. A saved race keeps its pair across reloads and can’t set a record against a new pair. Everyone gets the same 15-week rotation, even if a visitor’s duel is still locked. Does the rare Scout/Nora pairing feel exciting or discouraging at level two? Watch whether visitors prompt players to unlock their duels.
