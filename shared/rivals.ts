import { Hand, rank } from './engine.js'

// Index is the unlock level minus one. Races use only the regular legal moves
// and visible tops; the dogs don't peek at upcoming draws or the player's hand.
export const rivals = [
  { name: 'Maple', avatar: 4, tip: 'Loves starting new piles', reaction: 1.45, low: 2.7, high: 4.2 },
  { name: 'Rusty', avatar: 5, tip: 'Likes to play from Fetch', reaction: 1.1, low: 2, high: 3.1 },
  { name: 'Mocha', avatar: 1, tip: 'Plays from the Dogpile', reaction: .86, low: 1.5, high: 2.3 },
  { name: 'Pip', avatar: 0, tip: 'Speeds up on a streak', reaction: .63, low: 1.2, high: 1.85 },
  { name: 'Scout', avatar: 2, tip: 'Sprints with 3 cards left', reaction: .48, low: .9, high: 1.52 },
  { name: 'Nora', avatar: 3, tip: 'Plans two moves ahead', reaction: .35, low: .62, high: 1.05 },
] as const

type Move = [number, number]
export function priority(index: number, hand: Hand, moves: Move[]) {
  const find = (check: (src: number, card: number) => boolean) =>
    moves.find(([src, dst]) => dst >= hand.count && check(src, hand.top(src)!))
  switch (rivals[index].name) {
    case 'Maple': return find((_, card) => rank(card) === 1)
    case 'Rusty': return find((src) => src === hand.count + 1)
    case 'Mocha': return moves.find(([src]) => src === hand.count || (src < hand.count && hand.stacks[src].length === 1))
    case 'Nora':
      // Play a card that would immediately enable another visible top.
      return find((_, card) => rank(card) < 10 && hand.sources.some((s) => hand.top(s) === card + 1))
    default: return find(() => true)
  }
}

export function pace(index: number, left: number, run: number) {
  const rival = rivals[index]
  const boost = (rival.name === 'Pip' && run >= 2) || (rival.name === 'Scout' && left <= 3)
  const factor = boost ? .66 : 1
  return { reaction: rival.reaction * factor, low: rival.low * factor, high: rival.high * factor, randomMove: 0 }
}

// Order by the faster rival, then the slower one. Append new rivals so
// the existing pair numbers stay stable in saved games and personal bests.
export const pairs = rivals.flatMap((_, b) => rivals.slice(0, b).map((_, a) => [a, b] as const))

// Old Weekly Double saves used the calendar week as the race identifier.
export function legacyPair(week: number) {
  const rotation = [10, 7, 5, 11, 1, 9, 12, 4, 6, 13, 8, 0, 14, 3, 2]
  return rotation[((week % rotation.length) + rotation.length) % rotation.length]
}
