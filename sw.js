/* Gestor Hogar: para que la app se abra sin internet (guarda la app y SQLite en el iPad). */
const VERSION = "gestor-hogar-9";
const APP = ["./", "index.html", "app.js", "conta.js", "docs.js", "vistas.js", "manifest.webmanifest", "icono-180.png", "icono-192.png",
  "icono-512.png", "icono-mascara-512.png"];
const SQLJS = ["https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.12.0/sql-wasm.js",
  "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.12.0/sql-wasm.wasm"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then(async (c) => {
    await c.addAll(APP);
    for (const u of SQLJS) {
      try { await c.add(new Request(u, { mode: "cors" })); } catch (err) { /* se guardará al usarlo */ }
    }
  }).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// la app: primero la red (para tener siempre la última versión) y, sin red, la copia; SQLite: primero la copia
self.addEventListener("fetch", (e) => {
  const url = e.request.url;
  if (e.request.method !== "GET") return;
  if (url.includes("sql.js")) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((resp) => {
      const copia = resp.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copia));
      return resp;
    })));
    return;
  }
  if (new URL(url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((resp) => {
    const copia = resp.clone();
    caches.open(VERSION).then((c) => c.put(e.request, copia));
    return resp;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
});
