// Werkt zonder internet: de pagina eerst van het net, de rest uit de cache.
const C = 'blokje-4';
// Vlak na een update kan een bestand nog ontbreken; bewaar nooit een foutpagina onder de naam van een bestand.
const goed = r => r.ok && !(r.headers.get('content-type') ?? '').includes('text/html');
const refs = html => [...new Set([...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(m => m[1]))];
const haal = async (c, a) => {
  const r = await fetch(a, { cache: 'reload' });
  if (!goed(r)) throw new Error('Ontbreekt: ' + a);
  await c.put(a, r);
};
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(C), page = await fetch('/', { cache: 'no-store' });
  if (!page.ok) throw new Error('Geen pagina');
  const assets = refs(await page.clone().text());
  for (const css of assets.filter(a => a.endsWith('.css'))) assets.push(...[...(await (await fetch(css, { cache: 'reload' })).text()).matchAll(/url\(["']?(\/assets\/[^)"']+latin-[^)"']+)/g)].map(m => m[1]));
  await Promise.all([...new Set(assets)].map(a => haal(c, a)));
  await c.put('/', page);
  self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== C) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(C);
      try {
        const r = await fetch(e.request, { signal: AbortSignal.timeout(4000) });
        if (!r.ok) return (await c.match('/')) ?? r;
        // Pas overstappen op een nieuwe versie als alle bestanden ervan binnen zijn.
        for (const a of refs(await r.clone().text())) if (a.startsWith('/assets/') && !(await c.match(a))) await haal(c, a);
        await c.put('/', r.clone());
        return r;
      } catch { return (await c.match('/')) ?? Response.error(); }
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(C), hit = await c.match(e.request);
    if (hit) return hit;
    let r = await fetch(e.request);
    const asset = u.pathname.startsWith('/assets/');
    if (asset && !goed(r)) r = await fetch(e.request.url, { cache: 'reload' });
    if (asset && goed(r)) e.waitUntil(c.put(e.request, r.clone()));
    return r;
  })());
});
const token = () => new Promise(res => {
  const o = indexedDB.open('blokje');
  o.onerror = () => res(null);
  o.onsuccess = () => { try { const g = o.result.transaction('meta').objectStore('meta').get('token'); g.onsuccess = () => { o.result.close(); res(g.result); }; g.onerror = () => res(null); } catch { res(null); } };
});
self.addEventListener('push', e => e.waitUntil((async () => {
  let items = [];
  try { const t = await token(); if (t) items = (await (await fetch('/api/due', { headers: { authorization: 'Bearer ' + t } })).json()).items ?? []; } catch {}
  if (!items.length) return self.registration.showNotification('Blokje', { body: 'Er begint zo iets in je agenda.', icon: '/icon-192.png', tag: 'blokje' });
  for (const i of items) {
    const m = Number(i.start), v = Number(i.voor), over = v === 1440 ? '' : v >= 60 ? `, over ${v / 60} uur` : `, over ${v} min`, tijd = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    await self.registration.showNotification(i.title || 'Naamloos blokje', { body: v ? `Begint ${v === 1440 ? 'morgen ' : ''}om ${tijd}${over}` : `Begint nu, ${tijd}`, icon: '/icon-192.png', badge: '/badge.png', tag: i.id, data: i.id });
  }
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const [w] = await self.clients.matchAll({ type: 'window' });
    if (w) { await w.focus(); w.postMessage({ open: e.notification.data }); } else await self.clients.openWindow('/' + (e.notification.data ? '?open=' + encodeURIComponent(e.notification.data) : ''));
  })());
});
