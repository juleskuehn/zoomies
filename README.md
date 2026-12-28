# Zoomies

A mobile-first, simultaneous card race for 2–4 players. One Node.js process serves the app and owns all multiplayer rooms. Play solo runs entirely on the device, using the same TypeScript game engine. No accounts or database.

## Local play

From this directory, with Node.js 22 or newer and npm:

```sh
npm ci
npm start
```

Open http://localhost:8080. Set `PORT` to change the port. For two players use independent browser windows or a phone and laptop. Pick **Host a game**, then add bots or invite friends by QR code or link. Tap the QR code to enlarge it, or tap the game code to copy it. **Join a game** accepts pasted codes and lists open games. Uncheck **List in “Open games”** to hide a game from that list.

**Settings** opens from the upper-left profile. New players get a suggested nickname from a list reserved for humans. Choose from 24 portraits, then tap **Save**. Choosing a portrait here or on an invitation never renames you. A small **You** label next to your nickname marks your row without covering the portrait. Turn off **Music** for effects only. The speaker toggles all audio without changing your Music or Vibration preferences. Vibration depends on browser/device support; iOS Safari generally does not offer the Vibration API.

**Play solo** defaults to one local round against two Chill bots. It remembers the last bot count and difficulty, and defaults to one round from the main menu. **Play again** reopens setup with all three settings from the finished game. Hosts can choose the same settings, with three rounds initially selected. No game messages go to the server. Multiplayer settings are remembered separately.

**Learn to play** is optional on the main menu and in Play solo for newcomers. Returning players can choose **? → Start tutorial** and continue to a guided race after the practice hand. Practice shows how combining two Stacks gets a card out of the Dogpile and how to keep flipping Fetch. In a guided race, everyone starts with five Dogpile cards. **Ask Bean** pauses both opponents. Play any legal move, flip Fetch or tap Resume to continue. The next full solo Chill hand counts towards Park League. Bean stays for this first hand only: tap **Ask Bean** to pause for a suggestion, then **Resume** when ready. A comfortable win prompts you to try Easy, without changing your settings.

**Park League** opens on **Rivals** from Home and **Today** from the XP strip after a completed solo match. XP is saved after every hand, even between Dog Bowl rounds. Hosted games show a plain XP total at the end; return Home to race rivals. Rivals offers six one-on-one duels. Empty your Dogpile first to collect a medal. At 50 XP (level 2), **Pair races** appear first. Race any two rivals together, in any order. Choose **Next pair** or **Rematch** after each race. Your best score and first-out win for each of the 15 pairs stay on this device. Only duels award medals.

**Skill patches** in Park League → Progress reward six skills across solo and online games. Tap a patch to see how to earn the next tier. Bronze, silver and gold persist on this device, even after reaching Park legend.

**Daily Dash** in Park League → Today is a 12-card time trial. Beat **10.00s** on 3 Stacks and 4 targets, or **11.00s** on 5 Stacks and 8 targets from Trail scout (level 3, 130 XP). Your first visit to Dash fixes the layout for the day. The first legal move starts the clock. Finish even if you miss the goal to see your margin and try again against your best on this device. Dash awards no XP.

On HTTPS or localhost the app supports home-screen installation. In a browser, tap **?** on Home and expand **Add to home screen** below the rules. This section is hidden in standalone and fullscreen modes and is absent from the invitation form. On iPhone use Safari → Share → Add to Home Screen; in Chrome on Android use the browser menu → Install app / Add to Home screen. Open Zoomies online once in the browser or installed app and let the download finish. The logo, park art, all dog portraits, font, sounds and game code are then available offline, including **Play solo**, the lessons, **Park League**, **Daily Dash** and **Settings**. An offline invite link opens the cached menu instead of joining a room. A same-tab reload restores a local championship with active play paused. Leaving clears that game; this is session recovery, not a permanent save. **Host a game** and **Join a game** require the server, even if you only add bots to a created room. Use a stable address for installation; a temporary tunnel can expire.

### Docker and phone testing

On the host, `docker ps` shows published ports. If the development container already publishes port 8080, open the corresponding host port. Otherwise, from this directory **on the host**, run a separate game container:

```sh
docker build -t zoomies .
docker run --rm -p 8080:8080 zoomies
```

Visit `http://<host-LAN-IP>:8080` on the phone using the same Wi-Fi. Open the host's game at that LAN address too so invite links don't point to `localhost`. Allow local connections in the host firewall if needed. On plain HTTP the clipboard API may be unavailable; in that case the link is shown for manual copying.

### Hosting

