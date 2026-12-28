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
} else if (process.argv[2] === 'offline-assets') {
  // A reachable but unhealthy host, independent of navigator.onLine. The
  // precache request and an <img> also send different Accept headers.
  const { default: express } = await import('express')
  const handle = express.application.handle
  let outage = false
  express.application.handle = function (req, res, next) {
    const { pathname } = new URL(req.url, 'http://localhost')
    if (pathname === '/__test__/outage') {
      outage = true
      res.statusCode = 204
      return res.end()
    }
    const art = pathname.startsWith('/static/art/')
    if (art) res.setHeader('Vary', 'Accept')
    if (outage && (pathname === '/static/app.js' || req.url === '/?source=installed')) {
      res.setHeader('Content-Type', 'text/html')
      return res.end('<html><title>Starting up…</title><p>Please wait.</p></html>')
    }
    if (outage && (pathname === '/' || art)) {
      res.statusCode = 503
      return res.end('Temporarily unavailable')
    }
    return handle.call(this, req, res, next)
  }
}
await import('../dist/server.js')
