// Keeps the app in the phone, so it opens without internet, and shows the reminders.
// The API never passes through here: the app keeps its own data.
const CACHE = 'consta-app'

/** Downloads the page and every file it asks for, and only then replaces the old one. */
async function renew() {
  const page = await fetch('/app', { cache: 'no-cache' })
  if (!page.ok) return
  const html = await page.clone().text()
  const files = [...new Set([...html.matchAll(/(?:src|href)="(\/[^"]+\.\w+)"/g)].map((match) => match[1]))]
  const cache = await caches.open(CACHE)
  const kept = new Set((await cache.keys()).map((request) => new URL(request.url).pathname))
  await cache.addAll(files.filter((file) => !kept.has(file)))
  await cache.put('/app', page)
  for (const path of kept) if (path !== '/app' && !files.includes(path)) await cache.delete(path)
}

self.addEventListener('install', (event) => event.waitUntil(renew().then(() => self.skipWaiting())))
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const { pathname, origin } = new URL(event.request.url)
  if (event.request.method !== 'GET' || origin !== location.origin || pathname.startsWith('/api/')) return
  if (event.request.mode === 'navigate') {
    if (pathname !== '/app') return
    // The saved page opens at once, even with a bad signal. The new version comes in the background, for the next time.
    event.waitUntil(renew().catch(() => {}))
    event.respondWith(caches.match('/app').then((saved) => saved ?? fetch(event.request)))
  } else {
    event.respondWith(caches.match(event.request, { ignoreVary: true }).then((saved) => saved ?? fetch(event.request)))
  }
})

self.addEventListener('push', (event) => {
  // The push comes empty: what to say stays between the app and its server.
  const text = fetch('/api/me/reminder').then((answer) => (answer.ok ? answer.json() : Promise.reject()))
  event.waitUntil(
    text
      .catch(() => ({ title: 'Consta', body: 'Bora fechar a barra de hoje?' }))
      .then(({ title, body }) => self.registration.showNotification(title, { body, icon: '/icon-192.png', tag: 'consta' })),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((windows) => {
      const open = windows.find((window) => new URL(window.url).pathname === '/app')
      return open ? open.focus() : self.clients.openWindow('/app')
    }),
  )
})
