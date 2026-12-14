# Zoomies

A mobile-first, simultaneous card race for 2–4 players. One Python process serves the browser game and owns all rooms. No accounts, database, Node or frontend build step.

## Local play

From this directory, with Python 3.12:

```sh
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python server.py
```

Open http://localhost:8080. Set `PORT` to change the port. For two players use independent browser windows or a phone and laptop. Pick **Create room**, then add bots or use the share icon for a QR code, native sharing (where available), or a link. Tapping the room code also copies the link. **Browse rooms** also accepts private codes. The profile in the upper left edits the nickname and portrait. The speaker button toggles audio and haptics together. Vibration depends on browser/device support; iOS Safari generally does not offer the Vibration API.

**Quick play** deals a private game against three medium bots by default. Tap the same spot twice to use the last settings. Bot count, difficulty and room privacy are remembered on this device. For a guided hand, open **? → Try a practice hand**.

On HTTPS or localhost the app supports home-screen installation. On iPhone use Safari → Share → Add to Home Screen; in Chrome on Android use the browser menu → Install app / Add to Home screen. After the first complete download you can practice offline. Live games (including bots) require the server. Use a stable address for installation; a temporary tunnel can expire.

### Docker and phone testing

On the host, `docker ps` shows published ports. If the development container already publishes port 8080, open the corresponding host port. Otherwise, from this directory **on the host**, run a separate game container:

```sh
docker build -t zoomies .
docker run --rm -p 8080:8080 zoomies
```

Visit `http://<host-LAN-IP>:8080` on the phone using the same Wi-Fi. Open the host's game at that LAN address too so invite links don't point to `localhost`. Allow local connections in the host firewall if needed. On plain HTTP the clipboard API may be unavailable; in that case the link is shown for manual copying.

### Hosting

`render.yaml` is a [Render Blueprint](https://render.com/docs/blueprint-spec) for one Docker web service on the [free plan](https://render.com/docs/free). Push this directory as the repository root, then create a Blueprint from that repository. Render supplies `PORT` and HTTPS. Free instances can sleep after 15 minutes of inactivity and take time to wake up. Rooms and scores live only in RAM and disappear on restart, sleep or redeploy. Use a single process and instance. Behind another proxy, preserve `Host` and forward WebSocket upgrades on `/ws`.

## Rules

- A Dog Bowl lasts five rounds. The first deal closes the room to new players, but reconnects work. Only cumulative points determine the podium. Ties share a place; crown and bone counts are decorations. **New championship** keeps the roster and resets points. **Back to room** clears scores and reopens the lobby (with confirmation mid-series).
- One card left for another player at the finish earns a Photo finish callout. Rapid scoring plays trigger a combo, not bonus points. On the results screen or podium, tap another dog to send a paw-five, once per recipient per round.

- Everyone plays at once. The round ends when someone empties their ten-card **Dogpile** on the far left. Play a single exposed card at a time, by dragging or tapping a card then a destination. An empty Stack immediately refills from your Dogpile.
- Score **+1** for each card you play in the center and **−2** for each card left in your Dogpile at the end of the round. The board shows cards played separately from the round score. For example, playing 12 cards from Fetch while all 10 cards remain in your Dogpile scores 12 − 20 = **−8**. The crown goes to the first player out and the bone goes to everyone tied for the highest positive round score. You can win both!
- The shared table starts empty. Every 1 starts a new pile anywhere on the shared table, even if another player drops the same color at the same time. Each 1 snaps to the closest open spot on an invisible 4×4 grid and stays there. Bots pick random open spots. Each deck is independently shuffled. Only the actual top card shows. Build on a matching color by one, up to 10. For 2–10 the first valid drop received by the server wins the spot. Opponents’ exposed cards turn and grow from their actual seats. The landing follows the confirmed pile, even if two 1s aimed at the same spot. Other players only see your drag over the shared felt, never inside your own hand. These previews do not reserve a pile or block taps. Reduced-motion mode hides them. A pile pulses when you and an opponent both target it. A playable hand card gets a slow glow after three seconds. If a competing play lands mid-drag, you can redirect the card or release on that pile for a puff and snap-back. A close finish gives the winner a short chime and sparkle. The speaker button silences both audio and vibration.
- Your three **Stacks** count down by one and alternate symbols. Red and blue always have bones; yellow and green always have paws.
- Swipe left on or tap **Fetch**, the purple deck on the far right, to flip three cards. You can play the top face-up card. When fewer than three cards remain in the deck, draw those first, then recycle the face-up cards, oldest first. For example, with `A B` left and `C D E` flipped in that order, draw `A B C`, exposing `C`, with `D E` left. If there are fewer than three total cards, draw what's available.
- If nobody can progress through a complete draw cycle, the server tries a one-card cut, then a second cut to reveal skipped cards. If still blocked, it scores the round without a winner.
- Bots wait at least 1.8 seconds (Easy), 1 second (Medium) or 0.5 seconds (Hard) after spotting a move. Only the final 350 ms count as reaching for a pile. For a human opponent, the server checks for a drag of at least 80 ms that started before the winning play and ended on the same spot within 1.25 s afterward. This affects feedback only; valid plays are never delayed.
- After a round, guests can tap **Ready!** to show a check next to their name. This is optional. The owner can start another round with scores intact, return to the lobby, or leave. A disconnected player has 3 minutes to reconnect with the same tab before losing their seat. In a solo round against bots, the pause button freezes play, including the countdown. Switching apps or tabs pauses solo rounds automatically. Disconnecting also pauses solo rounds for up to 15 minutes. Reconnect in the same tab and tap **Resume game** to continue. Rounds with multiple human players keep running when someone disconnects. Hosting transfers if the owner leaves.

## Development

- `engine.py` — moves, draw/recycle order, and legal-play search.
- `server.py` — WebSocket room management, private hands, move arbitration, bot timing and rounds.
- `static/` — native JS modules, CSS, generated art and the Jersey 10 font (see `static/OFL.txt`). The checked-in PNGs can be regenerated with `pip install pillow && python tools/art.py`.

```sh
pip install pytest playwright
python -m pytest -q
# Two clients with controlled opening hands on a temporary server:
CHROMIUM=/usr/bin/chromium python tests/mobile.py
# Controlled five-round championship (also requires Playwright WebKit):
CHROMIUM=/usr/bin/chromium python tests/championship.py
# With the normal server running:
CHROMIUM=/usr/bin/chromium python tests/layout.py
```

The browser test uses two isolated touch clients. It checks discovery, private codes, owner-only controls, simultaneous matching 1s, exact drag targeting, contested drops, reconnecting, the draw cycle and host transfer. The layout test uses `TEST_URL` (default `http://127.0.0.1:8080`).
