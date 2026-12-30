// Hält die App-Dateien vor, damit sie ohne Internet startet. VERSION setzt der Build aus dem Inhalt.
const VERSION = 'gewicht-630cf26600ef', FILES = ['./', 'lokal.js', 'schrift.woff2', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('gewicht-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), root = new URL('./', self.location);
  if (e.request.method !== 'GET' || u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) return;
  const key = e.request.mode === 'navigate' ? root.href : e.request;
  e.respondWith(caches.open(VERSION).then(c => c.match(key)).then(r => r ?? fetch(e.request)));
});
