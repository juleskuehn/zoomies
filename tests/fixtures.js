// Run only by Playwright. Keep deterministic deals out of the production server.
import { Hand } from '../dist/shared/engine.js'
import { Room } from '../dist/shared/game.js'

if (process.argv[2] === 'championship') {
  const begin = Room.prototype.begin
  Room.prototype.begin = function () {
    begin.call(this)
    this.start = 0
    this.players.forEach(({ hand }, i) => {
      hand.reserve = [0]
      hand.played = [0, 5, 2, 3][i]
    })
    this.sync()
  }
} else if (process.argv[2] === 'mobile') {
  // Identical opening hands for the race, then two one-card rematches.
  let deals = 0
  Hand.deal = () => {
    deals++
    if (deals > 2 && deals <= 6) return new Hand([0], [[5], [7], [9]], [], [], deals % 2 ? 4 : 0)
    const deck = Array.from({ length: 40 }, (_, i) => i).filter((i) => ![30, 31, 10].includes(i))
    return new Hand(deck.slice(0, 10), [[30], [31], [10]], deck.slice(10))
  }
}
await import('../dist/server.js')
