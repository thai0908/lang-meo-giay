// Làng Mèo Giấy — service worker: keeps a copy of the pages, their data and three.js so the game opens at once the
// second time. Pages and data: show the kept copy straight away and fetch a fresh one behind it (when the page itself
// changed, the open tabs are told, and they offer a reload). three.js and the font never change: kept copy first.
// Anything else (the cloud save, sign-in) goes to the network untouched.
const CACHE = 'lmg-v2';
const FOREVER = ['https://cdn.jsdelivr.net/', 'https://fonts.gstatic.com/', 'https://fonts.googleapis.com/'];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (FOREVER.some((p) => req.url.startsWith(p))) { e.respondWith(keptFirst(req)); return; }
  if (url.origin !== location.origin) return;
  e.respondWith(keptThenFresh(e, req, req.mode === 'navigate'));
});

async function keptFirst(req) {
  const c = await caches.open(CACHE), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
}

async function keptThenFresh(e, req, isPage) {
  const c = await caches.open(CACHE), hit = await c.match(req), old = hit && isPage ? hit.clone() : null;
  const fresh = fetch(req).then(async (res) => {
    if (!res.ok) return res;
    if (old) {
      const [a, b] = await Promise.all([old.text(), res.clone().text()]);
      if (a !== b) setTimeout(async () => { for (const cl of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) cl.postMessage({ type: 'lmg-update' }); }, 3000);
    }
    await c.put(req, res.clone());
    return res;
  });
  if (hit) { e.waitUntil(fresh.then(() => new Promise((r) => setTimeout(r, 3500)), () => {})); return hit; }
  return fresh;
}
