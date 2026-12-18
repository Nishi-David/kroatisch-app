// Offline-Speicher. VERSION wird von tools/bauen.py gesetzt – bei jeder Änderung neu bauen.
const VERSION = "c21c4c5c61";
const CACHE = "kroatisch-" + VERSION;

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const liste = await (await fetch("dateien.json", { cache: "no-store" })).json();
    const c = await caches.open(CACHE);
    // in kleinen Paketen laden, damit ein Fehler nicht alles abbricht
    for (let i = 0; i < liste.length; i += 20) {
      await Promise.all(liste.slice(i, i + 20).map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
    }
    self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const treffer = await c.match(e.request.url, { ignoreSearch: true });
    if (treffer) {
      const bereich = e.request.headers.get("range");
      if (!bereich) return treffer;
      // Safari spielt Audio nur mit Teil-Antworten (206) ab
      const daten = await treffer.arrayBuffer();
      const [, von, bis] = /bytes=(\d*)-(\d*)/.exec(bereich) || [];
      const start = Number(von) || 0, ende = bis ? Number(bis) : daten.byteLength - 1;
      return new Response(daten.slice(start, ende + 1), { status: 206, headers: {
        "Content-Type": treffer.headers.get("Content-Type") || "audio/mpeg",
        "Content-Range": `bytes ${start}-${ende}/${daten.byteLength}`, "Content-Length": String(ende - start + 1), "Accept-Ranges": "bytes" } });
    }
    try {
      const antwort = await fetch(e.request);
      if (antwort.status === 200) c.put(e.request, antwort.clone());
      return antwort;
    } catch {
      return (await c.match("index.html")) || Response.error();
    }
  })());
});
