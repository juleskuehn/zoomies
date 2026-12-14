"""Single-process, in-memory WebSocket room server."""

import asyncio
import contextlib
import json
import os
import random
import secrets
import time
from dataclasses import dataclass
from pathlib import Path

from aiohttp import WSMsgType, web
from qrcode import QRCode
from qrcode.image.svg import SvgPathImage

from engine import (
    CELLS,
    DESTINATIONS,
    SOURCES,
    STACKS,
    Hand,
    nearest_free,
    rank,
    targets,
)

STATIC = Path(__file__).resolve().parent / "static"
rooms = {}
people = {}
now = time.monotonic
# Minimum observation time, then range of intervals between actions (seconds).
LEVELS = [(1.8, 3, 5), (1.0, 1.8, 3), (0.5, 0.9, 1.6)]


# Feedback windows only; never delay or reorder an accepted drop.
ROUNDS = 5
MIN_DRAG = 0.08
MISS_WINDOW = 1.25
BOT_REACH = 0.35
RECONNECT_SECONDS = 180
SOLO_RECONNECT_SECONDS = 900
ROOM_UNAVAILABLE = "That room is no longer available. Create a room or join another one."


@dataclass
class Reach:
    src: int
    card: int
    started: float
    dst: int | None = None


class Player:
    def __init__(self, name, avatar, bot=False):
        self.id = secrets.token_hex(5)
        self.name = name
        self.avatar = avatar
        self.bot = bot
        self.score = self.crowns = self.bones = 0
        self.ready = False
        self.hand = None
        self.room = None
        self.ws = None
        self.queue = None
        self.gone = now()
        self.intent = None
        self.drag = None
        self.plan = None
        self.due = 0

    def send(self, **message):
        if self.queue is not None:
            if self.queue.full():
                asyncio.create_task(self.ws.close())
            else:
                self.queue.put_nowait(json.dumps(message, separators=(",", ":")))

    def view(self, playing):
        data = {
            "id": self.id,
            "name": self.name,
            "avatar": self.avatar,
            "bot": self.bot,
            "online": self.bot or self.ws is not None,
            "score": self.score,
            "ready": self.ready,
        }
        if playing:
            data.update(
                left=len(self.hand.reserve),
                # Public surface only: no reserve order, face-down stock or buried discards.
                cards=[self.hand.top(i) for i in SOURCES],
                wood=len(self.hand.wood),
                played=self.hand.played,
                roundPoints=self.hand.round_points,
                aim=self.intent.dst if self.intent else None,
                drag=self.drag,
            )
        return data


def listing():
    cards = [
        {
            "code": r.code,
            "name": r.owner.name,
            "avatar": r.owner.avatar,
            "count": len(r.players),
        }
        for r in rooms.values()
        if r.public and r.phase == "lobby" and len(r.players) < 4
    ]
    for p in people.values():
        if not p.room and p.ws:
            p.send(rooms=cards)


