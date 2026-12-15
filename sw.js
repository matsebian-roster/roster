// Roster Matsebian: avisos al móvil (Web Push). No guarda nada en caché: la app se carga siempre de la nube.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = {t: 'Roster', b: e.data ? e.data.text() : ''}; }
  e.waitUntil(self.registration.showNotification(d.t || 'Roster', {body: d.b || '', tag: d.tag, icon: 'icono-192.png', badge: 'icono-192.png', data: {u: d.u || './'}}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const u = new URL((e.notification.data || {}).u || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(cs => { for (const c of cs) if (c.url.startsWith(self.registration.scope)) { c.focus(); return; } return self.clients.openWindow(u); }));
});
