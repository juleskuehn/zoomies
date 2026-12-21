# Unlock more of the neighbourhood

[Back to the playbook](playbook.md) · A conversation sparked by Otis’s owner. The brainstorm below is preserved in the original voice, including sketches and provisional personalities, not a specification or a list of shipped features.

## Decisions after the conversation

- **Playtest update:** [Game Night was tried and removed](playbook.md#feedback-from-the-latest-playtest); the original proposal below is historical. Keep the music, including the sad last-place tune, and expand the character dialogue. Give the dogs room to talk before and after a race without adding a tap, pausing the clock or reorganizing quests. Try the Monties first!
- **Correction on Daily Dash:** a single server can keep today's results in memory or on temporary disk. Persistence is optional, not a prerequisite. An opt-in trial could aggregate one best per anonymous device, day, deal version and layout. Expire old samples, disclose that results are self-reported and the comparison is against participating players since the last reset, and suppress percentiles for small samples. Sleeping, restarting or redeploying can wipe the pool. Don't invent a comparison or upload offline play by default. No analytics planned for this pass.
- **Later:** test the link between quick play and rivals, real friendships and special encounters. Keep the free game intact. “Buy Nora a treat” can wait. Replay is parked.

---

Oh, I **really** like your brother's idea. I think this might actually be the most promising direction for the single-player experience that we've discussed so far.

It also makes all the time we've spent getting the dogs looking just right considerably more worthwhile.

## 1. Give the dogs personalities

At the moment, we've built a game with 24 characters, but functionally they're mostly just avatars. Even the six rivals with distinct playing styles don't necessarily *feel* like distinct characters.

I'd love for people to develop favourites and grudges.

> "Oh god, not Penny again."
>
> "I love playing against Willow."
>
> "I finally beat that smug little Pomeranian."

That's much more interesting than being able to beat a level 4 computer opponent.

### The pre-race introductions

I'm imagining something quite close to your Soul Calibur reference, but extremely lightweight. Existing animated portraits, little speech bubbles, perhaps a little musical sting. Something that fits the aesthetic we've already established.

For instance, imagine selecting Nora as a rival:

```text
       ┌──────────────────────────────┐
       │  Oh! Are we racing?          │
       │  I thought we were walking.  │
       └───────────┬──────────────────┘
                   ▼
                 [Nora]

           YOU  vs  NORA

                [ Race! ]
```

Or selecting a pair:

```text
     [Nora]                 [Cleo]

  "Race you to            "You're on."
   the hill!"
```

Or, obviously:

### THE FULL MONTY

| Black Monty | Blonde Monty | Pom Monty |
|---|---|---|
| "I'm Monty." | "I'm also Monty." | "I'M MONTY." |

I mean, come on. We have to do that one. 😂

### Post-race dialogue

I actually think this might be even more valuable than the introductions. Especially if the dialogue reacts to what happened during the game.

Some hypothetical examples, subject to your corrections regarding their actual personalities:

| Character | Situation | Dialogue |
|---|---|---|
| Willow | Wins | "Do I get a treat now?" |
| Willow | Loses | "Do I still get a treat?" |
| Cleo | Beats Nora | "Race you back?" |
| Nora | Loses to Cleo | "Best two out of three!" |
| Otis | Wins | "I barely moved." |
| Cocoa | Wins | "Saw that coming." |
| Lucy Loo | Wins | "Oh, how lovely." |
| Pom Monty | Wins | "I AM ENORMOUS." |
| Black Monty | Loses | "How undignified." |
| Barkley | Loses | "That was fun! Again!" |
| Toto | Wins | "Everyone's where they should be." |
| Sadie | Wins narrowly | "Phew." |

I would particularly enjoy having some dogs who are genuinely happy for you when you win, some who are terrible losers, some who barely understand what's happening, and some who take the whole thing *extremely* seriously.

And unlike changing the actual bot behaviour, we can make those differences really apparent.

### Context-sensitive dialogue

We already collect quite a lot of interesting information during a round for achievements and highlights. We could use that information to choose dialogue.

- You win with one card left in your opponent's Dogpile.
- You win three consecutive races against the same dog.
- You beat a dog for the first time.
- You lose despite playing the most cards.
- A dog wins without scoring particularly well.
- You come back for a rematch immediately.
- You return to a rival you haven't raced in ages.
- Two particular dogs are paired together.
- Your selected portrait is the same as your opponent's.

That last one could be particularly funny.

> **Nora:** "Wait a minute."

Or:

> **Monty:** "Another one?!"

This would give the illusion of a much more sophisticated cast of characters without needing any runtime AI, external services or expensive new game mechanics. Just a well-written collection of dialogue with some sensible selection rules.

### The important constraint: don't make me wait

I would be quite strict about this.

- No dialogue during active play.
- No mandatory reading.
- No extra tap between finishing a round and rematching.
- No slow typewriter effect.
- Nothing that interrupts multiplayer.
- Don't repeat the same line constantly.
- Sometimes let a dog say nothing at all.

Use the natural pauses already in the game. The race setup, countdown where appropriate, results screen and podium.

I wouldn't even introduce a general-purpose cutscene system at first. There's a lot we can do with portraits and bubbles.

---

## 2. Make solo play feel like a journey

I think what you're getting at regarding Park League is exactly right.

Currently, the game is conceptually divided like this:

```text
Play solo
    └── Play a normal game

Park League
    ├── Rivals
    ├── Pairs
    ├── Quests
    ├── Daily Dash
    ├── Puzzles
    ├── Achievements
    └── Progress
```

But realistically, most new players are going to press **Play solo**. That's where we should be introducing them to the world we've created.

I wouldn't necessarily merge the two screens completely. I would instead start by connecting them much more deliberately.

### A possible solo screen

```text
               PLAY SOLO

       ┌──────────────────────────┐
       │  [Penny]                 │
       │  "Ready for a rematch?"  │
       │                          │
       │     [ Race Penny ]       │
       └──────────────────────────┘

             Quick game

   Opponents       1   2   3
   Speed         Chill Easy Med Hard
   Rounds          1   3   5

                [ Deal! ]

            All rivals  →
```

That's just a conceptual sketch. I'm conscious of our space constraints here, and wouldn't want to make starting a quick game more difficult.

The point is that there's something **personally relevant** to do when you open the game.

The featured opportunity could change depending on your progress:

- You've just finished the tutorial. Penny wants to race.
- You beat Penny. Another rival has noticed.
- You've unlocked pairs. Two dogs are waiting for you.
- You lost your previous race. Your opponent is offering a rematch.
- You've earned all the individual medals. The Full Monty awaits.
- You've beaten everything. A particular combination of dogs is looking for another go.

No artificial waiting, no required daily attendance, no restricting access to races people have already unlocked.

### Another possibility: make the results screen do the work

Actually, I might favour this as the **first experiment**, because it requires fewer changes to the existing home screen.

You finish a normal solo game, and amongst the results:

```text
    [Penny]  "Think you can beat me
              without those two helping?"

                [ Race Penny ]

          [ Play again ]   [ Home ]
```

Now a regular solo game has naturally led you into a duel.

Then after that duel:

```text
    [Cleo]    "That was pretty good."

    [Nora]    "Let's see you beat BOTH of us."

              [ Race the pair ]
```

This would start to feel like a little campaign, despite the fact that underneath it's still the exact same set of game modes.

**You don't need much of a story. You just need relationships.**

---

## 3. The dogs' real personalities could drive the design

I would love to eventually do a little character-development session with you specifically for this.

For each dog, we could establish:

- One or two defining personality traits.
- Their attitude toward winning and losing.
- Their vocabulary or manner of speaking.
- Their friendships and rivalries.
- A particular obsession or running joke.
- Whether they're actually good at the game, or just think they are.

For example, based on what I know so far:

| Dog | Possible characterization |
|---|---|
| Nora | Friendly, enthusiastic, loves an adventure with Cleo. |
| Cleo | Confident, competitive, always ready for nonsense with Nora. |
| Willow | Everything is ultimately a negotiation for treats. |
| Lucy Loo | Impeccably polite, perhaps a little dramatic. |
| Black Monty | Dignified, proper, takes pride in technique. |
| Blonde Monty | Easygoing, friendly with Frankie. |
| Pom Monty | Absolutely convinced he is the biggest dog at the park. |
| Barkley | Delighted to be included, regardless of outcome. |
| Toto | Wants everything organized and everybody accounted for. |

Obviously I'm making some of these up! Your knowledge of the actual dogs is what would make this great.

I'd also resist making every dog a comedian. Some of the funniest characters would be the ones with completely straight-faced dialogue.

And now that we have multiple local dog friendships represented, I would seriously consider expanding the pair racing concept beyond the mathematical combinations of the original six rivals.

### Special encounters

- **The Full Monty** — already exists!
- **Best Friends** — Nora & Cleo.
- **The Usual Suspects** — Frankie & Blonde Monty.
- **Treat Committee** — Willow and another particularly food-motivated dog.
- **Big Dogs Only** — featuring Pom Monty, naturally.

These could be distinct little events with unique introductory exchanges, without complicating the existing 15-pair completion system.

---

## 4. Session leaderboard — ready to implement

Yes, I'd be quite happy to do this now.

I would call it something like **Game Night**, **Tonight's standings**, or simply **Standings**.

I'm imagining a cumulative record within the multiplayer room:

| | Player | Bowls | First out | Best |
|---|---|---:|---:|---:|
| 🥇 | Nora | 3 | 6 | 32 |
| 🥈 | Otis | 2 | 5 | 29 |
| 🥉 | Waffles | 1 | 4 | 35 |
| | Cleo | 0 | 3 | 26 |

With the following rules:

- Persists when you play another match in the same room.
- Includes bots, clearly distinguished.
- A completed single-round match counts as a match win, just as a completed multi-round Bowl does.
- First-outs and best individual round scores recorded separately.
- No credit for abandoned matches.
- Survives temporary disconnects and reconnections.
- Disappears when the room closes.
- No accounts, database or changes to XP.

I'd lean towards preserving the standings when another player joins, rather than resetting everybody's scores. That feels more like a casual evening of games. We'd need to handle departed players sensibly.

I would also **not** give it another automatic results screen to cycle through. We have enough of those. Access it on demand from the multiplayer lobby and results.

There's a nice opportunity here for a little personality too. Imagine Otis sitting at the top of the standings with a speech bubble:

> "Are we keeping score? I hadn't noticed."

---

## 5. Between-round and victory music — also ready

I think we should do this now as well.

We already have the tracker, instruments and musical material available locally. I'd approach it as a miniature soundtrack:

| Situation | Music |
|---|---|
| Home and menus | Existing menu tune |
| Active round | Existing race music, unchanged |
| Somebody goes out | Existing sound effect |
| Between championship rounds | A relaxed variation of the menu melody |
| Final victory / podium | Short, triumphant arrangement |
| Final defeat | A cheerful, slightly cheeky alternative |

For the between-round track I'm thinking a much lighter arrangement, perhaps bass, plucked accompaniment and occasional fragments of the main melody. Something that makes it pleasant to sit there while somebody else is looking at the scores.

For victory, maybe eight bars of fairly exuberant, old-school game music followed by something quieter if you stay on the results screen.

I'll treat these as provisional compositions that you can replace later. They should respect the existing Music setting, leave the effects independent, and not restart because somebody pressed Ready or because the podium view changed.

---

## 6. Daily Dash percentiles

I think I like your percentile idea **better than a public leaderboard**, actually.

Imagine finishing a Dash and seeing:

```text
            DAILY DASH

               9.84s

         Faster than 82%
         of today's players

          ▂▃▅▇█▆▄▃▂▁
             ▲
             You

        [ Try again ]
```

Or retaining the friendly dog theme:

> **You're in the fastest 10% of the pack!**

This has some real advantages:

- No embarrassing public list for slower players.
- No public nicknames to moderate.
- No need for a full account system.
- No overwhelming leaderboard dominated by a handful of obsessive players.
- People can feel good about moving from the 40th to the 60th percentile.
- It gives Daily Dash a reason to exist beyond beating an arbitrary target.

However, I would wait until we have actual players before implementing this.

There are a few decisions to make:

- Compare each player's best time, not every attempt.
- Keep three-Stack and five-Stack statistics separate.
- Compare against the same day's deal whenever possible.
- Don't show meaningless percentages when only three people have played.
- Never invent a population of players to make the game appear more popular.

We could potentially show historical comparisons against all comparable deals once enough results have accumulated, clearly labelled as such.

Unlike session standings, we'd need persistent storage for this. It's a good candidate for when we address hosting properly.

---

## 7. My recommended plan from here

### Let's do it now

| Item | Scope |
|---|---|
| **Session standings** | Multiplayer room history, accessible from lobby and results. |
| **Between-round music** | Original placeholder arrangement using existing instruments. |
| **Victory music** | New celebratory result arrangement. |
| **Ideas documentation** | Capture character dialogue, solo progression, percentiles, hosting and Buy Nora a Treat. |

### Next experiment

**Character dialogue.** Start with a small, polished proof of concept rather than writing hundreds of lines immediately.

I'd suggest:
- Penny, as the first introductory rival.
- Nora, as the final individual rival.
- One existing pair.
- The Full Monty, because the material writes itself.

See how it actually feels. Does it make you smile? Does it make you want to race someone again? Is it annoying after the fifth time? Then expand.

### After that

- Better integration between solo play and rival progression.
- Special neighbourhood encounters.
- Real-world playtesting and hosting.
- Daily Dash population statistics.
- Buy Nora a Treat.
- Seasonal park backgrounds whenever you have photographs.

**Put replay on the back burner.** It's an interesting technical project, but I don't think it offers nearly as much personality or replay value as the character idea.

---

One thing I find particularly appealing about your brother's suggestion is that it finally gives us a really good answer to the question of what players might unlock as they progress.

It doesn't have to be currencies, cosmetics, stronger abilities or even more difficult opponents.

**They unlock more of the neighbourhood.**

New dogs to meet, friendships to discover, ridiculous little encounters, things they haven't heard the dogs say yet. That would give XP some actual emotional value without turning Zoomies into a grind.

And the fact that these dogs have owners who might actually play the game makes it rather special.