class Room:
    def __init__(self, owner, public=True, level=1, quick_bots=0):
        while True:
            self.code = "".join(
                secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(5)
            )
            if self.code not in rooms:
                break
        rooms[self.code] = self
        self.public = public
        self.owner = owner
        self.players = []
        self.level = level
        self.phase = "lobby"
        self.round = 0
        self.winner = None
        self.result = None
        self.fives = set()
        self.lanes = [0] * CELLS
        self.finishes = {}  # (pile, card) -> (winner, time), at most one cue per race
        self.start = 0
        self.paused_at = None
        self.stall = None
        self.add(owner, notify=not quick_bots)
        if quick_bots:
            # Deal in one step: never publish a transient lobby or partial roster.
            for _ in range(quick_bots):
                self.add_bot(notify=False)
            self.begin()

    @property
    def solo(self):
        # A disconnected human still owns a seat until the reconnect window expires.
        return sum(not p.bot for p in self.players) == 1

    def pause(self):
        if self.phase != "play" or not self.solo or self.paused_at is not None:
            return
        self.paused_at = now()
        for player in self.players:
            player.drag = None
            if not player.bot:
                player.intent = None

    def resume(self):
        if self.paused_at is None:
            return
        # Move every gameplay deadline forward by the actual time spent paused.
        elapsed = now() - self.paused_at
        self.paused_at = None
        self.start += elapsed
        if self.stall is not None:
            self.stall += elapsed
        for player in self.players:
            player.due += elapsed
            if player.intent:
                player.intent.started += elapsed

    def add_bot(self, notify=True):
        names = ["Pip", "Mocha", "Scout", "Nora", "Maple", "Rusty"]
        a = random.choice([i for i in range(6) if all(q.avatar != i for q in self.players)])
        self.add(Player(names[a], a, True), notify)

    def add(self, p, notify=True):
        if self.phase != "lobby" or len(self.players) >= 4:
            p.send(error="Room full or in play")
            return
        self.players.append(p)
        p.room = self
        p.score = p.crowns = p.bones = 0
        p.ready = False
        if notify:
            self.sync()
            listing()

    def remove(self, p):
        self.players.remove(p)
        p.room = p.intent = p.drag = None
        p.send(room=None)
        humans = [q for q in self.players if not q.bot]
        if not humans:
            rooms.pop(self.code, None)
        else:
            if p == self.owner:
                self.owner = next((q for q in humans if q.ws is not None), humans[0])
            # Keep the final podium visible even if the runner-up goes home.
            if len(self.players) < 2 and not (self.result and self.round == ROUNDS):
                self.reset_series()
            elif self.owner.ws is None:
                self.pause()
            self.sync()
        listing()

    def reset_series(self):
        self.phase = "lobby"
        self.round = 0
        self.paused_at = self.winner = self.result = None
        for p in self.players:
            p.score = p.crowns = p.bones = 0
            p.ready = False

    def sync(self, event=None):
        in_round = self.phase != "lobby"
        clock = now() if self.paused_at is None else self.paused_at
        data = {
            "code": self.code,
            "public": self.public,
            "owner": self.owner.id,
            "level": self.level,
            "phase": self.phase,
            "solo": self.solo,
            "paused": self.paused_at is not None,
            "round": self.round,
            "rounds": ROUNDS,
            "result": self.result,
            "lanes": self.lanes,
            "winner": self.winner,
            "delay": max(0, int((self.start - clock) * 1000)),
            "players": [p.view(in_round) for p in self.players],
        }
        for p in self.players:
            if not p.bot:
                p.send(room=data, hand=p.hand.view() if in_round else None, event=event)

    def begin(self):
        if len(self.players) < 2:
            self.owner.send(error="Add a bot or invite a friend to start a round.")
            return
        for player in self.players:
            if not player.bot and player.ws is None:
                self.owner.send(error=f"Waiting for {player.name} to reconnect. Try again when they're back.")
                return
        if self.round == ROUNDS:
            self.reset_series()
        self.paused_at = self.result = None
        self.fives.clear()
        self.round += 1
        self.phase = "play"
        self.winner = None
        self.start = now() + 3
        self.lanes = [0] * CELLS
        self.finishes = {}  # (pile, card) -> (winner, time), at most one cue per race
        self.stall = None
        for p in self.players:
            p.ready = False
            p.hand = Hand.deal()
            p.intent = p.plan = p.drag = None
            p.due = self.start + random.uniform(0.1, 0.65) * LEVELS[self.level][0]
        self.sync()
        listing()

    def finish(self, winner):
        self.phase = "result"
        self.winner = winner
        high = max(p.hand.round_points for p in self.players)
        for p in self.players:
            p.score += p.hand.round_points
            p.crowns += int(p.id == winner)
            p.bones += int(high > 0 and p.hand.round_points == high)
            p.intent = p.plan = p.drag = None
        self.result = {
            "high": high,
            "photo": bool(winner) and any(
                len(p.hand.reserve) == 1 for p in self.players if p.id != winner
            ),
        }
        if self.round == ROUNDS:
            # Snapshot the finish line, not who's still online watching it.
            self.result["podium"] = [
                dict(p.view(False), crowns=p.crowns, bones=p.bones)
                for p in sorted(self.players, key=lambda p: -p.score)
            ]

    def draw(self, p):
        p.intent = p.drag = None
        p.hand.draw()
        self.sync({"kind": "draw", "who": p.id})

    def preview(self, p, src, x, y):
        # Only the exposed card currently over the shared felt is public.
        # Moving it between cells does not require a full room/hand snapshot.
        drag = None
        if (
            src in SOURCES
            and type(x) is int
            and type(y) is int
            and 0 <= x <= 1000
            and 0 <= y <= 1000
        ):
            card = p.hand.top(src)
            if card is not None:
                drag = {"src": src, "card": card, "x": x, "y": y}
        if p.drag == drag:
            return
        p.drag = drag
        for q in self.players:
            if q is not p and not q.bot:
                q.send(motion=p.id, drag=drag, round=self.round)

    def aim(self, p, src, dst=-1):
        # Track the reach separately from hovering. Crossing other cells or
        # changing targets must not restart the clock or claim multiple piles.
        previous = p.intent
        p.intent = None
        if src in SOURCES and (card := p.hand.top(src)) is not None and rank(card) > 1:
            started = (
                previous.started
                if previous and previous.src == src and previous.card == card
                else now()
            )
            if dst == -1 or dst in targets(card, self.lanes):
                p.intent = Reach(src, card, started, None if dst == -1 else dst)
            elif previous and previous.src == src and previous.card == card:
                # The hover message can arrive just after the winning drop.
                p.intent = Reach(src, card, started)
        if (previous.dst if previous else None) != (p.intent.dst if p.intent else None):
            self.sync()

    def confirm_miss(self, p, reach, src, dst, card, version):
        # A human can redirect the card mid-flight. Only reward the winner
        # once the other player actually releases on that same lost spot.
        finish = self.finishes.get((dst, card))
        if not finish or not reach or reach.src != src or reach.card != card:
            return
        winner, when = finish
        t = now()
        if (
            winner is not p
            and winner.room is self
            and reach.dst in (None, dst)
            and version == card
            and p.hand.top(src) == card
            and reach.started <= when
            and t - when <= MISS_WINDOW
            and MIN_DRAG <= t - reach.started <= 3
        ):
            del self.finishes[dst, card]
            winner.send(race=dst, round=self.round)

    def move(self, p, src, dst, card, version):
        reach, p.intent, p.drag = p.intent, None, None
        # An opening is an allocation, never a contest. Two drags or bot
        # plans can have the same stale cell; allocate on the server at commit.
        if (
            dst in DESTINATIONS
            and dst >= STACKS
            and card in range(40)
            and rank(card) == 1
        ):
            dst = nearest_free(self.lanes, dst)
            version = 0
        if (
            src not in SOURCES
            or dst not in DESTINATIONS
            or p.hand.top(src) != card
            or (dst >= STACKS and self.lanes[dst - STACKS] != version)
            or not p.hand.move(src, dst, self.lanes)
        ):
            self.confirm_miss(p, reach, src, dst, card, version)
            p.send(reject=card)
            self.sync()
            return
        losers = []
        if dst >= STACKS and rank(card) > 1:
            t = now()
            for q in self.players:
                if q.bot and q.intent and q.intent.dst == dst:
                    # Only the last part of a bot's thinking time is a reach.
                    if q.due - t <= BOT_REACH:
                        losers.append(q.id)
                    q.intent = q.plan = q.drag = None
                elif q.intent and q.intent.dst == dst:
                    q.intent.dst = None
            if not losers and not p.bot:
                self.finishes[dst, card] = (p, t)
        self.stall = None
        if not p.hand.reserve:
            self.finish(p.id)
        self.sync(
            {
                "kind": "move",
                "who": p.id,
                "card": card,
                "src": src,
                "dst": dst,
                "losers": losers,
            }
        )

    def bot_step(self, p):
        # Observe first, then wait a full reaction window for *that exact*
        # source and destination. Never retarget a plan on the execution tick.
        reaction, low, high = LEVELS[self.level]
        if p.plan is not None:
            args, p.plan = p.plan, None
            if args:
                self.move(p, *args)
            else:
                self.draw(p)
            p.due = now() + random.uniform(low, high) - reaction
            return
        moves = list(p.hand.options(self.lanes))
        if not moves:
            # Drawing takes just as long as a play, even after a quick move.
            p.plan = ()
            p.due = now() + reaction
            return
        src, dst = (
            random.choice(moves)
            if random.random() < (0.55, 0.18, 0.03)[self.level]
            else moves[0]
        )
        if dst >= STACKS and rank(p.hand.top(src)) == 1:
            # Even a bot choosing its highest-priority card varies its placement.
            dst = random.choice(list(targets(p.hand.top(src), self.lanes)))
        p.plan = (
            src,
            dst,
            p.hand.top(src),
            self.lanes[dst - STACKS] if dst >= STACKS else -1,
        )
        p.due = now() + reaction
        if dst >= STACKS:
            self.aim(p, src, dst)

    def tick(self):
        if self.phase != "play" or self.paused_at is not None or now() < self.start:
            return
        for p in self.players:
            if p.intent and now() - p.intent.started > 3:
                p.intent = None
                self.sync()
            # Reveal only public bot moves, once, during the final reach.
            if (
                p.bot
                and p.plan
                and p.plan[1] >= STACKS
                and not p.drag
                and 0 < p.due - now() <= BOT_REACH
            ):
                src, dst, card, _ = p.plan
                p.drag = {
                    "src": src,
                    "card": card,
                    "dst": dst,
                    "ms": round((p.due - now()) * 1000),
                }
                self.sync()
            if p.bot and p.due < now():
                self.bot_step(p)
                if self.phase != "play":
                    return
        # Check only after a quiet interval. If every possible draw is blocked,
        # rotate each stock by one, preserving cyclic order. Two different offsets
        # plus the initial draw cover every card. Otherwise score a stalemate.
        if self.stall is None:
            self.stall = now() + 7
        if now() > self.stall:
            self.stall = now() + 7
            for cut in range(3):
                if any(p.hand.reachable(self.lanes) for p in self.players):
                    if cut:
                        self.sync({"kind": "cut"})
                    return
                for p in self.players:
                    h = p.hand
                    deck = h.wood + h.discard
                    h.wood, h.discard = deck[1:] + deck[:1], []
            self.finish(None)
            self.sync()


