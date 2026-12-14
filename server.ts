// Single-process, in-memory multiplayer. Only shared/ is served to browsers.
import { randomBytes, randomInt } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import { resolve } from 'node:path'
import express from 'express'
import QRCode from 'qrcode'
import { WebSocket, WebSocketServer } from 'ws'
import { Player, Room, TICK_MS, now, profile, type Command } from './shared/game.js'

const rooms = new Map<string, Room>()
const people = new Map<string, Session>()
const unavailable = 'That game is no longer available. Host a game or join another one.'
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

class Session {
  socket: WebSocket | null = null
  gone = now()
  constructor(readonly player: Player) {}

  send(message: object) {
    const ws = this.socket
    if (ws?.readyState !== WebSocket.OPEN) return
    if (ws.bufferedAmount > 256 * 1024) return ws.terminate()
    ws.send(JSON.stringify(message))
  }
}

function listing(changed?: Room) {
  if (changed && !changed.players.some((p) => !p.bot)) rooms.delete(changed.code)
  const cards = [...rooms.values()]
    .filter((r) => r.public && r.phase === 'lobby' && r.players.length < 4)
    .map((r) => ({ code: r.code, name: r.owner.name, avatar: r.owner.avatar, count: r.players.length }))
  for (const s of people.values()) if (!s.player.room) s.send({ rooms: cards })
}

function handle(s: Session, msg: Command) {
  const p = s.player
  if (p.room) return p.room.handle(p, msg)
  const { op } = msg
  if (op === 'create' || op === 'quick') {
    let code: string
    do {
      code = Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')
    } while (rooms.has(code))
    const options = { code, changed: listing }
    // Retain 'quick' for older installed clients during upgrades.
    const room =
      op === 'quick'
        ? Room.quick(p, msg, options)
        : new Room(p, { ...options, public: msg.public !== false, level: msg.level, rounds: msg.rounds })
    rooms.set(code, room)
    if (op === 'create') {
      room.sync()
      listing()
    }
  } else if (op === 'join') {
    const room = typeof msg.code === 'string' && rooms.get(msg.code.toUpperCase())
    if (!room) s.send({ error: unavailable })
    else if (msg.preview === true) room.inviteGuest(p)
    else room.add(p)
  } else if (op === 'start' || op === 'ready' || op === 'lobby') {
    s.send({ error: unavailable, room: null })
  } else if (op === 'profile') Object.assign(p, profile(msg))
}

function hello(ws: WebSocket, msg: Command) {
  let token = typeof msg.token === 'string' ? msg.token : ''
  let s = people.get(token)
  if (!s) {
    token = randomBytes(24).toString('base64url')
    const { name, avatar } = profile(msg)
    s = new Session(new Player(name, avatar))
    people.set(token, s)
  }
  const p = s.player
  if (s.socket) {
    p.room?.pause()
    s.socket.close(4001)
  }
  s.socket = ws
  p.receive = s.send.bind(s)
  s.send({ hello: p.id, token, active: !!p.room })
  if (p.room) p.room.sync()
  else {
    Object.assign(p, profile(msg))
    listing()
  }
  return s
}

const app = express()
const assets = resolve(import.meta.dirname, '../static')
app.disable('x-powered-by')
app.get('/', (_, res) => res.sendFile(resolve(assets, 'index.html')))
app.get('/sw.js', (_, res) => res.set('Cache-Control', 'no-cache').sendFile(resolve(assets, 'sw.js')))
app.use('/static/shared', express.static(resolve(import.meta.dirname, 'shared')))
app.use('/static', express.static(assets))
app.get(/^\/invite\/([A-Z2-9]{5})\.svg$/, async (req, res) => {
  const host = req.headers.host
  if (!host || host.length > 255) return res.sendStatus(400)
  // TLS may terminate at a tunnel. Generate locally; no third-party QR service.
  const url = `${req.query.secure === '1' ? 'https' : 'http'}://${host}/?room=${req.params[0]}`
  res.type('svg').send(await QRCode.toString(url, { type: 'svg' }))
})
const server = createServer(app)
const sockets = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: 2048,
  verifyClient: ({ origin, req }: { origin: string; req: IncomingMessage }) =>
    !origin || ['http', 'https'].some((s) => `${s}://${req.headers.host}` === origin),
})

const waiting = new Set<WebSocket>()
sockets.on('connection', (ws) => {
  let session: Session | undefined
  let credit = 35,
    last = now()
  const timeout = setTimeout(() => ws.terminate(), 10_000)
  ws.on('error', () => ws.terminate())
  ws.on('pong', () => waiting.delete(ws))
  ws.on('message', (data, binary) => {
    if (binary || (session && session.socket !== ws)) return ws.close()
    const t = now()
    if (session) credit = Math.min(35, credit + (t - last) * 20) - 1
    last = t
    if (credit < 0) return ws.close()
    let msg: unknown
    try {
      msg = JSON.parse(data.toString())
    } catch {
      return ws.close()
    }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return ws.close()
    if (session) handle(session, msg as Command)
    else {
      clearTimeout(timeout)
      session = hello(ws, msg as Command)
    }
  })
  ws.on('close', () => {
    clearTimeout(timeout)
    waiting.delete(ws)
    if (!session || session.socket !== ws) return // a reload already replaced us
    session.socket = null
    session.gone = now()
    const p = session.player
    p.receive = p.intent = p.drag = null
    p.room?.pause()
    p.room?.sync()
  })
})

setInterval(() => {
  for (const ws of sockets.clients) {
    if (waiting.has(ws)) ws.terminate()
    else if (ws.readyState === WebSocket.OPEN) {
      waiting.add(ws)
      ws.ping()
    }
  }
}, 15_000).unref()

setInterval(() => {
  for (const [token, s] of people) {
    if (s.socket) continue
    const room = s.player.room
    if (now() - s.gone > (room?.pausedAt != null ? 900 : 180)) {
      room?.remove(s.player)
      people.delete(token)
    }
  }
  for (const room of rooms.values()) room.tick()
}, TICK_MS).unref()

server.listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => {
  const address = server.address()
  if (address && typeof address !== 'string') console.log(`http://127.0.0.1:${address.port}/`)
})
