# Zoomies playbook

Read [the graveyard and design decisions](graveyard.md) before selecting new work.

A living backlog for future sessions. **Build one experiment per commit.** Move shipped ideas into the playtest log with a way to try them, what could go wrong and a question for real players. The goal is to hear “one more?” around a table, not to maximize time spent in menus.

## Current priorities — December 2026

[Winter review and open ideas](winter-review.md). Try the [24-dog picker](#neighbourhood-dogs) on a small phone. [The Full Monty](winter-review.md#bonus-dogs-and-races) is ready for a race at 50 XP. The 6, vibration and 11s Dash target tested well. Watch the shorter Highlights list cycle back to the podium; tap anywhere to hold a view. Leave bot speed, XP thresholds and the in-round composition alone. Collect Ottawa park references now; no art change needed yet.

[Unlock more of the neighbourhood](neighbourhood.md) — the full dialogue brainstorm, scene sketches, friendships, solo progression, the retired Game Night experiment, music and Dash percentile ideas.

## Design boundaries

- The hand is working well, including all five Stacks in duels. Keep the single row. Playtest on a small landscape Android as well as a large one before revisiting reach or legibility. Distinguish wrong grabs from unreadable ranks.
- Keep center cards clear. Reuse sound, portrait space and the existing result strip. Respect mute and reduced motion. No prizes for intentionally stalling or making bad moves.
- Speed, rules and deals stay fair. Never give an XP advantage in a race. Local/offline first; private by default. No ads, expiring streaks, push nags or accounts required to play.

## Next playtest: one evening, two phones

Everything in the [playtest log](#playtest-log) is implemented, **not** validated with players. Don't introduce the features first. Let one player start fresh and put the other on a profile with 50+ XP. Use landscape and the same reachable host on both phones (not `localhost`).

1. **A solo round, then Penny.** When did they notice someone was about to go out? Compare one rematch with Music off. If they miss card cues, reduce the lead before adding more flourishes.
2. **An untimed Stack puzzle, then another duel.** Did they go out using a Stack? If the lesson worked but they couldn't find it unprompted, link to it from the first duel result rather than adding more tutorial text.
3. **A three-hand Dog Bowl.** Invite the other phone. Watch how they pass the time in the lobby. Between hands ask who is winning, by how much and why. If both players ask for a replay of the finish, prioritize the short replay below.
4. **Try a Daily Dash.** Record a first attempt and a retry, noting layout and phone orientation. Does the target encourage a second run? Can they explain when the timer starts?
5. **Hand the menu back.** Which, if any, do they voluntarily play again? Record observable choices and frustrations here, not names. With the 50+ XP profile, can they find a pair race without prompting? Can they tell what time to beat on a fresh Daily Dash?

## Feedback from the latest playtest

- **Game Night — removed.** A persistent header button, score table and rules were too much reading for too little fun. Keep the existing Dog Bowl podium. Only revisit if people actually ask “how many have we won tonight?” Smallest possible experiment: a win tally next to the winner on the existing podium, no extra screen, button or explanation.
- **Highlights — leave alone for now.** Most cards, best round and first-outs can feel like a repeat of the podium. Before changing them, ask what anyone learned that they didn’t already know. A real surprise (a last-hand comeback, for example) might be worth more than a full list. Don’t add another page of stats.
- **Dialogue — more, please.** The voices feel promising, not final. Let the owner play longer and write lines in `static/dialogue.js`. Give every solo hand a speaker, without slowing the deal. The last-place tune still needs a listen from the owner.
- **XP — avoid dead ends.** A tap mid-Bowl leads to a roster with no playable races. Keep awarding progress per hand, leave the break for the next hand, and offer a link only when races can actually start.

## First neighbourhood playtest — proposals, not shipped

- **Pick the address before people install.** Use a subdomain of a domain you own, e.g. `zoomies.example.ca`, on the current [Render service](https://render.com/docs/custom-domains). A different origin won't see the old PWA's local progress. [Free compute](https://render.com/docs/free) can still sleep. Open it yourself before scheduled sessions. Consider one paid instance only when cold starts spoil unscheduled games. Paid compute alone will not preserve in-memory rooms or leaderboards.
- **Try two small groups.** Invite a few dog owners and a group with no connection to the dogs. Give each group the link, not a walkthrough. Can somebody host and get others into a game via QR? Note unprompted rematches, return visits and whether someone else organizes the next game. Ask what they would miss if it disappeared.
- **Daily Dash:** see [the percentile proposal](neighbourhood.md) before adding a public board.
- **If hosting starts costing money**, try one optional “Buy Nora a treat” link in Help, shared across games if useful. No interrupted rematches, paid advantages or ad screens. Compare contributions with actual costs before building a shop.

## Open bets

| Moment | Smallest useful experiment | What would change our minds? |
| --- | --- | --- |
| Second lesson | Fetch puzzle: play one card to change which card comes up after recycling | Wait until players can explain the Stack puzzles without help |
| Fast rounds | Play back just the last 5 seconds as a tiny optional result replay, using public events only | Skip if it slows rematches or people confuse playback with live play |
| Experienced groups | Optional mirrored duel: identical starting order per player, not identical visible draws forever | Symmetry may cause too many contested drops. Simulate first |
| Team night | Two pairs, add scores after each hand, swap partners across three rounds | Needs four connected people. Test on paper before coding |
| Lobby gaps | Let guests try a two-move puzzle while the host waits for more people | Only if wait times justify it. Never miss a start or cover Ready |
| Rematches | Let guests ask for another Dog Bowl on the podium using the existing Ready signal | Only if hosts miss the check marks |
| Mastery | Choose one daily quest to exchange for another; no XP for a double claim | First check how often all three are realistically achievable |
| Long rounds | Short bass-only breather after a long dry spell; restore band on next play | Can players still hear a rival about to go out? |
| Music | Try a short finish phrase and a quieter variation between Dog Bowl hands before considering rival riffs or shuffle music | Does it complement the win chime and stop promptly on Next round? |
| Accessibility | Optional higher-contrast pips and numerals, adjustable effects/music balance | Test vision separately from target sizing; no automatic hand reflow |
| Social proof | Local head-to-head history by mutual friend code | Never identify players by nickname. Defer ELO until identity, persistent storage, moderation and disconnect rules exist |

## Feedback loop

Let a new player pick their own route from the home screen, a few Penny rematches, a full online Bowl and a timed Daily Dash. Ask what they noticed without pointing it out first. Record confusion and repeat plays here, not personal data. Before release run `npm test`, the relevant Playwright scripts in the README and a cached solo launch. Bump the shell on client changes.

## Playtest log

- **Neighbourhood voices:** race Penny, then a pair and the Monties. Rematch without leaving, try a matching portrait and a close finish. Do the voices in `static/dialogue.js` fit the real dogs? Can you still read the deal in time? Listen for lines that wear thin. Every regular 3–2–1 has a line. Play a five-round Bowl to hear the later laps. Bean calls the start for human-only tables. Keep active play, shuffles and multiplayer results free of chatter. [More ideas and the original sketches](neighbourhood.md).

- **Results music:** compare a Bowl break, a joint win and a last-place finish. Can you hear the difference? Does the minor-key ending feel sympathetic or annoying? Try Ready during the fanfare.

### Neighbourhood dogs

Sadie, Lady, Willa and Toto join the pack in Settings, invitations and ordinary bot games. Pick Willa and Willow in turn: are they easy to distinguish? Frankie and Hakka wear their original coats; Cocoa and Barkley keep their updated colours. Check that Frankie sits beside Blonde Monty and both groups of friends stay together in either orientation. Blonde Monty and Pom Monty take Yuki’s and Hank’s portrait slots respectively, including for saved profiles. The six League rivals are unchanged. Try picking Frankie and Hakka by their ears at phone size, then tell Cocoa and Monty apart on the board. Does Willow look like a black-and-tan Nora? Check Lucy Loo's beard on the podium. Rotate the phone: can you reach all 24 dogs and Save without scrolling? The portrait should never replace your nickname.

### Cards and Settings — ready for small screens

Try a five-Stack duel at phone size. Count 6/8 misreads separately from wrong taps. Only the 6 on full cards changed. Pick several portraits as a guest, then race a rival with the same nickname. Can you spot your score? Find **? → Add to home screen** from Home without scrolling in landscape. On a phone with vibration, try audio muted and vibration on, then Music off and effects on.

### Park League — Rivals first

Home opens **Rivals**. Check the pair unlock notice on a fresh profile. At 50 XP, can players find an unbeaten pair and return to a favourite? **Today** holds Daily Dash and quests. After a round, the XP strip opens Today with the breakdown instead of Dash. **Progress** holds patches, stats, Stack puzzles and XP details.

### Coach Bean — ready for a first-time player

Let someone who has never played choose what to do. On a fresh profile, **Learn to play** appears on Home and in Play solo. It retires after either lesson, a first-out finish or three scored rounds. No interruptions after a loss. For return visits use **? → Start tutorial**. The practice hand leads into the guided race. Neither changes XP, patches, quests, duel medals, normal hints or the saved solo settings.

- **Practice:** Before the 5 lands on the 6, ask “What will happen to the 8?” Check that they connect a taller Stack to a smaller Dogpile, not a new pile they must clear. Check manual refill separately. The first Fetch flip is deliberately unplayable; the second scores and opens a finish. Can they tell flipping apart from scoring?
- **Guided race:** Two Chill opponents, five Dogpile cards each, a planned opening and shuffled remainder. Try an alternative to Bean’s suggestion. Tap **Ask Bean**, or wait about 5½ seconds. Both opponents wait until a move, flip or Resume. Does the player notice they can keep playing during the pause? Do they recognize the opportunity to stack without a script?
- **Play a Chill round:** Full scoring, ten-card Dogpiles, two opponents. Bean stays for the first solo Chill hand after the guided race. He only pauses if asked. Does the player find him? A first-out win with at least three left for each bot suggests Easy. Play again opens solo setup with the finished settings; it never raises the speed automatically.
- **Getting unstuck:** In solo Chill and Easy, check a 27-card Fetch pile (9 flips) and a 25-card one (25 flips). Check that the bots speed up gradually over seven seconds after three flips without a useful move anywhere in the cycle; after two cycles, optional stacking alone should not block it. Protect even a shared play that has been flipped past. If all hands are blocked, bring the existing shuffle forward only after a full pass. Test with people who only play to the middle, not just expert stackers. A new opening must restore a full reaction window even if two bots were due together. No catch-up in hosted games, rival challenges or lessons.

### Loose Leash — ready for ears

Play a solo round with sound on. Listen for the change when **any** Dogpile hits three. Toggle Music in Settings for comparison. [Composer brief and editable loop](../music/README.md). Ask: could you tell the race was close without looking up? Are card cues still distinct after several hands on a phone speaker?

### Daily Dash — tune the pace

Try 12 cards in under 10s with 3 Stacks, then under 11s with 5 Stacks (level 3+). The clock starts on the first legal move. Are both targets attainable with practice and challenging at more than one card per second? Check that missing a goal still encourages a retry. No sharing prompt or XP.

### Skill patches — ready for long-term play

Park League → Progress → tap a patch. Try earning Bronze Stacker in a duel, with and without auto-fill. Count a Dogpile card on a nonempty Stack or the last card of one Stack onto another. Sliding a top card back and forth or refilling a vacancy doesn't count. Firsts and personal bests carry over. Totals for combinations, 1s and 10s start with this release. Watch whether the first bronze feels attainable, especially for people who lose. Revisit gold streak after human testing. Patches award no XP and do not change card speed, opponents or rules.

### Lobby paw-fives — ready for game night

When a friend joins, tap the paw by their name. A greeting travels between the dogs, or appears on the recipient for reduced motion. No sound, chat or notifications. Four seconds between sends per person, independent of post-game paw-fives. Is the paw understandable without a label? Does anyone think it means Ready?

### Stack puzzles — ready for beginners

From Park League → Progress, choose **Stack puzzles**. No clock, center or XP. Learn to go out by stacking, then by refilling, then by choosing the right order on five Stacks. The last puzzle deliberately lets you make a legal move that leaves you stuck. Is Undo enough to see why the 8 should move before the 7? Try auto-fill both ways, then a real race against Penny. Watch whether the lesson transfers without more explanation.

### Pair races — play at your own pace

Reach level two (50 XP), then choose Park League → Rivals. All 15 pairs are available, including dogs with locked duels. The picker starts with the easiest pair not yet beaten. The arrows let you pick a different pair before starting. After a race, **Next pair** skips pairs you’ve beaten if possible. You can move on after a loss or rematch after a win. No waiting for a new week. Wins and best scores are separate for each pair; XP is normal and medals are still for duels only. The last Weekly Double record and any unfinished game carry over to their original pair.

Playtest: can someone find a new pair and return to a previous favorite without extra instructions? Can they tell which pairs they’ve beaten?

### Dog Bowl points gap — ready for a full match

After the first hand look for the gap next to Total scores. Check a tie and a hand where the first finisher didn't have the highest score. The comparison is your cumulative points versus the best *other* player, not the number of cards left. Does that distinction survive a fast rematch?

### Soundcheck — ready for a composer

Use the [listening page](http://localhost:8080/static/soundcheck.html) or [export any valid MIDI](../music/README.md) to a single offline HTML file. Mute everything but bass and drums, switch through the four stages, then restore the band. Try the sprint pickup in each bar. Check the quiet in-game level before judging the 4× preview. No changes to the player's mix or profile.

### Rival personalities — collect feedback before changing

The differences in strategy haven’t felt as meaningful as speed. Keep the Park League personalities for now. They do not affect ordinary Chill or Easy bots. Reassess after playing the new solo pacing rather than adding more quirks or removing the rivals outright.
