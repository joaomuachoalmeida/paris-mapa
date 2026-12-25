const APP = "paris-app-v1", TILES = "paris-tiles";
const FILES = ["./", "index.html", "style.css", "places.js", "app.js", "manifest.webmanifest", "icon.png",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(APP).then(c => c.addAll(FILES))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith("paris-") && k !== APP && k !== TILES).map(k => caches.delete(k)))).then(() => clients.claim())));
// Guarda só as zonas do mapa que já viste; não descarrega nada em massa
async function tile(req){
  const c = await caches.open(TILES), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) { await c.put(req, r.clone()); const ks = await c.keys(); if (ks.length > 1500) await Promise.all(ks.slice(0, 200).map(k => c.delete(k))); }
  return r;
}
async function app(req){
  const c = await caches.open(APP), stop = new AbortController(), t = setTimeout(() => stop.abort(), 4000);
  try { const r = await fetch(req, {signal:stop.signal, cache:"no-cache"}); if (r.ok) c.put(req, r.clone()); return r; }
  catch { return (await c.match(req, {ignoreSearch:true})) || Response.error(); }
  finally { clearTimeout(t); }
}
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.hostname === "tile.openstreetmap.org") e.respondWith(tile(e.request));
  else if (u.hostname === "unpkg.com") e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
  else if (u.origin === location.origin) e.respondWith(app(e.request));
});
