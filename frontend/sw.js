const CACHE_NAME = 'dataplate-mobile-v5';
const APP_SHELL = [
  './',
  './pages/adm-login.html',
  './pages/adm-recuperar-senha.html',
  './Css/adm-login.css',
  './Css/admin-login.css',
  './Css/adm-recuperar-senha.css',
  './Css/design-system.css',
  './Css/mobile.css',
  './JavaScript/mobile-runtime.js',
  './JavaScript/adm-auth.js',
  './JavaScript/adm-login.js',
  './JavaScript/adm-recuperar-senha.js?v=20261104-melhorias',
  './images/brand/logo-dataplate.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(event.request).catch(async () => {
      const cachedResponse = await caches.match(event.request);
      return cachedResponse || new Response('DataPlate indisponivel. Verifique a conexao e tente novamente.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })
  );
});
