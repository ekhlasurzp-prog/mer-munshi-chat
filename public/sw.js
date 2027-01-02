/* MER Munshi Chat service worker: opens the app offline, and shows message notifications
   (no message text is sent through push). */
const CACHE = 'mmc-shell-v3'

self.addEventListener('install', (e) => {
  self.skipWaiting()
  // Save the intro video so it also plays offline
  e.waitUntil(caches.open(CACHE).then((c) => c.add('/splash.mp4')).catch(() => {}))
})
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    await self.clients.claim()
  })())
})

// Saves the page only after its script and style files are saved too, so the saved copy always opens
async function saveShell(res) {
  const cache = await caches.open(CACHE)
  const html = await res.clone().text()
  const files = html.match(/\/assets\/[^"']+/g) || []
  await Promise.all(files.map(async (f) => { if (!(await cache.match(f))) await cache.add(f) }))
  await cache.put('/', res)
}

// Only this site's own files are cached. Data from Supabase is never cached here.
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  if (req.mode === 'navigate') {
    // Newest page from the internet; if that takes more than 1.5 seconds, the saved one opens at once
    const net = fetch(req).then((res) => {
      if (res.ok) e.waitUntil(saveShell(res.clone()))
      return res
    })
    e.waitUntil(net.catch(() => {}))
    e.respondWith((async () => {
      const saved = await caches.match('/')
      if (!saved) return net.catch(() => Response.error())
      const slow = new Promise((done) => setTimeout(() => done(saved), 1500))
      return Promise.race([net.then((res) => (res.ok ? res : saved)).catch(() => saved), slow])
    })())
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname === '/logo.png' || url.pathname === '/splash.mp4') {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(req, copy))
        return res
      }))
    )
  }
})

self.addEventListener('push', (event) => {
  let d = {}
  try { d = event.data ? event.data.json() : {} } catch (e) {}
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    // The app is open and visible: it already updates live, so no notification is needed
    if (wins.some((w) => w.visibilityState === 'visible')) return
    await self.registration.showNotification(d.title || 'Songjog', {
      body: d.body || 'You have a new message',
      icon: d.icon || '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: '/#/chat' },
    })
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (wins.length) { await wins[0].focus(); return }
    await self.clients.openWindow('/#/chat')
  })())
})
