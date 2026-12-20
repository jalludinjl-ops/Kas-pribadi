/* KAS PRIBADI — service worker v2 (buka instan)
   - Aplikasi langsung dibuka dari simpanan di perangkat (tanpa menunggu internet).
   - Di belakang layar mengecek GitHub; kalau ada versi baru, disimpan lalu
     halaman diberi tahu supaya muncul pop up "Versi baru siap".
   - Permintaan ke Google Apps Script (simpan/ambil data) TIDAK disentuh. */
const CACHE = 'kas-pribadi-v2';
const OLD = ['kas-pribadi-v1'];
const SHELL = ['./index.html', './config.js', './icon.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // salin isi simpanan lama dulu supaya tetap bisa dibuka offline
    for (const n of OLD){ const o = await caches.open(n); for (const r of await o.keys()){ const v = await o.match(r); if (v) await c.put(r, v); } }
    await Promise.all(SHELL.map(u => fetch(u, { cache: 'no-store' }).then(r => r.ok && c.put(u, r)).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function verOf(t){ const m = /APP_VERSION\s*=\s*'([^']+)'/.exec(t || ''); return m ? m[1] : ''; }

// Ambil index.html terbaru dari GitHub; kalau beda dari simpanan, simpan & kabari halaman.
let checking = null;
function checkUpdate(){
  if (checking) return checking;
  checking = (async () => {
    try {
      const c = await caches.open(CACHE);
      const r = await fetch('./index.html', { cache: 'no-store' });
      if (!r || !r.ok) return;
      const txt = await r.clone().text();
      const old = await c.match('./index.html');
      const oldTxt = old ? await old.text() : '';
      if (txt !== oldTxt){
        await c.put('./index.html', r);
        const ver = verOf(txt);
        const cl = await self.clients.matchAll({ type: 'window' });
        cl.forEach(w => w.postMessage({ type: 'kas-update', ver }));
      }
    } catch (_) {} finally { checking = null; }
  })();
  return checking;
}

self.addEventListener('message', e => { if (e.data === 'kas-check') e.waitUntil(checkUpdate()); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Font Google: pakai simpanan, perbarui di belakang
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;

  const isPage = req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname);
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (isPage){
      const hit = await c.match('./index.html');
      if (hit){ e.waitUntil(checkUpdate()); return hit; }
      try { const r = await fetch('./index.html', { cache: 'no-store' }); if (r.ok) c.put('./index.html', r.clone()); return r; }
      catch (_) { return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } }); }
    }
    // file lain (config.js, ikon): simpanan dulu, perbarui di belakang
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req, { cache: 'no-store' }).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; });
    if (hit){ e.waitUntil(net.catch(() => {})); return hit; }
    try { return await net; } catch (_) { return new Response('', { status: 504 }); }
  })());
});
