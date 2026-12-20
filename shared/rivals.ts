import { dogs } from './dogs.js'
import { Hand, rank } from './engine.js'

// Index is the unlock level minus one. Races use only the regular legal moves
// and visible tops; the dogs don't peek at upcoming draws or the player's hand.
export const rivals = [
  { name: 'Penny', avatar: dogs.Penny.avatar, tip: 'Loves starting new piles', reaction: 1.45, low: 2.7, high: 4.2 },
  { name: 'Daisy', avatar: dogs.Daisy.avatar, tip: 'Likes to play from Fetch', reaction: 1.1, low: 2, high: 3.1 },
  { name: 'Otis', avatar: dogs.Otis.avatar, tip: 'Plays from the Dogpile', reaction: .86, low: 1.5, high: 2.3 },
  { name: 'Kylo', avatar: dogs.Kylo.avatar, tip: 'Speeds up on a streak', reaction: .63, low: 1.2, high: 1.85 },
  { name: 'Howie', avatar: dogs.Howie.avatar, tip: 'Sprints with 3 cards left', reaction: .48, low: .9, high: 1.52 },
  { name: 'Nora', avatar: dogs.Nora.avatar, tip: 'Plans two moves ahead', reaction: .35, low: .62, high: 1.05 },
] as const

export type Race = number | { pair: number } | 'monty'

// Borrow three existing play styles without adding duel or pair IDs. The
// longer names are specific to this race; regular games still call him Monty.
export const monties = [
  { name: 'Blonde Monty', avatar: dogs['Blonde Monty'].avatar, style: 1 }, // Fetch
  { name: 'Black Monty', avatar: dogs.Monty.avatar, style: 2 }, // Dogpile
  { name: 'Pom Monty', avatar: dogs['Pom Monty'].avatar, style: 3 }, // streaks
] as const

type Move = [number, number]
export function priority(index: number, hand: Hand, moves: Move[]) {
  const find = (check: (src: number, card: number) => boolean) =>
    moves.find(([src, dst]) => dst >= hand.count && check(src, hand.top(src)!))
  switch (rivals[index].name) {
    case 'Penny': return find((_, card) => rank(card) === 1)
    case 'Daisy': return find((src) => src === hand.count + 1)
    case 'Otis': return moves.find(([src]) => src === hand.count || (src < hand.count && hand.stacks[src].length === 1))
    case 'Nora':
      // Play a card that would immediately enable another visible top.
      return find((_, card) => rank(card) < 10 && hand.sources.some((s) => hand.top(s) === card + 1))
    default: return find(() => true)
  }
}

export function pace(index: number, left: number, run: number) {
  const rival = rivals[index]
  const boost = (rival.name === 'Kylo' && run >= 2) || (rival.name === 'Howie' && left <= 3)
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