`render.yaml` is a [Render Blueprint](https://render.com/docs/blueprint-spec) for one Docker web service on the [free plan](https://render.com/docs/free). Push this directory as the repository root, then create a Blueprint from that repository. Render supplies `PORT` and HTTPS. Free instances can sleep after 15 minutes of inactivity and take time to wake up. Online rooms and scores live only in RAM and disappear on restart, sleep or redeploy. Use a single process and instance. Behind another proxy, preserve `Host` and forward WebSocket upgrades on `/ws`.

## Rules

- Choose a single hand or a Dog Bowl of three or five rounds. The first deal closes the room to new players, but reconnects work. Only cumulative points determine the podium. Ties share a place; crown and bone counts are decorations. After the last tally, **Standings** (9 seconds) alternates with **Highlights** (6 seconds): most cards played, best round and most first outs. Tap anywhere to stop cycling on your device, or pick either tab. With reduced motion, switch tabs manually. **Play again** keeps the roster and resets points and stats. **Game setup** reopens the lobby. Cancelling setup as host sends everyone waiting back to the menu.
- One card left for another player at the finish earns a Photo finish callout. Rapid scoring plays trigger a combo, not bonus points. On the results screen or podium, tap another dog to send a paw-five, once per recipient per round.

- Everyone plays at once. The round ends when someone empties their ten-card **Dogpile** on the far left. Play a single exposed card at a time, by dragging or tapping a card then a destination.
- Tap your name or dog to change **Hints** and **Auto-fill stacks**. Both start on and are saved on this device. Hints control the delayed glow on playable cards, not drag feedback. With auto-fill off, tap an empty Stack to refill it from the Dogpile. Dragging the Dogpile card over the row fills the nearest empty Stack unless you target a legal Stack directly.
- **Unstacking** (manual refill only): drag the top card of a Stack of two or more onto an empty slot, or tap the card and then the slot. This uncovers the next card without moving the Dogpile. A lone card or a Fetch card can’t fill a gap. Splitting earns no points or patch credit, and recombining the same card can’t earn repeated credit.
- Score **+1** for each card you play in the center and **−2** for each card left in your Dogpile at the end of the round. The results screen shows cards played separately from the round score. For example, playing 12 cards from Fetch while all 10 cards remain in your Dogpile scores 12 − 20 = **−8**. The crown goes to the first player out and the bone goes to everyone tied for the highest positive round score. You can win both!
- The shared table starts empty. Every 1 starts a new pile anywhere on the shared table, even if another player drops the same color at the same time. Each 1 snaps to the closest open spot on an invisible 4×4 grid and stays there. Bots pick random open spots, recheck before reaching, and steer to the nearest empty spot if someone gets there first. A bot reaching for a spot never reserves it. Each deck is independently shuffled. Only the actual top card shows. Build on a matching color by one, up to 10. For 2–10 the first valid drop received by the server wins the spot. Opponents’ exposed cards turn and grow from their actual seats. The landing follows the confirmed pile, even if two 1s aimed at the same spot. Other players only see your drag over the shared felt, never inside your own hand. These previews do not reserve a pile or block taps. Reduced-motion mode hides them. A pile pulses when you and an opponent both target it. When no card is selected, a playable hand card gets a slow glow after three seconds. While dragging, only the targeted legal destination lights up. If a competing play lands mid-drag, you can redirect the card or release on that pile for a puff and snap-back. A close finish gives the winner a short chime and sparkle. The dog who empties their Dogpile first gets an on-board celebration that holds the message still for a second. Taps are blocked through the transition. Enabling reduced motion skips it. The speaker mutes audio only.
- You get five **Stacks** in two-player games (including rival duels) and three with more players, following the [Dutch Blitz setup](https://www.ultraboardgames.com/dutch-blitz/game-rules.php). Stacks count down by one and alternate symbols. Red and blue always have bones; yellow and green always have paws.
- Swipe left on or tap **Fetch**, the purple deck on the far right, to flip three cards. You can play the top face-up card. When fewer than three cards remain in the deck, draw those first, then recycle the face-up cards, oldest first. For example, with `A B` left and `C D E` flipped in that order, draw `A B C`, exposing `C`, with `D E` left. If there are fewer than three total cards, draw what's available.
- Zoomies house rule: after 30 seconds without a play, everyone pauses for two seconds while each player’s Fetch cards are shuffled. Drawing alone doesn’t reset the clock. If drawing three would still skip every playable card, cut to a playable alignment. If even a shuffle can’t help, score the round without a first finisher. The [Dutch Blitz restrictions](https://www.ultraboardgames.com/dutch-blitz/additional-rules.php) normally prohibit mid-round shuffling; [Nerts](https://www.pagat.com/patience/nerts.html) uses a one-card cut and scores fully blocked rounds.
- In local solo Chill and Easy, bots flip through their own Fetch cards faster than they play. After three flips (or one shorter cycle) with no useful move anywhere in the rotation, their waits shorten gradually over seven seconds, up to 2× speed on Chill or 1.45× on Easy. A new opening immediately restores normal timing. After two cycles, optional stacking alone no longer blocks catch-up. A shared play anywhere in the cycle always protects the normal reaction window. If no one can make progress, the usual shuffle comes within five seconds of confirming the block. Hosted games, lessons and rival races never opt in.
- At normal speed, bots wait at least 3 seconds (Chill), 1.8 seconds (Easy), 1 second (Medium) or 0.5 seconds (Hard) after spotting a move. Chill spaces consecutive plays 4–8 seconds apart. Medium takes 0.2 seconds longer to flip Fetch than to play. Only the final 350 ms count as reaching for a pile. For a human opponent, the server checks for a drag of at least 80 ms that started before the winning play and ended on the same spot within 1.25 s afterward. This affects feedback only; valid plays are never delayed.
- After a round, guests can tap **Ready!** to show a check next to their name. This is optional. The host can start the next round with scores intact or leave. A disconnected player has 3 minutes to reconnect with the same tab before losing their seat. In a solo round against bots, the pause button freezes play, including the countdown. Switching apps or tabs pauses solo rounds automatically. In a server-hosted room, disconnecting also pauses solo rounds for up to 15 minutes. Reconnect in the same tab and tap **Resume game** to continue. Rounds with multiple human players keep running when someone disconnects. Hosting transfers if the host leaves during play.

## Development

- `shared/engine.ts` — cards, moves, draw/recycle order and legal-play search.
- `shared/game.ts` — seats, private hands, move arbitration, bots, scoring and rounds. No DOM or Node dependencies.
- `shared/local.ts` — on-device Play solo adapter, tick scheduling and same-tab recovery.
- `server.ts` — HTTP, invite QR codes, room discovery, WebSockets and reconnects. Only the compiled `dist/shared/` modules are served at `/static/shared/`, not the server or tests.
- `static/music.js` — Web Audio tracker. `static/menu-song.js` holds the 210 BPM score (eight rows per bar) and the four-pass arrangement. `static/samples.js` builds six reusable samples once; there is no streamed or pre-rendered soundtrack. `music/my-sweet-furry-pet-menu-210.mid` is an editable reference, not loaded by the game. The player schedules on the audio clock with 125 ms of lookahead. Use `setTempo(bpm)` for live tempo changes and `setLevel(part, gain)` for lead, bass, guitar or drums. Regular rounds use [an adaptive race score](music/README.md) after the countdown. Between rounds, `static/results-song.js` plays a quiet menu variation. A final victory or last place gets a short tune first. Turn off **Music** in Settings to silence all tunes without muting effects.
- `static/` — native JS interface, CSS, service worker, generated art and the Jersey 10 font (see `static/OFL.txt`). The PNGs can be regenerated with `pip install pillow && python tools/art.py`.

`npm start` builds then runs the server. For a standalone build use `npm run build`, followed by `node dist/server.js`. The browser imports the same compiled ES modules as the server, without a bundler. Include new game assets in `static/sw.js` and bump the shell cache name when changing the installed files. Artwork and fonts load from that cache first; pages and code use it as a fallback if the host sends an error or is unreachable.

```sh
npm test    # compile and run the engine and championship tests

# Optional browser tests (Python + Playwright, after npm test or npm run build):
pip install playwright
playwright install webkit
# These launch temporary Node servers. Override CHROMIUM for a different binary.
CHROMIUM=/usr/bin/chromium python tests/music.py
CHROMIUM=/usr/bin/chromium python tests/invitations.py
CHROMIUM=/usr/bin/chromium python tests/mobile.py
CHROMIUM=/usr/bin/chromium python tests/championship.py
CHROMIUM=/usr/bin/chromium python tests/offline.py
CHROMIUM=/usr/bin/chromium python tests/offline_assets.py
CHROMIUM=/usr/bin/chromium python tests/league.py
CHROMIUM=/usr/bin/chromium python tests/tricks.py
CHROMIUM=/usr/bin/chromium python tests/guided.py
CHROMIUM=/usr/bin/chromium python tests/shuffle.py
CHROMIUM=/usr/bin/chromium python tests/refill.py
CHROMIUM=/usr/bin/chromium python tests/dash.py
# With the normal server running (override TEST_URL to change the address):
CHROMIUM=/usr/bin/chromium python tests/layout.py
```

The mobile test covers room discovery, privacy, ownership, simultaneous matching 1s, exact drag targeting, contested drops, reconnection and the draw cycle. The championship test plays five controlled deals across Chromium and WebKit. The offline test checks local bots, connectivity changes, same-tab recovery and a cached launch with the server stopped. The offline asset test checks the complete game inventory, failed HTTP responses, fresh offline Settings, both logo variants and Daily Dash in Chromium and WebKit.

## Design notes

See the [Zoomies playbook](docs/playbook.md) for ongoing experiments, ideas and playtest questions.
