// Guarda la web en el móvil para que funcione en el campo sin cobertura.
const VERSION = 'herbario-12';

self.addEventListener('install', (ev) => {
  ev.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(['./', 'index.html', 'estilos.css', 'app.js', 'plantas.js', 'manifest.webmanifest', 'icono-180.png', 'icono-192.png']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Primero la red (para recibir cambios) y, sin conexión, lo guardado. Las fotos se guardan al verlas.
self.addEventListener('fetch', (ev) => {
  if (ev.request.method !== 'GET' || new URL(ev.request.url).origin !== location.origin) return;
  ev.respondWith(
    // Sin la caché HTTP del navegador: así un cambio en la web llega al momento.
    fetch(ev.request, new URL(ev.request.url).pathname.includes('/fotos/') ? {} : { cache: 'no-cache' })
      .then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(ev.request, copia)); }
        return r;
      })
      .catch(() => caches.match(ev.request, { ignoreSearch: true }))
  );
});
