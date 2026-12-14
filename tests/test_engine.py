import random

import pytest

from engine import CELLS, DISCARD, STACKS, Hand, fits
from server import Player, Room, handle, rooms


@pytest.mark.parametrize(
    "left,discard", [([], [1, 2, 3, 4, 5]), ([1], [2, 3, 4, 5]), ([1, 2], [3, 4, 5])]
)
def test_wrap(left, discard):
    hand = Hand([], [[], [], []], left, discard)
    hand.draw()
    assert hand.discard == [1, 2, 3]
    assert hand.top(4) == 3
    assert hand.wood == [4, 5]


@pytest.mark.parametrize("count", range(3))
def test_tiny_stock(count):
    cards = list(range(count))
    hand = Hand([], [[], [], []], cards[:1], cards[1:])
    for _ in range(5):
        hand.draw()
        assert hand.discard == cards
        assert hand.wood == []


def test_draws_after_discard_plays():
    h = Hand([6], [[1], [2], [3]], [8, 9, 10, 11, 12, 13, 14])
    h.draw()
    assert h.move(4, 4, [0] * 16)
    h.draw()
    assert h.discard == [8, 9, 11, 12, 13]
    h.draw()
    assert h.discard == [14, 8, 9] and h.wood == [11, 12, 13]


def test_fetch_plays_count_even_with_a_full_dogpile():
    # Flip four groups of three and play each group from the top down.
    deck = [2, 1, 0, 5, 4, 3, 8, 7, 6, 11, 10, 9]
    hand = Hand(list(range(20, 30)), [[30], [31], [32]], deck)
    lanes = [0] * CELLS
    for i in range(12):
        if i % 3 == 0:
            hand.draw()
        assert hand.move(DISCARD, STACKS + i // 10, lanes)
    assert hand.played == 12
    assert len(hand.reserve) == 10
    assert hand.round_points == -8


def test_alternating_symbols_and_one_card_only():
    for a in range(4):
        for b in range(4):
            assert fits(10 * a + 6, 10 * b + 7) == ((a in (0, 2)) != (b in (0, 2)))
            assert not fits(10 * a + 6, 10 * b + 8)
    h = Hand([1, 2], [[7, 16, 25], [36], [18]], [])
    assert h.move(0, 1, [0] * 16)
    assert h.stacks == [[7, 16], [36, 25], [18]]
    assert not h.move(0, 2, [0] * 16)


def test_race_rejects_stale_drop_and_non_host_controls():
    a, b = Player("A", 1), Player("B", 2)
    r = Room(a)
    r.add(b)
    handle(b, {"op": "bot"})
    handle(b, {"op": "privacy"})
    assert len(r.players) == 2 and r.public
    for p in (a, b):
        p.hand = Hand([2, 4], [[17], [1], [12]], [])
    r.phase = "play"
    r.lanes[1] = 17
    r.aim(a, 0, 4)
    r.aim(b, 0, 4)
    msg = {"op": "move", "src": 0, "dst": 4, "version": 17, "card": 17, "round": 0}
    handle(a, msg)
    handle(b, msg)
    assert a.hand.played == 1 and b.hand.played == 0
    assert b.hand.top(0) == 17 and b.intent is None
    assert r.lanes[1] == 18
    handle(b, msg)
    assert b.hand.top(0) == 17
    rooms.clear()


def test_bot_rounds_finish_and_keep_cards_unique():
    random.seed(765)
    for n in range(2, 5):
        for _ in range(15):
            a = Player("A", 0, True)
            r = Room(a)
            for i in range(1, n):
                r.add(Player("B", i, True))
            r.begin()
            r.start = 0
            for i in range(1500):
                for p in r.players:
                    p.due = 0
                if i % 40 == 0:
                    r.stall = 0
                r.tick()
                if r.phase == "result":
                    break
            assert r.phase == "result"
            for p in r.players:
                h = p.hand
                cards = (
                    h.wood
                    + h.discard
                    + h.reserve
                    + [card for stack in h.stacks for card in stack]
                )
                assert len(set(cards)) == len(cards) == 40 - h.played
                assert p.score == h.played - 2 * len(h.reserve)
            old = a.score
            r.begin()
            assert a.score == old and a.hand.played == 0 and r.round == 2
            rooms.clear()


def test_freeing_a_buried_card_is_a_productive_move():
    h = Hand([28], [[3, 12], [23], [21]], [])
    assert (0, 1) in h.options([3] + [0] * 15)
    assert h.reachable([3] + [0] * 15)


def test_deal_and_all_sixteen_real_piles():
    from engine import targets

    h = Hand.deal()
    assert [len(h.reserve), len(h.stacks), len(h.wood)] == [10, 3, 27]
    lanes = [0] * 16
    # Fill in arbitrary order, including 1s out of their old columns.
    order = [15, 7, 2, 4, 0, 8, 3, 1, 12, 6, 10, 14, 9, 11, 13, 5]
    for j, i in enumerate(order):
        card = (j % 4) * 10
        assert set(targets(card, lanes)) == {3 + k for k in order[j:]}
        h.discard = [card]
        assert h.move(4, i + 3, lanes)
    assert [lanes[i] for i in order] == [1, 11, 21, 31] * 4
    assert not list(targets(0, lanes))
    assert set(targets(1, lanes)) == {3 + i for i in order[::4]}
    for step in range(2, 11):
        h.discard = [step - 1]
        assert h.move(4, 18, lanes)
    assert lanes[15] == 10
    assert set(targets(1, lanes)) == {3 + i for i in order[4::4]}
    assert not list(targets(10, lanes))  # A yellow 1 cannot land on a red 10.


def test_aim_is_bound_to_one_specific_pile():
    a, b = Player("A", 0), Player("B", 1)
    room = Room(a)
    room.add(b)
    room.lanes = [1] * 16
    for p in (a, b):
        p.hand = Hand([2, 4], [[1], [5], [9]], [])
    room.aim(a, 0, 3)
    room.aim(b, 0, 7)
    room.move(a, 0, 3, 1, 1)
    assert b.intent.dst == 7
    room.move(b, 0, 7, 1, 1)
    assert a.hand.played == b.hand.played == 1
    assert a.hand.reserve == [2] and a.hand.top(0) == 4
    rooms.clear()


@pytest.mark.parametrize("level,wait", [(0, 1.8), (1, 1.0), (2, 0.5)])
def test_new_opportunity_needs_fresh_reaction(monkeypatch, level, wait):
    t = 100
    monkeypatch.setattr("server.now", lambda: t)
    bot = Player("Bot", 0, True)
    r = Room(bot)
    r.level = level
    r.phase = "play"
    bot.hand = Hand([5, 2], [[1], [5], [7]], [])
    # Even though the bot has been idle for a long time, Red 1 just appeared.
    r.lanes[0] = 1
    r.tick()
    assert bot.plan and bot.due == 100 + wait
    t = 100 + wait - 0.01
    r.tick()
    assert r.lanes[0] == 1
    t += 0.02
    r.tick()
    assert r.lanes[0] == 2 and bot.hand.top(0) == 2
    t = bot.due + 0.01
    r.tick()
    assert r.lanes[0] == 2 and bot.due >= t + wait
    rooms.clear()


def test_four_green_ones_with_the_same_stale_cell_are_all_accepted():
    players = [Player(str(i), i) for i in range(4)]
    r = Room(players[0])
    r.phase = "lobby"
    for p in players[1:]:
        r.add(p)
    for p in players:
        p.hand = Hand([6, 7], [[30], [19], [22]], [])
    r.phase = "play"
    for p in players:
        r.aim(p, 0, 6)
        assert p.intent is None
    for p in players:
        handle(
            p, {"op": "move", "src": 0, "dst": 6, "card": 30, "version": 0, "round": 0}
        )
        assert p.hand.played == 1
    assert [i for i, v in enumerate(r.lanes) if v] == [2, 3, 6, 7]
    assert r.lanes.count(31) == 4
    rooms.clear()


def test_independent_decks_without_a_forced_opener(monkeypatch):
    players = [Player(str(i), i, True) for i in range(4)]
    room = Room(players[0])
    for p in players[1:]:
        room.add(p)
    decks = [random.Random(i).sample(range(40), 40) for i in range(4)]
    deals = iter(decks)

    def shuffle(cards):
        cards[:] = next(deals)

    monkeypatch.setattr("engine.random.shuffle", shuffle)
    room.begin()
    for p, deck in zip(players, decks):
        h = p.hand
        assert (
            h.reserve + [card for stack in h.stacks for card in stack] + h.wood == deck
        )
    assert room.lanes == [0] * 16
    rooms.clear()


def test_bot_openings_choose_from_all_empty_cells():
    random.seed(74)
    p = Player("Bot", 0, True)
    r = Room(p)
    r.phase = "play"
    r.lanes[6] = 31
    r.lanes[12] = 11
    original = r.lanes.copy()
    cells = set()
    for _ in range(250):
        r.lanes = original.copy()
        p.hand = Hand([5, 30], [[9], [19], [29]], [])
        r.bot_step(p)
        r.bot_step(p)
        assert r.lanes[6] == 31 and r.lanes[12] == 11
        changed = [i for i, v in enumerate(r.lanes) if v != original[i]]
        assert len(changed) == 1 and r.lanes[changed[0]] == 31
        cells.update(changed)
    assert cells == set(range(16)) - {6, 12}
    rooms.clear()


def test_aim_and_drop_ignore_unrelated_piles():
    p = Player("A", 0)
    r = Room(p)
    r.phase = "play"
    r.lanes[15], r.lanes[0], r.lanes[11] = 31, 31, 11
    p.hand = Hand([5, 31], [[7], [19], [29]], [])
    for wrong in [14, 10]:
        r.aim(p, 3, wrong)
        assert p.intent is None
    r.move(p, 3, 14, 31, 11)
    assert p.hand.played == 0 and r.lanes[11] == 11
    r.aim(p, 3, 18)
    assert p.intent.dst == 18
    r.move(p, 3, 18, 31, 31)
    assert r.lanes[15] == 32 and r.lanes[0] == 31 and r.lanes[11] == 11
    assert p.hand.played == 1
    rooms.clear()


@pytest.mark.parametrize(
    "late", ["move", "miss", "redirect", "cancel", "too-fast", "expired", "no-drag"]
)
def test_red_eight_finish_feedback(monkeypatch, late):
    t = 20
    monkeypatch.setattr("server.now", lambda: t)
    a, b, c = [Player(str(i), i) for i in range(3)]
    room = Room(a)
    room.add(b)
    room.add(c)
    room.phase = "play"
    room.lanes[5] = room.lanes[8] = 7
    cues = []
    a.send = lambda **msg: cues.append(msg["race"]) if "race" in msg else None
    for p in room.players:
        p.hand = Hand([3, 5], [[7], [15], [28]], [])
        if p != b or late != "no-drag":
            room.aim(p, 0)
    t += 0.015 if late == "too-fast" else 0.14
    room.move(a, 0, 8, 7, 7)
    assert not cues and a.hand.played == 1
    if late == "cancel":
        room.aim(b, -1)
    if late == "expired":
        t += 1.5
    if late == "no-drag":
        t += 0.02
        room.aim(b, 0)
        t += 0.2
    if late == "move":
        room.aim(b, 0, 8)  # Delayed hover; the server already processed A's drop.
    handle(
        b,
        {
            "op": "move" if late in ("move", "redirect") else "miss",
            "src": 0,
            "dst": 11 if late == "redirect" else 8,
            "card": 7,
            "version": 7,
            "round": 0,
        },
    )
    assert cues == ([8] if late in ("move", "miss") else [])
    assert b.hand.played == (late == "redirect")
    if cues:
        room.move(c, 0, 8, 7, 7)
        assert cues == [8]  # a three-way race still gives a single win cue
    rooms.clear()


@pytest.mark.parametrize("remaining,expected", [(0.9, False), (0.15, True)])
def test_only_a_close_bot_finish_is_a_race(monkeypatch, remaining, expected):
    t = 10
    monkeypatch.setattr("server.now", lambda: t)
    a = Player("A", 0)
    b = Player("B", 1, True)
    r = Room(a)
    r.add(b)
    r.phase = "play"
    r.lanes[4] = 7
    for p in [a, b]:
        p.hand = Hand([23, 7], [[4], [14], [24]], [])
    r.bot_step(b)
    t = b.due - remaining
    events = []
    r.sync = events.append
    r.move(a, 3, 7, 7, 7)
    assert events[-1]["losers"] == ([b.id] if expected else [])
    assert b.plan is None and b.hand.played == 0
    rooms.clear()


def test_only_shared_exposed_cards_are_previewed():
    a, b = Player("A", 0), Player("B", 1)
    room = Room(a)
    room.add(b)
    room.phase = "play"
    a.hand = Hand([12, 27], [[0], [15], [17]], [30, 28, 14])
    b.hand = Hand.deal()
    received = []
    b.send = lambda **msg: received.append(msg)
    for src, x, y in (
        (0, None, None),
        (1, 0, 1001),
        (1, True, 40),
        (4, 0, 0),
        (5, 0, 0),
    ):
        handle(a, {"op": "aim", "src": src, "x": x, "y": y, "round": 0})
        assert a.drag is None
    assert not received
    handle(
        a, {"op": "aim", "src": 0, "dst": 3, "x": 12, "y": 14, "round": 0, "card": 33}
    )
    assert received == [
        {"motion": a.id, "drag": {"src": 0, "card": 0, "x": 12, "y": 14}, "round": 0}
    ]
    assert not a.intent
    room.move(a, 0, 3, 0, 0)
    assert room.lanes[0] == 1 and not a.drag
    assert received[-1]["room"]["players"][0]["drag"] is None
    rooms.clear()


def test_bot_preview_precedes_commit_and_is_not_a_reservation(monkeypatch):
    t = 12
    monkeypatch.setattr("server.now", lambda: t)
    a, bot = Player("A", 0), Player("B", 1, True)
    room = Room(a)
    room.add(bot)
    a.hand = Hand([6, 0], [[9], [29], [15]], [])
    bot.hand = Hand([6, 30], [[9], [29], [15]], [])
    room.phase = "play"
    room.tick()
    assert bot.drag is None
    dst = bot.plan[1]
    t = bot.due - 0.25
    room.tick()
    assert bot.drag == {"src": 3, "card": 30, "dst": dst, "ms": 250}
    assert not any(room.lanes)
    room.move(a, 3, dst, 0, 0)
    t = bot.due + 0.01
    room.tick()
    assert bot.drag is None and room.lanes[dst - 3] == 1 and room.lanes.count(31) == 1
    rooms.clear()


def test_opponents_only_see_exposed_cards_and_counts():
    p = Player("Rival", 1)
    p.hand = Hand([25, 34], [[16, 5], [0], [13]], [37, 26, 24], [3, 19])
    before = p.view(True)
    assert before["cards"] == [5, 0, 13, 34, 19]
    assert before["wood"] == 3 and before["left"] == 2
    p.hand.wood.reverse()
    p.hand.reserve[0] = 10
    p.hand.discard[0] = 2
    assert p.view(True) == before
    assert "cards" not in p.view(False)
    p.hand.draw()
    assert p.view(True)["cards"][4] == 37


def test_ready_is_optional_and_scoped_to_the_finished_round():
    host, guest, other = [Player(name, 0) for name in ("Host", "Guest", "Other")]
    room = Room(host)
    room.add(guest)
    room.add(other)
    for player in room.players:
        player.ws = object()
    room.begin()
    signal = {"op": "ready", "round": 1}
    handle(guest, signal)
    assert not guest.ready
    room.finish(guest.id)
    handle(guest, signal)
    assert guest.view(True)["ready"] and not other.ready
    handle(guest, {"op": "start"})
    assert room.phase == "result"
    handle(host, {"op": "start"})
    assert room.phase == "play" and not guest.ready
    room.finish(host.id)
    handle(guest, signal)
    assert not guest.ready
    rooms.clear()


def test_rematch_reports_missing_and_disconnected_players():
    host, guest = Player("Host", 0), Player("Scout", 1)
    replies = []
    host.send = lambda **msg: replies.append(msg)
    handle(host, {"op": "start"})
    assert replies[-1]["room"] is None and "join another" in replies[-1]["error"]
    host.ws = guest.ws = object()
    room = Room(host)
    room.add(guest)
    room.begin()
    room.finish(host.id)
    guest.ws = None
    handle(host, {"op": "start"})
    assert room.phase == "result" and "Scout" in replies[-1]["error"]
    guest.ws = object()
    handle(host, {"op": "start"})
    assert room.phase == "play" and room.round == 2
    rooms.clear()


def test_solo_pause_freezes_countdown_moves_and_bot_deadlines(monkeypatch):
    t = 100.0
    monkeypatch.setattr("server.now", lambda: t)
    human, bot = Player("Me", 0), Player("Pip", 1, True)
    human.ws = object()
    room = Room(human)
    room.add(bot)
    room.begin()
    t += 1
    handle(human, {"op": "pause", "round": 1})
    assert room.paused_at == t
    deadline = bot.due
    t += 90
    handle(human, {"op": "resume", "round": 0})
    room.tick()
    assert bot.plan is None and room.paused_at is not None
    handle(human, {"op": "resume", "round": 1})
    assert room.start == t + 2 and bot.due == deadline + 90
    t = bot.due + 0.01
    room.tick()
    plan, deadline, stall = bot.plan, bot.due, room.stall
    assert plan is not None
    handle(human, {"op": "pause", "round": 1})
    before = human.hand.view()
    t += 300
    room.tick()
    handle(human, {"op": "draw", "round": 1})
    assert human.hand.view() == before and bot.plan == plan
    handle(human, {"op": "resume", "round": 1})
    assert bot.due == deadline + 300 and room.stall == stall + 300
    rooms.clear()


def test_multiplayer_disconnect_does_not_enable_pause(monkeypatch):
    host, guest, bot = Player("Host", 0), Player("Guest", 1), Player("Pip", 2, True)
    host.ws = guest.ws = object()
    room = Room(host)
    room.add(guest)
    room.add(bot)
    room.begin()
    guest.ws = None
    room.pause()
    handle(host, {"op": "pause", "round": 1})
    assert not room.solo and room.paused_at is None
    monkeypatch.setattr("server.now", lambda: bot.due + 0.1)
    room.tick()
    assert bot.plan is not None
    rooms.clear()


def test_dogpile_penalty_on_stalemate():
    a, b = Player("A", 0, True), Player("B", 1, True)
    room = Room(a)
    room.add(b)
    room.begin()
    a.hand.played = 5
    a.hand.reserve = [0, 1, 2]
    b.hand.played = 2
    b.hand.reserve = [0]
    room.finish(None)
    assert a.view(True)["roundPoints"] == a.score == -1
    assert b.score == room.result["high"] == 0
    assert a.bones == b.bones == 0
    rooms.clear()


def test_five_round_podium_is_points_only_and_replay_resets():
    a, b, c = [Player(str(n), n) for n in range(3)]
    a.ws = b.ws = c.ws = True
    room = Room(a)
    room.add(b)
    room.add(c)
    for i in range(5):
        room.begin()
        # Different numbers of plays and remaining cards can tie on net points.
        for p, played, left in zip(room.players, [1, 4, 6], [0, 1, 2]):
            p.hand.played = played
            p.hand.reserve = list(range(left))
        room.finish(a.id)
        assert room.result['photo']
        room.add(Player('Late', 4))
        assert len(room.players) == 3
        assert ('podium' in room.result) == (i == 4)
    standings = room.result['podium']
    assert [(p['score'], p['crowns'], p['bones']) for p in standings] == [
        (10, 0, 5), (10, 0, 5), (5, 5, 0)
    ]
    b.ws = None
    room.begin()
    assert room.round == 5 and room.result['podium'] == standings
    room.remove(b)
    assert room.result['podium'][0]['id'] == b.id
    room.begin()
    assert room.round == 1 and room.result is None
    assert all(p.score == p.crowns == p.bones == 0 for p in room.players)
    room.finish(None)
    handle(a, {'op': 'lobby'})
    assert room.round == 0 and room.phase == 'lobby' and room.result is None
    rooms.clear()


def test_paw_fives_are_per_sender_recipient_and_round():
    a, b = Player('Sam', 3), Player('Charles', 4)
    a.ws = b.ws = object()
    r = Room(a)
    r.add(b)
    r.begin()
    msg = {'op': 'five', 'round': 1, 'id': b.id}
    handle(a, msg)
    assert not r.fives
    r.finish(a.id)
    received = []
    b.send = lambda **m: received.append(m)
    handle(a, msg)
    handle(a, msg)
    handle(b, msg)
    handle(a, dict(msg, id='nonplayer'))
    assert received == [{'five': [a.id, b.id], 'round': 1}]
    r.begin()
    r.finish(b.id)
    handle(a, msg)
    assert not r.fives
    handle(a, dict(msg, round=2))
    assert r.fives == {(a, b)}
    rooms.clear()


@pytest.mark.parametrize('settings,count,level', [({}, 3, 1), ({'bots': 1, 'level': 0}, 1, 0), ({'bots': 9, 'level': None}, 3, 1)])
def test_quick_play_private_deal(settings, count, level):
    p = Player('A', 1)
    p.ws = object()
    events = []
    p.send = lambda **m: events.append(m)
    handle(p, {'op': 'quick', **settings})
    r = p.room
    assert r.phase == 'play' and r.round == 1 and r.solo and not r.public
    assert len(events) == 1 and len(r.players) == count + 1
    assert r.level == level and len(set(q.avatar for q in r.players)) == count + 1
    rooms.clear()
