// Cache the shell and all Quick play modules. Never store rooms,
// invite requests, WebSocket traffic, or anything from another origin.
const cacheName = 'zoomies-shell-58'
const assets = [
  '/',
  ...['app.js', 'board.js', 'shared/engine.js', 'shared/game.js', 'shared/local.js', 'shared/rivals.js', 'shared/dogs.js', 'dash.js', 'shared/dash.js', 'ui.js', 'results.js', 'practice.js', 'guided.js', 'ghosts.js',
      'style.css', 'league.css', 'league.js', 'shared/progress.js', 'music.js', 'samples.js', 'menu-song.js', 'race-song.js', 'race-pattern.js', 'Jersey10.ttf', 'manifest.webmanifest'].map(name => `/static/${name}`),
  '/static/art/felt.svg',
  ...['park', 'park-m', 'clouds', 'clouds-m', 'coach', 'dog0', 'dog1', 'dog2', 'dog3', 'dog4', 'dog5', 'dog6', 'dog7', 'dog8', 'dog9', 'dog10', 'dog11',
      'reactions', 'logo', 'logo-animated', 'icon-apple', 'icon-192', 'icon-512', 'icon-maskable']
      .map(name => `/static/art/${name}.png`),
]
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('zoomies-shell-') && name !== cacheName) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search || !assets.includes(url.pathname)) return
  // Always check for updates when reachable. A cached build must not pin old
  // game rules after an update to the multiplayer server.
  const response = fetch(request)
  const cache = caches.open(cacheName)
  event.waitUntil(response.then(r => {
    if (r.ok && !r.redirected) {
      const copy = r.clone()
      return cache.then(c => c.put(request, copy))
    }
  }, () => {}))
  event.respondWith(response.catch(async error => {
    const fallback = await (await cache).match(request)
    if (fallback) return fallback
    throw error
  }))
})
