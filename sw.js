// Service Worker enxuto e seguro para o Organizador de Estudos (PWA)
// Estrategia Network-First apenas para assets locais (mesma origem, metodo GET).
// NUNCA intercepta APIs externas (Firebase, Google, gstatic, reCAPTCHA, jsDelivr, etc.).

const CACHE_NAME = "organizador-estudos-v1";

const LOCAL_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/base.css",
  "./css/components.css",
  "./css/responsive.css",
  "./js/app.js",
  "./js/auth.js",
  "./js/db.js",
  "./js/logic.js",
  "./js/backup.js",
  "./js/ai.js",
  "./js/timer.js",
  "./js/stats.js",
  "./js/ui-dashboard.js",
  "./js/ui-detail.js",
  "./js/ui-modals.js",
  "./js/firebase-config.js",
  "./icons/favicon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(LOCAL_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Regra critica: apenas GET
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // Regra critica: nunca intercepta dominios externos (Firebase, Google, gstatic, reCAPTCHA, CDNs)
  if (url.origin !== self.location.origin) {
    return;
  }

  // Ignora rotas reservadas do Firebase Hosting (ex.: /__/auth/...)
  if (url.pathname.startsWith("/__/")) {
    return;
  }

  // Network-First para arquivos locais do proprio site
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.ok && networkResponse.type === "basic") {
          const responseClone = networkResponse.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, responseClone))
            .catch(() => {});
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) {
          return cached;
        }
        if (request.mode === "navigate") {
          const fallbackIndex = await caches.match("./index.html");
          if (fallbackIndex) return fallbackIndex;
        }
        return Response.error();
      })
  );
});
