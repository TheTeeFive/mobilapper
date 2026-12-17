// Service worker: lar appen åpne uten nett. Henter alltid nyeste versjon når
// du er på nett, og faller tilbake til lagret kopi når du er offline.
const CACHE = 'del-__VERSJON__';
const PREFIKS = CACHE.replace(/[^-]*$/, ''); // f.eks. 'hverdag-'
const FILER = ['./', 'index.html', 'manifest.webmanifest', 'ikon.svg', 'ikon-192.png', 'ikon-512.png', 'apple-touch-icon.png', 'nunito.woff2', 'qr-hverdag.svg', 'qr-abonnement.svg', 'qr-del.svg', '../hverdag/ikon-192.png', '../abonnement/ikon-192.png', '../../felles/oppdater.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILER)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Sletter bare denne appens gamle versjoner (ikke andre apper eller testversjonen).
      .then((nokler) => Promise.all(nokler.filter((n) => n !== CACHE && n.startsWith(PREFIKS)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((svar) => {
        const kopi = svar.clone();
        caches.open(CACHE).then((c) => c.put(e.request, kopi));
        return svar;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