def handle(p, msg):
    op = msg.get("op")
    r = p.room
    if not r:
        if op in ("create", "quick"):
            level = msg.get("level")
            if type(level) is not int or level not in range(len(LEVELS)):
                level = 1
            bots = msg.get("bots")
            if type(bots) is not int or bots not in range(1, 4):
                bots = 3
            if op == "quick":
                Room(p, public=False, level=level, quick_bots=bots)
            else:
                Room(p, public=msg.get("public") is not False, level=level)
        elif op == "join":
            room = rooms.get(str(msg.get("code", "")).upper())
            if room:
                room.add(p)
            else:
                p.send(error=ROOM_UNAVAILABLE)
        elif op in ("start", "ready", "lobby"):
            p.send(error=ROOM_UNAVAILABLE, room=None)
        elif op == "profile":
            p.name, p.avatar = profile(msg)
        return
    if op == "leave":
        r.remove(p)
        return
    if r.phase == "play":
        if op in ("pause", "resume"):
            if msg.get("round") == r.round and r.solo and r.owner is p:
                if op == "pause":
                    r.pause()
                else:
                    r.resume()
                r.sync()
            return
        if msg.get("round") != r.round or r.paused_at is not None or now() < r.start:
            if op in ("draw", "move"):
                p.send(reject=-1)
            return
        src, dst, card, ver = [
            msg.get(k, -1) for k in ("src", "dst", "card", "version")
        ]
        if not all(type(v) is int for v in (src, dst, card, ver)):
            return
        if op == "aim":
            r.preview(p, src, msg.get("x"), msg.get("y"))
            r.aim(p, src, dst)
        elif op == "miss":
            r.preview(p, -1, None, None)
            r.confirm_miss(p, p.intent, src, dst, card, ver)
            r.aim(p, -1)
        elif op == "draw":
            r.draw(p)
        elif op == "move":
            r.move(p, src, dst, card, ver)
        return
    if op == "five" and r.phase == "result" and msg.get("round") == r.round:
        target = next((q for q in r.players if q.id == msg.get("id")), None)
        if target and target != p and (target.bot or target.ws) and (p, target) not in r.fives:
            r.fives.add((p, target))
            for q in r.players:
                q.send(five=[p.id, target.id], round=r.round)
        return
    if r.owner != p:
        if op == "start":
            p.send(error="Only the room owner can start the next round.")
            return
        # A signal for the host, never a prerequisite for the next deal.
        if (
            op == "ready"
            and r.phase == "result"
            and msg.get("round") == r.round
            and not p.ready
        ):
            p.ready = True
            r.sync()
        return
    if op == "start":
        r.begin()
    elif op == "lobby":
        r.reset_series()
        r.sync()
        listing()
    elif r.phase == "lobby":
        if op == "bot" and len(r.players) < 4:
            r.add_bot()
        elif op == "remove":
            q = next((q for q in r.players if q.id == msg.get("id") and q.bot), None)
            if q:
                r.remove(q)
        elif op == "level" and msg.get("level") in (0, 1, 2):
            r.level = int(msg["level"])
            r.sync()
        elif op == "privacy":
            r.public = not r.public
            r.sync()
            listing()


