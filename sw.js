/* FACTURAS EL NOVILLO: hace que la app abra sin internet, avisa cuando subís una versión nueva
   y recibe lo que le compartís desde WhatsApp: el archivo de Eleventa, una foto o un pedido escrito. */
const APP = 'facturas-novillo-app', BUZON = 'facturas-novillo-buzon';
const RAIZ = new URL('./', self.location).href;
const EXTRAS = ['manifest.json', 'icono-192.png', 'icono-512.png'];

// Pide la página y confirma que de verdad es la app (no el aviso de una red wifi ni un error de GitHub)
async function pedir() {
  const r = await fetch(RAIZ, { cache: 'no-cache' });
  if (!r.ok || r.redirected) throw new Error('no-app');
  if (!(await r.clone().text()).includes('name="app-id" content="facturas-el-novillo"')) throw new Error('no-app');
  return r;
}
self.addEventListener('install', ev => {
  ev.waitUntil((async () => {
    const c = await caches.open(APP);
    await c.put(RAIZ, await pedir());
    await Promise.all(EXTRAS.map(async x => { try { const r = await fetch(x, { cache: 'no-cache' }); if (r.ok) await c.put(new URL(x, RAIZ).href, r); } catch (e) { } }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', ev => ev.waitUntil(self.clients.claim()));

self.addEventListener('fetch', ev => {
  const q = ev.request;
  if (!q.url.startsWith(RAIZ)) return;
  const nombre = q.url.slice(RAIZ.length).split(/[?#]/)[0];
  if (q.method === 'POST' && nombre === 'recibir') { ev.respondWith(recibir(q)); return; }
  if (q.method !== 'GET') return;
  if (q.mode === 'navigate') { ev.respondWith(abrir(ev)); return; }
  if (EXTRAS.includes(nombre)) ev.respondWith(guardado(q.url));
});

// Abre al instante lo que ya está en el teléfono y, si hay internet, revisa si subiste algo nuevo
async function abrir(ev) {
  const c = await caches.open(APP), g = await c.match(RAIZ);
  if (!g) { try { const r = await pedir(); await c.put(RAIZ, r.clone()); return r; } catch (e) { return fetch(ev.request); } }
  ev.waitUntil((async () => {
    try {
      const vieja = await g.clone().text(), r = await pedir();
      if (vieja === await r.clone().text()) return;
      await c.put(RAIZ, r);
      for (const x of EXTRAS) { try { const y = await fetch(x, { cache: 'no-cache' }); if (y.ok) await c.put(new URL(x, RAIZ).href, y); } catch (e) { } }
      (await self.clients.matchAll({ type: 'window' })).forEach(w => w.postMessage('version-nueva'));
    } catch (e) { }
  })());
  return g.clone();
}
async function guardado(url) {
  const c = await caches.open(APP), g = await c.match(url, { ignoreSearch: true });
  if (g) return g;
  const r = await fetch(url);
  if (r.ok) await c.put(url, r.clone());
  return r;
}
async function recibir(q) {
  try {
    const d = await q.formData(), c = await caches.open(BUZON), t = Date.now(); let n = 0;
    for (const f of d.getAll('archivos')) if (f && f.size) await c.put(RAIZ + 'buzon/' + t + '-' + (n++), new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-nombre': encodeURIComponent(f.name || '') } }));
    const txt = [d.get('texto'), d.get('enlace')].filter(x => typeof x === 'string' && x.trim()).join('\n');
    if (txt && !n) await c.put(RAIZ + 'buzon/' + t + '/texto', new Response(txt));
  } catch (e) { }
  return Response.redirect(RAIZ + '?recibido=1', 303);
}
