"""Zoomies rules. Cards 0..39, in red, yellow, blue, green order."""

import random
from dataclasses import dataclass, field

STACKS = 3
RESERVE, DISCARD = STACKS, STACKS + 1
SOURCES = range(STACKS + 2)
SIDE = 4
CELLS = SIDE * SIDE
DESTINATIONS = range(STACKS + CELLS)


def color(card):
    return card // 10


def rank(card):
    return 1 + card % 10


def fits(card, base):
    return rank(base) == rank(card) + 1 and color(card) % 2 != color(base) % 2


def targets(card, lanes):
    """Zero means empty; occupied cells store the top card ID plus one.

    For 2–10, the preceding card's encoded value equals this card's ID.
    Ones always need an empty spot (a ten never rolls over to a one).
    """
    required = 0 if rank(card) == 1 else card
    for i, value in enumerate(lanes):
        if value == required:
            yield STACKS + i


def nearest_free(lanes, dst):
    """Resolve a stale opening if another player claimed this square first."""
    row, col = divmod(dst - STACKS, SIDE)

    def distance(i):
        y, x = divmod(i, SIDE)
        return (y - row) ** 2 + (x - col) ** 2

    empty = (i for i, value in enumerate(lanes) if not value)
    cell = min(empty, key=distance, default=None)
    return -1 if cell is None else STACKS + cell


@dataclass
class Hand:
    reserve: list[int]
    stacks: list[list[int]]
    wood: list[int]
    discard: list[int] = field(default_factory=list)
    played: int = 0

    @property
    def round_points(self):
        return self.played - 2 * len(self.reserve)

    @classmethod
    def deal(cls):
        cards = list(range(40))
        random.shuffle(cards)
        return cls(
            cards[:10], [[c] for c in cards[10 : 10 + STACKS]], cards[10 + STACKS :]
        )

    def draw(self):
        # Discard is chronological, so oldest comes first on turnover.
        if len(self.wood) < 3:
            self.wood.extend(self.discard)
            self.discard.clear()
        self.discard.extend(self.wood[:3])
        del self.wood[:3]

    def source(self, index):
        if index < STACKS:
            return self.stacks[index]
        return self.reserve if index == RESERVE else self.discard

    def top(self, index):
        cards = self.source(index)
        return cards[-1] if cards else None

    def view(self):
        return {
            "stacks": self.stacks,
            "reserve": self.top(RESERVE),
            "discard": self.top(DISCARD),
            "left": len(self.reserve),
            "wood": len(self.wood),
            "used": len(self.discard),
        }

    def legal(self, src, dst, lanes):
        if src not in SOURCES or dst not in DESTINATIONS:
            return False
        card = self.top(src)
        if card is None:
            return False
        if dst >= STACKS:
            return dst in targets(card, lanes)
        base = self.top(dst)
        return base is not None and fits(card, base)

    def move(self, src, dst, lanes):
        if not self.legal(src, dst, lanes):
            return False
        card = self.source(src).pop()
        if dst >= STACKS:
            lanes[dst - STACKS] = card + 1
            self.played += 1
        else:
            self.stacks[dst].append(card)
        if src < STACKS and not self.stacks[src] and self.reserve:
            self.stacks[src].append(self.reserve.pop())
        return True

    def options(self, lanes):
        for src in (RESERVE, *range(STACKS), DISCARD):
            card = self.top(src)
            if card is None:
                continue
            for dst in targets(card, lanes):
                yield src, dst
            # Only dismantle runs to expose a shared play, avoiding loops.
            if (
                src < STACKS
                and len(self.stacks[src]) > 1
                and not any(targets(self.stacks[src][-2], lanes))
            ):
                continue
            for dst in range(STACKS):
                if self.legal(src, dst, lanes):
                    yield src, dst

    def reachable(self, lanes):
        if next(self.options(lanes), None):
            return True
        test = Hand(self.reserve, self.stacks, self.wood[:], self.discard[:])
        for _ in range(len(test.wood) + len(test.discard)):
            test.draw()
            card = test.top(DISCARD)
            if any(targets(card, lanes)) or any(
                test.legal(DISCARD, d, lanes) for d in range(STACKS)
            ):
                return True
        return False
