'use strict';

/*
  Service worker: hace que la app abra sin internet.
  Con internet pide siempre la versión más nueva y la guarda; sin internet,
  o si la red tarda más de 3 segundos, usa la última guardada.
  Aquí solo se guardan los archivos de la app, nunca tus hábitos ni tus tareas.
*/

const PREFIJO = 'mis-habitos-';
const CACHE = `${PREFIJO}v1`;
const ARCHIVOS = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest',
  'icono-180.png', 'icono-192.png', 'icono-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves
      .filter((c) => c.startsWith(PREFIJO) && c !== CACHE)
      .map((c) => caches.delete(c))))
    .then(() => self.clients.claim()));
});

async function responder(pedido) {
  const cache = await caches.open(CACHE);
  const guardado = await cache.match(pedido, { ignoreSearch: true });
  const red = fetch(pedido, { cache: 'no-cache' }).then(async (r) => {
    if (r.ok && guardado) await cache.put(pedido.url.split('?')[0], r.clone());
    return r;
  });
  if (!guardado) return red;
  const espera = new Promise((listo) => { setTimeout(() => listo(guardado), 3000); });
  return Promise.race([red.catch(() => guardado), espera]);
}

self.addEventListener('fetch', (e) => {
  const mismoSitio = new URL(e.request.url).origin === self.location.origin;
  if (e.request.method === 'GET' && mismoSitio) e.respondWith(responder(e.request));
});
