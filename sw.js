// Service worker de Cuentas Claras.
// CADA VEZ QUE PUBLIQUES UNA VERSIÓN NUEVA, cambia VERSION (y la de config.js).
// Así los teléfonos de los usuarios detectan que hay algo nuevo.
const VERSION = "0.1.0";
const CACHE = "cuentas-claras-" + VERSION;
const ARCHIVOS = [
  "./",
  "./index.html",
  "./app.js",
  "./config.js",
  "./styles.css",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)));
  // No se activa solo: espera a que el usuario toque "Actualizar".
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "actualizar") self.skipWaiting();
});

// Primero lo guardado (funciona sin internet); si no está, de la red.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))
  );
});
