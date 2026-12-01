// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
import type { ServiceWorkersCopy } from "./copy";

export const samples = (c: ServiceWorkersCopy["code"]) => {

const sw = `// ${c.inApp}
navigator.serviceWorker.register("/sw.js");             //#register

// sw.js
const SHELL = ["/", "/app.css", "/app.js"]; // ${c.shell} //#install
self.addEventListener("install", (e) => {               //#install
  e.waitUntil(caches.open("v2").then((c) => c.addAll(SHELL))); //#install
});
self.addEventListener("activate", (e) => {              //#activate
  e.waitUntil(deleteCachesExcept("v2")); // ${c.oldCaches} //#activate
  self.clients.claim(); // ${c.takeOver}               //#activate
});
self.addEventListener("fetch", (e) => {                 //#hit,net,offline
  const api = new URL(e.request.url).pathname.startsWith("/api/");
  e.respondWith(api ? networkFirst(e.request)           //#net,offline
                    : cacheFirst(e.request));           //#hit
});`;

const flowStrategies = `async function cacheFirst(req) {
  const hit = await caches.match(req);                  //#hit
  return hit ?? fetch(req);                             //#hit
}

async function networkFirst(req) {
  try {
    const res = await fetch(req);                       //#net,offline
    (await caches.open("v2")).put(req, res.clone());    //#net
    return res;                                         //#net
  } catch {
    return caches.match(req);                           //#offline
  }
}`;

const strategies = `// ${c.cacheFirst}
async function cacheFirst(req) {                        //#cf
  const hit = await caches.match(req);                  //#cf-hit,cf-miss
  if (hit) return hit;                                  //#cf-hit
  return fetchAndStore(req);                            //#cf-miss
}
// ${c.networkFirst}
async function networkFirst(req) {                      //#nf
  try { return await fetchAndStore(req); }              //#nf-net
  catch { return caches.match(req); }                   //#nf-fallback
}
// ${c.swr}
async function staleWhileRevalidate(req, event) {       //#swr
  const hit = await caches.match(req);                  //#swr-hit,swr-miss
  const fresh = fetchAndStore(req);                     //#swr-hit,swr-miss
  if (hit) { event.waitUntil(fresh); return hit; }      //#swr-hit
  return fresh;                                         //#swr-miss
}
// ${c.noCache}
const networkOnly = (req) => fetch(req);                //#only`;

const update = `self.addEventListener("install", (e) => {             //#install
  self.skipWaiting(); // ${c.nowNotLater}             //#skip
  e.waitUntil(precache("v3"));                          //#install
});

// app.js
navigator.serviceWorker.addEventListener("controllerchange", () => { //#skip
  location.reload();                                    //#skip
});`;

  return { sw, flowStrategies, strategies, update };
};
