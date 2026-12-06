/* Public shell only. API records, credentials and session tokens are never cached. */
const SCOPE = new URL(self.registration.scope).pathname;
const CACHE = 'edutrack-' + SCOPE + '-v1.0.14';
const SHELL = ['./', './index.html', './manifest.json', './favicon.svg', './icon-192.png', './icon-512.png'];
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith('edutrack-' + SCOPE + '-') && key !== CACHE) await caches.delete(key);
  }
  await self.clients.claim();
})()));
async function navigation(request, url) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && (url.pathname === SCOPE || url.pathname === SCOPE + 'index.html')) {
      await cache.put('./index.html', response.clone());
    }
    return response;
  } catch {
    const shell = await cache.match('./index.html');
    if (shell) {
      // navigator.onLine can be true on a disconnected Wi-Fi network.
      // Mark this public document as a cached navigation without caching any private data.
      const html = (await shell.text()).replace('<body>', '<body data-offline-shell>');
      return new Response(html, {headers: {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
    }
    return new Response('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>EduTrack offline</title><body><h1>EduTrack is offline</h1><p>Reconnect once to prepare your offline workspace.</p></body></html>', {headers:{'Content-Type':'text/html; charset=utf-8'}});
  }
}
self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  if (url.hostname === 'script.google.com' || url.hostname === 'script.googleusercontent.com') {
    event.respondWith(fetch(req).catch(() => new Response(JSON.stringify({ok:false,error:{code:'OFFLINE',message:'Live school records require a connection.'}}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})));
    return;
  }
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if(['Code.gs','EduTrack.zip','README.md'].some(f=>url.pathname===SCOPE+f)){event.respondWith(new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}}));return;}
  if (url.searchParams.has('brand') && ['manifest.json','icon-192.png','icon-512.png'].some(p => url.pathname === SCOPE+p)) {
    event.respondWith((async () => await caches.match(req,{cacheName:'edu-public-logos:'+SCOPE}) || await fetch(req))());
    return;
  }
  if (req.mode === 'navigate') { event.respondWith(navigation(req, url)); return; }
  if (SHELL.some(path => new URL(path, self.registration.scope).pathname === url.pathname)) {
    event.respondWith((async () => (await (await caches.open(CACHE)).match(req)) || await fetch(req))());
  }
});
