const cachePrefix = 'study-planner-local-fallback-'
const cacheName = cachePrefix + configuration.version

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    await cache.addAll(configuration.urls.map(url => new Request(url, { cache: 'reload' })))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const previous = (await caches.keys()).filter(key => key.startsWith(cachePrefix) && key !== cacheName)
    await Promise.all(previous.slice(0, -1).map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

async function openPlanner(request) {
  try {
    const response = await fetch(request)
    if (response.status < 500) return response
  } catch { /* The local service is stopped. */ }
  const cache = await caches.open(cacheName)
  return (await cache.match(configuration.entry)) ?? Response.error()
}

async function offlineAsset(request) {
  const cache = await caches.open(cacheName)
  // Vite adds Vary: Origin. Module scripts have an Origin header, whereas
  // cache.addAll() prefetches the same static files without one.
  const options = { ignoreVary: true }
  return (await cache.match(request, options)) ?? (await caches.match(request, options)) ?? fetch(request)
}

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html')) {
    event.respondWith(openPlanner(request))
  } else if (url.pathname.startsWith(configuration.prefix) && !url.pathname.endsWith('/sw.js')) {
    event.respondWith(offlineAsset(request))
  }
})
