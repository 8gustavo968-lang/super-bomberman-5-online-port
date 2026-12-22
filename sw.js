// 💣 Bomberman 5 — cache offline: depois da 1ª abertura com internet,
// o jogo abre sem internet (página + emulador guardados no aparelho).
// A ROM fica no IndexedDB da página, nunca aqui.
const CACHE = 'bm5-v26';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // salas/privado dinâmico: nunca cachear
  if (url.pathname.startsWith('/api/') || url.pathname === '/healthz' ||
      url.pathname.startsWith('/privado/rom') ||
      url.pathname.startsWith('/privado/status')) return;
  const cacheable = url.origin === location.origin ||
    url.hostname === 'cdn.emulatorjs.org' ||
    url.hostname === 'unpkg.com';
  if (!cacheable) return;
  if (e.request.mode === 'navigate') {
    // página: rede primeiro (versão nova), cache se estiver offline
    e.respondWith(fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request, {ignoreSearch: true})));
    return;
  }
  // emulador/arquivos: cache primeiro, rede completa o que faltar
  e.respondWith(caches.match(e.request).then(hit => hit ||
    fetch(e.request).then(r => {
      if (r.ok || r.type === 'opaque') {
        const copy = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return r;
    })));
});
