// Keeps a copy of the pages so they can be refreshed without the server.
// The server is always tried first, so changed files are never hidden.
const CACHE = 'hymn-slides'
const FILES = [
	'/', '/control.html',
	'/css/main.css', '/css/control.css',
	'/js/main.js', '/js/control.js', '/js/controls.js', '/js/menu.js', '/js/connection.js', '/js/deckState.js',
	'/js/vendor/fitty.js'
]
const PATIENCE = 2000

self.addEventListener('install', event => {
	self.skipWaiting()
	event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)))
})

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', event => {
	const url = new URL(event.request.url)
	if (event.request.method !== 'GET' || url.origin !== location.origin) return
	// "/?controls=0" and "/" are the same file
	const name = url.pathname === '/index.html' ? '/' : url.pathname
	if (!FILES.includes(name)) return

	const network = fetch(event.request).then(async response => {
		if (response.ok) await (await caches.open(CACHE)).put(name, response.clone())
		return response
	})
	event.waitUntil(network.catch(() => {}))
	event.respondWith(answer(name, network))
})

async function answer(name, network) {
	const slow = new Promise(resolve => setTimeout(resolve, PATIENCE))
	const response = await Promise.race([network.catch(() => null), slow])
	return response ?? await caches.match(name, { cacheName: CACHE }) ?? network
}
