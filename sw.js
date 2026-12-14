// Service worker za aplikaciju SAJTA (AT Beauty Studio) – odvojen od admin aplikacije.
// – stranice uvek prvo idu preko mreže (sveže cene i slobodni termini), bez interneta se prikazuje poslednja verzija ili offline.html
// – admin/ i api/ se NIKAD ne diraju (admin ima svoju aplikaciju i svoj service worker)
const KES = 'at-sajt-v15';
const OSNOVA = ['./', 'index.html', 'moje-rezervacije.html', 'privatnost.html', 'offline.html', 'chat.js',
  'img/hero.jpg', 'img/salon.jpg', 'img/ikone/ikona-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(KES).then(c => Promise.all(OSNOVA.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('at-sajt-') && x !== KES).map(x => caches.delete(x))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  if (url.origin !== location.origin) return;                       // mape, fontovi… idu normalno
  const put = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (/^(admin|api|uploads)(\/|$)/.test(put) || put === 'sitemap.xml') return;   // admin, API i lični podaci: nikad iz keša

  if (r.mode === 'navigate') {
    // stranice: mreža, pa poslednja sačuvana verzija, pa offline.html
    e.respondWith(fetch(r).then(odg => {
      if (odg.ok) { const kopija = odg.clone(); caches.open(KES).then(c => c.put(r, kopija)); }
      return odg;
    }).catch(() => caches.match(r, { ignoreSearch: true }).then(s => s || caches.match('offline.html'))));
    return;
  }
  if (/\.(jpg|jpeg|png|webp|svg|js|css)$/i.test(url.pathname)) {
    // slike i skripte: odmah iz keša ako postoje, a u pozadini se osveže
    e.respondWith(caches.open(KES).then(c => c.match(r).then(s => {
      const mreza = fetch(r).then(odg => { if (odg.ok) c.put(r, odg.clone()); return odg; }).catch(() => s);
      return s || mreza;
    })));
  }
});

