"use strict";
const SCOPE = new URL(self.registration.scope);
const PREFIX = `portfolio-studio-demo:${SCOPE.pathname}:`;
const CACHE_NAME = `${PREFIX}v1`;
const ASSETS = ["./", "./index.html", "./styles.css", "./demo-state.js", "./app.js", "./manifest.webmanifest", "./icon.svg"];
const ALLOWED = new Set(ASSETS.map(path => new URL(path, SCOPE).href));
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll([...ALLOWED])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  url.search = "";
  if (!ALLOWED.has(url.href)) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok && response.type === "basic") {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(url.href, copy)));
    }
    return response;
  }).catch(() => caches.open(CACHE_NAME).then(cache => cache.match(url.href))));
});