def profile(msg):
    avatar = msg.get("avatar")
    return (
        str(msg.get("name", "")).strip()[:12] or "Biscuit",
        avatar if type(avatar) is int and avatar in range(6) else 0,
    )


async def writer(ws, queue):
    while True:
        await ws.send_str(await queue.get())


async def socket(request):
    origin = request.headers.get("Origin")
    if origin and origin not in ("http://" + request.host, "https://" + request.host):
        raise web.HTTPForbidden()
    ws = web.WebSocketResponse(heartbeat=15, max_msg_size=2048)
    await ws.prepare(request)
    p = task = None
    try:
        hello = await ws.receive_json(timeout=10)
        if not isinstance(hello, dict):
            return ws
        token = str(hello.get("token", ""))
        if token not in people:
            token = secrets.token_urlsafe(24)
            people[token] = Player(*profile(hello))
        p = people[token]
        if p.ws is not None:
            # A reload may replace the socket before the old one's finally runs.
            if p.room:
                p.room.pause()
            asyncio.create_task(p.ws.close(code=4001))
        p.ws = ws
        p.queue = asyncio.Queue(100)
        task = asyncio.create_task(writer(ws, p.queue))
        p.send(hello=p.id, token=token, active=bool(p.room))
        if p.room:
            p.room.sync()
        else:
            p.name, p.avatar = profile(hello)
            listing()
        credit, last = 35, now()
        async for packet in ws:
            if p.ws is not ws or packet.type != WSMsgType.TEXT:
                break
            credit = min(35, credit + (now() - last) * 20) - 1
            last = now()
            if credit < 0:
                break
            msg = json.loads(packet.data)
            if isinstance(msg, dict):
                handle(p, msg)
    except (ValueError, TypeError, TimeoutError, ConnectionError):
        pass
    finally:
        if task:
            task.cancel()
        if p and p.ws is ws:
            p.ws = p.queue = p.intent = p.drag = None
            p.gone = now()
            if p.room:
                p.room.pause()
                p.room.sync()
    return ws


