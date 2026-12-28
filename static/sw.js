// Only cache the local game. Rooms, invite QR images and WebSocket traffic
// always belong to the server.
const cacheName = 'zoomies-shell-77'
const localFiles = [
  '/static/art/felt.svg',
  ...['park', 'park-m', 'clouds', 'clouds-m', 'coach',
      ...Array.from({ length: 24 }, (_, i) => `dog${i}`),
      'reactions', 'logo', 'logo-animated', 'icon-apple', 'icon-192', 'icon-512', 'icon-maskable']
      .map(name => `/static/art/${name}.png`),
  '/static/Jersey10.ttf', '/static/manifest.webmanifest',
]
const assets = new Set([
  '/', ...localFiles,
  ...['app.js', 'board.js', 'shared/engine.js', 'shared/game.js', 'shared/local.js', 'shared/rivals.js', 'shared/dogs.js', 'dash.js', 'shared/dash.js', 'ui.js', 'results.js', 'dialogue.js', 'practice.js', 'guided.js', 'ghosts.js',
      'style.css', 'league.css', 'league.js', 'shared/progress.js', 'music.js', 'results-song.js', 'samples.js', 'menu-song.js', 'race-song.js', 'race-pattern.js'].map(name => `/static/${name}`),
])
const types = {
  '/': /^text\/html\b/i,
  js: /^(text|application)\/(x-)?javascript\b/i,
  css: /^text\/css\b/i,
  png: /^image\/png\b/i,
  svg: /^image\/svg\+xml\b/i,
  ttf: /^(font\/ttf|application\/(octet-stream|x-font-ttf))\b/i,
  webmanifest: /^application\/(manifest\+)?json\b/i,
}
async function usable(path, response) {
  // Hosting proxies and captive portals can return an HTML error page with
  // status 200 even for a script or an image. Don't replace a good copy.
  if (response.status !== 200 || response.redirected) return false
  const type = types[path === '/' ? '/' : path.split('.').at(-1)]
  if (!type.test(response.headers.get('Content-Type') || '')) return false
  if (path !== '/') return true
  // Some hosts send a same-origin holding page instead of the game shell.
  return (await response.clone().text().catch(() => '')).includes('src="/static/app.js"')
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    await Promise.all([...assets].map(async path => {
      const response = await fetch(path, { cache: 'reload', redirect: 'error' })
      if (!(await usable(path, response))) throw new Error(`Offline download failed: ${path}`)
      await cache.put(path, response)
    }))
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('zoomies-shell-') && name !== cacheName) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
async function serve(request, path, search) {
  // Precache uses a generic Accept header. These URLs identify fixed files;
  // an image or font request must be able to reuse the exact same bytes.
  const cache = await caches.open(cacheName).catch(() => null)
  const installed = () => cache?.match(path, { ignoreVary: true }).catch(() => undefined)
  if (localFiles.includes(path)) {
    const response = await installed()
    if (response) return response
  }

  // Keep loading current rules and code online for server compatibility,
  // but fall back on HTTP errors and broken responses as well as disconnects.
  const response = await fetch(request).catch(() => null)
  if (response && await usable(path, response)) {
    if (!search) await cache?.put(path, response.clone()).catch(() => {})
    return response
  }
  return (await installed()) || response || Response.error()
}
self.addEventListener('fetch', event => {
  const { request } = event
  const { origin, pathname, search } = new URL(request.url)
  if (request.method !== 'GET' || origin !== self.location.origin || !assets.has(pathname)) return
  // Query-string launches (including room links) can show Home offline. Use
  // the root shell as fallback without storing anything specific to a room.
  if (pathname === '/' && search && request.mode !== 'navigate') return
  event.respondWith(serve(request, pathname, search))
})