async def ticker():
    while True:
        await asyncio.sleep(0.08)
        for token, p in list(people.items()):
            if p.ws is not None:
                continue
            paused = p.room and p.room.paused_at is not None
            limit = SOLO_RECONNECT_SECONDS if paused else RECONNECT_SECONDS
            if now() - p.gone > limit:
                if p.room:
                    p.room.remove(p)
                del people[token]
        for room in list(rooms.values()):
            room.tick()


async def background(app):
    task = asyncio.create_task(ticker())
    yield
    task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await task


async def home(request):
    return web.FileResponse(STATIC / "index.html")


async def worker(request):
    # Serve from the root so the app shell at / is within its scope.
    return web.FileResponse(STATIC / "sw.js", headers={"Cache-Control": "no-cache"})


async def invite_qr(request):
    # Generate locally. A room code never goes to a third-party QR service.
    # TLS may terminate at the tunnel rather than at this server.
    scheme = 'https' if request.query.get('secure') == '1' else 'http'
    code = request.match_info['code']
    if len(request.host) > 255:
        raise web.HTTPBadRequest()
    qr = QRCode()
    qr.add_data(f'{scheme}://{request.host}/?room={code}')
    svg = qr.make_image(image_factory=SvgPathImage).to_string()
    return web.Response(body=svg, content_type='image/svg+xml')


app = web.Application()
app.cleanup_ctx.append(background)
app.router.add_get("/", home)
app.router.add_get("/sw.js", worker)
app.router.add_get("/ws", socket)
app.router.add_get(r"/invite/{code:[A-Z2-9]{5}}.svg", invite_qr)
app.router.add_static("/static/", STATIC)
if __name__ == "__main__":
    web.run_app(app, host="0.0.0.0", port=int(os.getenv("PORT", "8080")))
